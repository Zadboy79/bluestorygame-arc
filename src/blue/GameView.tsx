import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import AudioSettings from './AudioSettings'
import { tracker } from './tournament/tracker'
import { Skull, Clapperboard, Loader2, Lock, PartyPopper, Play, RotateCcw, ShoppingBag, Sparkles, Upload, Volume2, VolumeX } from 'lucide-react'
import { useWalletGate } from '@/hooks/useWalletGate'
import { usd } from '@/lib/chain'
import { Engine, H, W, type Mode, type RunResult } from './engine'
import { SUBMIT_FEE, loadWaves, recordWaves } from './lib'
import { isHubUnlockedLocal, unlockFromProgress } from './unlock'
import { useHubUnlock, useSaveUnlock } from './progress'
import { useWalletReady } from '@/hooks/useWalletReady'
import WalletGate from './WalletGate'
import { useBlueActions, useMyInfo } from './hooks'
import { audio } from './audio'
import type { Entry } from './Landing'
import Minimap from './Minimap'
import Rewards from './Rewards'
import HomeCards from './HomeCards'
import UsdcShop from './shop/UsdcShop'
import { useShopInventory } from './shop/shopLib'
import { toast } from 'sonner'
import { lookName } from './characters'
import { isRaidDay } from './tournament/tLib'
import { recordBestScore } from './hub/cosmetics'
import type { HubMode } from './hub/HubView'
import type { Look } from './voxel'

// The Hub is a separate chunk: it only downloads when you open it.
const HubView = lazy(() => import('./hub/HubView'))

export default function GameView({ look, onLook, onOpenBoard, entry, raidPending = false, onRaidStarted }: { look: Look; onLook: (look: Look) => void; onOpenBoard: () => void; entry: Entry; raidPending?: boolean; onRaidStarted?: () => void }) {
  const [raidOn, setRaidOn] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const lookRef = useRef(look)
  const [mode, setMode] = useState<Mode>('title')
  const [result, setResult] = useState<RunResult | null>(null)
  const [posted, setPosted] = useState(false)
  const [waves, setWaves] = useState(loadWaves)
  const [muted, setMutedState] = useState(audio.isMuted())
  const wallet = useWalletReady()
  const entryRef = useRef(entry)
  const addressRef = useRef(wallet.address)
  const gatePausedRef = useRef(false)
  const [unlockNotice, setUnlockNotice] = useState(false)
  /** Shows "Hub unlocked!" and "ARC CINEMA unlocked!" on screen. */
  const announceRef = useRef(() => {})
  // coming from the landing page's Hub button opens the Hub straight away
  const [hub, setHub] = useState<HubMode | null>(entry === 'hub' && isHubUnlockedLocal(wallet.address) ? 'lobby' : null)
  // the Hub and ARC CINEMA stay locked until this wallet has cleared Wave 1
  const hubLock = useHubUnlock()
  const saveUnlock = useSaveUnlock()
  const hubUnlocked = hubLock.unlocked
  const markLocalRef = useRef(hubLock.markLocal)
  const saveRef = useRef(saveUnlock.save)
  const [hubCinema, setHubCinema] = useState(false)
  const [shopOpen, setShopOpen] = useState(false)
  const [celebrate, setCelebrate] = useState(false)
  const { isConnected, openConnect } = useWalletGate()
  const { best } = useMyInfo()
  const actions = useBlueActions()
  const { inventory, markUsed } = useShopInventory()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const engine = new Engine(
      canvas,
      lookRef.current,
      (m, r) => {
        setMode(m)
        if (r) {
          setResult(r)
          recordBestScore(r.score)
        }
      },
      (cleared) => {
        // the unlock is saved first, so nothing else can stop it
        const fresh = unlockFromProgress(addressRef.current, cleared)
        if (fresh) announceRef.current()
        try {
          setWaves(recordWaves(cleared))
        } catch {
          /* the rewards record could not be saved; the unlock above already is */
        }
      },
    )
    engineRef.current = engine
    engine.start()
    // PLAY on the landing page starts the run at once, so the Blue Street map is the first thing you see
    if (entryRef.current === 'play') engine.play()
    else if (entryRef.current === 'hub' && isHubUnlockedLocal(addressRef.current)) engine.openHub()
    // the "Go to Hub" prompt follows the engine's break between waves
    const poll = window.setInterval(() => {
      setCelebrate(engine.celebrating && !engine.hubOpen)
      setRaidOn(engine.raid !== null)
      // a second way in, in case a clear was missed: waves cleared in the engine count too
      if (unlockFromProgress(addressRef.current, engine.cleared)) announceRef.current()
    }, 250)
    return () => {
      window.clearInterval(poll)
      engine.stop()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    lookRef.current = look
    engineRef.current?.setLook(look)
  }, [look])

  // what you bought in the Shop goes into the run, and what the run uses is counted off
  useEffect(() => {
    engineRef.current?.setInventory(inventory)
  }, [inventory])
  useEffect(() => {
    if (engineRef.current) engineRef.current.onUse = markUsed
  }, [markUsed])
  // the Tournament tab asked to join this weekend's Boss Raid
  useEffect(() => {
    if (!raidPending) return
    onRaidStarted?.()
    if (!wallet.ready) {
      if (wallet.state === 'wrong-network') wallet.switchNetwork()
      else wallet.openConnect()
      return
    }
    if (!isRaidDay()) {
      toast.error('Boss Raids open on Saturday and Sunday (UTC).')
      return
    }
    engineRef.current?.startRaid(lookName(lookRef.current), wallet.address)
  }, [raidPending]) // eslint-disable-line react-hooks/exhaustive-deps

  // kills and cleared waves count for the daily quests, the Battle Pass and the Tournament
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    engine.onGameEvent = (e) => (e.type === 'kill' ? tracker.onKill() : tracker.onWave(e.info))
    return () => {
      engine.onGameEvent = null
    }
  }, [])

  useEffect(() => {
    addressRef.current = wallet.address
    markLocalRef.current = hubLock.markLocal
    saveRef.current = saveUnlock.save
  })
  useEffect(() => {
    announceRef.current = () => {
      markLocalRef.current()
      setUnlockNotice(true)
      toast.success('Hub unlocked!')
      toast.success('ARC CINEMA unlocked!')
      window.setTimeout(() => setUnlockNotice(false), 7000)
      // the unlock is also written to the wallet's onchain record, so it is there in any browser
      window.setTimeout(() => void saveRef.current(), 2200)
    }
  }, [])

  // no wallet or the wrong network: freeze the game completely until it is fixed
  useEffect(() => {
    const e = engineRef.current
    if (!e) return
    if (!wallet.ready) {
      e.locked = true
      e.mouse.down = false
      e.keys.clear()
      gatePausedRef.current = true
    } else if (gatePausedRef.current) {
      e.locked = false
      e.paused = false
      gatePausedRef.current = false
    }
  }, [wallet.ready])

  // the Hub, the Cinema and the Shop are hidden without a wallet (below), and the run is released from the Hub meanwhile
  const hubRef = useRef(hub)
  useEffect(() => {
    hubRef.current = hub
  })
  useEffect(() => {
    const e = engineRef.current
    if (!e) return
    if (!wallet.ready) e.closeHub(false)
    else if (hubRef.current) e.openHub()
  }, [wallet.ready])

  /** Every Play, Hub, Cinema and Shop click starts here: no wallet on Arc Testnet, no action. */
  const requireReady = () => {
    if (wallet.ready) return true
    if (wallet.state === 'wrong-network') wallet.switchNetwork()
    else wallet.openConnect()
    return false
  }
  const lockedHub = () => toast('Locked — Clear Wave 1 to unlock Hub')

  const getSnapshot = useCallback(() => engineRef.current?.snapshot() ?? null, [])

  const play = () => {
    if (!requireReady()) return
    setPosted(false)
    engineRef.current?.play()
  }

  const openHub = (kind: HubMode, cinema = false) => {
    if (!requireReady()) return
    if (!hubUnlocked) return lockedHub()
    engineRef.current?.openHub()
    tracker.onHub()
    setCelebrate(false)
    setHubCinema(cinema)
    setHub(kind)
  }
  const closeHub = (nextWave: boolean) => {
    engineRef.current?.closeHub(nextWave)
    setHub(null)
  }

  const toggleMute = () => {
    audio.setMuted(!muted)
    setMutedState(!muted)
  }

  const canPost = result !== null && result.score > best
  const post = async () => {
    if (!result) return
    if (!isConnected) return openConnect()
    if (await actions.submitScore(result.score)) setPosted(true)
  }
  const totalCleared = result ? result.cleared.reduce((a, b) => a + b, 0) : 0

  return (
    <div className="space-y-2.5">
      <div className="mx-auto flex max-w-xl justify-center gap-2">
        <button
          type="button"
          aria-disabled={!hubUnlocked}
          title={hubUnlocked ? undefined : 'Locked — Clear Wave 1 to unlock Hub'}
          className={`pill flex min-h-11 flex-1 items-center justify-center gap-1.5 px-4 text-sm font-semibold ${hubUnlocked ? '' : 'cursor-not-allowed opacity-50'}`}
          onClick={() => openHub('lobby')}
        >
          {hubUnlocked ? <Sparkles size={16} /> : <Lock size={16} />} Hub{hubUnlocked ? '' : ' · locked'}
        </button>
        <button
          type="button"
          aria-disabled={!hubUnlocked}
          title={hubUnlocked ? undefined : 'Locked — Clear Wave 1 to unlock Hub'}
          className={`pill flex min-h-11 flex-1 items-center justify-center gap-1.5 px-4 text-sm font-semibold ${hubUnlocked ? '' : 'cursor-not-allowed opacity-50'}`}
          onClick={() => openHub('lobby', true)}
        >
          {hubUnlocked ? <Clapperboard size={16} /> : <Lock size={16} />} Cinema{hubUnlocked ? '' : ' · locked'}
        </button>
        <button type="button" className="pill flex min-h-11 flex-1 items-center justify-center gap-1.5 px-4 text-sm font-semibold" onClick={() => requireReady() && setShopOpen(true)}>
          <ShoppingBag size={16} /> Shop
        </button>
      </div>
      <div className="glass-card mx-auto overflow-hidden p-1.5" style={{ maxWidth: 'max(320px, min(100%, calc((100dvh - 190px) * 1.6)))' }}>
        <div className="relative w-full overflow-hidden rounded-[18px]" style={{ aspectRatio: `${W} / ${H}`, background: '#9be3a0' }}>
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none select-none" style={{ cursor: mode === 'playing' ? 'none' : 'crosshair' }} />
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute music and sound effects' : 'Mute music and sound effects'}
            className="pill absolute bottom-3 left-3 flex h-11 w-11 items-center justify-center"
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <AudioSettings className="absolute bottom-3 left-[64px]" panelClass="bottom-14 left-0" />
          {mode === 'title' && hub === null && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-3">
              <button type="button" className="btn btn-primary pointer-events-auto px-6" onClick={play}>
                <Play size={18} fill="currentColor" /> Defend the street
              </button>
            </div>
          )}
          {unlockNotice && (
            <div className="pointer-events-none absolute inset-x-0 top-[22%] z-10 flex flex-col items-center gap-1.5 px-3">
              <span className="rounded-full px-4 py-1.5 text-sm font-extrabold text-white shadow-lg" style={{ background: 'linear-gradient(90deg,#16a34a,#46e39a)', border: '1px solid rgba(255,255,255,0.6)' }}>
                Hub unlocked!
              </span>
              <span className="rounded-full px-4 py-1.5 text-sm font-extrabold text-white shadow-lg" style={{ background: 'linear-gradient(90deg,#a855f7,#ff4fd8)', border: '1px solid rgba(255,255,255,0.6)' }}>
                ARC CINEMA unlocked!
              </span>
              <span className="rounded-full px-4 py-1.5 text-sm font-extrabold text-white shadow-lg" style={{ background: 'linear-gradient(90deg,#2f80ff,#7ef1ff)', border: '1px solid rgba(255,255,255,0.6)' }}>
                Go to Hub to celebrate!
              </span>
            </div>
          )}
          {raidOn && hub === null && (
            <div className="pointer-events-none absolute inset-x-0 top-[13%] flex justify-center px-3">
              <button type="button" className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-white shadow-lg" style={{ background: 'rgba(20,10,50,0.9)', border: '1px solid rgba(255,122,138,0.8)' }} onClick={() => engineRef.current?.leaveRaid()}>
                <Skull size={18} /> Leave the Boss Raid
              </button>
            </div>
          )}
          {mode === 'playing' && celebrate && hub === null && !raidOn && (
            <div className="pointer-events-none absolute inset-x-0 top-[13%] flex justify-center px-3">
              <button
                type="button"
                className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-white shadow-lg"
                style={{ background: 'linear-gradient(90deg,#a855f7,#ff4fd8)', border: '1px solid rgba(255,255,255,0.5)' }}
                onClick={() => openHub('wave')}
              >
                <PartyPopper size={18} /> Go to Hub to celebrate
              </button>
            </div>
          )}
          {mode === 'over' && (
            <div className="absolute inset-0 flex items-center justify-center p-3" style={{ background: 'rgba(18,45,69,0.55)' }}>
              <div className="glass-card w-full max-w-xs p-5 text-center">
                <p className="label">{result?.reason === 'street' ? 'The neighborhood fell' : 'You were overrun'}</p>
                <p className="display tnum text-6xl font-bold">{result?.score ?? 0}</p>
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  {totalCleared} {totalCleared === 1 ? 'wave' : 'waves'} cleared · {result?.kills} zombies · {result?.seconds}s
                </p>
                {totalCleared > 0 && (
                  <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--success)' }}>Waves survived can be claimed as USDC below.</p>
                )}
                <div className="mt-4 space-y-2">
                  <button className="btn btn-primary w-full" onClick={play}>
                    <RotateCcw size={18} /> Defend again
                  </button>
                  {posted ? (
                    <p className="text-sm font-semibold" style={{ color: 'var(--success)' }}>Posted onchain</p>
                  ) : canPost ? (
                    <button className="btn btn-ghost w-full" disabled={actions.busy !== null} onClick={() => void post()}>
                      <Upload size={18} /> {actions.busy ?? (isConnected ? `Post score · ${usd(SUBMIT_FEE, 2)} USDC` : 'Connect to post score')}
                    </button>
                  ) : (
                    <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
                      {best > 0 ? `Beat your onchain best of ${best} to post a new score.` : 'Score a point to post it onchain.'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
          {hub && wallet.ready && (
            <Suspense
              fallback={
                <div className="absolute inset-0 z-20 flex items-center justify-center gap-2 text-sm font-semibold text-white" style={{ background: '#171235' }}>
                  <Loader2 className="animate-spin" size={18} /> Loading the Hub...
                </div>
              }
            >
              <HubView
                look={look}
                startInCinema={hubCinema}
                mode={hub}
                onLook={onLook}
                onClose={closeHub}
                game={{
                  running: hub === 'wave',
                  score: () => (hub === 'wave' ? (engineRef.current?.score ?? 0) : 0),
                  buy: (item) => engineRef.current?.buy(item) ?? { ok: false, msg: 'Not available right now' },
                }}
              />
            </Suspense>
          )}
          <WalletGate state={wallet.state} wasPlaying={mode === 'playing'} switching={wallet.switching} onConnect={wallet.openConnect} onSwitch={wallet.switchNetwork} />
          {shopOpen && wallet.ready && (
            <div className="absolute inset-0 z-20 overflow-y-auto p-2" style={{ background: 'rgba(5,8,24,0.78)' }}>
              <div className="mx-auto max-w-2xl">
                <UsdcShop onClose={() => setShopOpen(false)} />
              </div>
            </div>
          )}
        </div>
      </div>
      <Minimap getSnapshot={getSnapshot} />
      <Rewards waves={waves} />
      <HomeCards
        onEnterHub={() => openHub('lobby')}
        onOpenBoard={onOpenBoard}
        hubUnlocked={hubUnlocked}
        onLocked={lockedHub}
        savedOnchain={hubLock.savedOnchain}
        saving={saveUnlock.busy}
        onSave={() => void saveUnlock.save()}
      />
    </div>
  )
}
