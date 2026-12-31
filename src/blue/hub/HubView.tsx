import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import AudioSettings from '../AudioSettings'
import { useSeasonPoints } from '../tournament/PassBar'
import { levelFor, passLevelOf, type PassKind } from '../tournament/pass'
import { useAccount } from 'wagmi'
import { lookName } from '../characters'
import { HubNet, type NetStatus } from './multiplayer'
import type { MiniResult } from './minigames'
import { shortAddr } from '@/lib/chain'
import { ArrowLeft, Users, Clapperboard, DoorOpen, GlassWater, Store, Hand, Lock, MessageCircle, Moon, Music, PartyPopper, Shirt, SkipForward, Sun, Volume2, VolumeX, X, ZoomIn, ZoomOut } from 'lucide-react'
import { audio, HUB_TRACK } from '../audio'
import { useMyInfo } from '../hooks'
import Avatar from '../Avatar'
import type { Look } from '../voxel'
import { drawItemIcon } from '../foodIcons'
import { STALL_BY_ID, type BuyResult, type MenuItem } from '../menu'
import UsdcShop from '../shop/UsdcShop'
import { YouTubeScreen } from '../media/YouTubeScreen'
import { THEATRE } from './cinemaRoom'
import { HubEngine, type Emote, type HubInfo } from './HubEngine'
import { HATS, OUTFITS, SHIRTS, isUnlocked, loadBestScore, withCosmetic } from './cosmetics'

export type HubMode = 'lobby' | 'wave'

export interface HubGame {
  /** Score of the run in progress (0 when no run is active). */
  score: () => number
  running: boolean
  buy: (item: MenuItem) => BuyResult
}

interface Props {
  look: Look
  /** Open the Hub already inside ARC CINEMA (the Cinema button on the main screen). */
  startInCinema?: boolean
  game: HubGame
  mode: HubMode
  onLook: (look: Look) => void
  onClose: (nextWave: boolean) => void
}

const EMOTES: { kind: Emote; label: string; icon: ReactNode }[] = [
  { kind: 'hi', label: 'Hi', icon: <MessageCircle size={16} /> },
  { kind: 'wave', label: 'Wave', icon: <Hand size={16} /> },
  { kind: 'dance', label: 'Dance', icon: <Music size={16} /> },
  { kind: 'cheer', label: 'Cheer', icon: <PartyPopper size={16} /> },
]

const sameColor = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex h-11 w-11 items-center justify-center rounded-full text-white"
      style={{ background: 'rgba(23,18,53,0.78)', border: '1px solid rgba(255,255,255,0.28)' }}
    >
      {children}
    </button>
  )
}

function Chip({ active, locked, need, onClick, children }: { active: boolean; locked: boolean; need: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={locked}
      onClick={onClick}
      className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed"
      style={{
        background: active ? 'var(--accent)' : 'rgba(255,255,255,0.7)',
        color: active ? '#fff' : 'var(--ink)',
        border: `2px solid ${active ? 'var(--accent)' : 'rgba(18,45,69,0.12)'}`,
        opacity: locked ? 0.55 : 1,
      }}
    >
      {children}
      {locked && (
        <span className="flex items-center gap-0.5 text-[10px] opacity-80">
          <Lock size={10} /> {need}
        </span>
      )}
    </button>
  )
}

function ItemIcon({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current?.getContext('2d')
    if (!c) return
    c.clearRect(0, 0, 44, 44)
    drawItemIcon(c, id, 22, 22, 38)
  }, [id])
  return <canvas ref={ref} width={44} height={44} className="shrink-0" aria-hidden />
}

function StallPanel({ stallId, game, onBought, onClose }: { stallId: string; game: HubGame; onBought: () => void; onClose: () => void }) {
  const stall = STALL_BY_ID[stallId]
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [score, setScore] = useState(game.score())
  if (!stall) return null
  const buy = (item: MenuItem) => {
    const r = game.buy(item)
    setMsg({ ok: r.ok, text: r.msg })
    setScore(game.score())
    if (r.ok) onBought()
  }
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-2" style={{ background: 'rgba(10,6,30,0.62)' }}>
      <div className="glass-card max-h-full w-full max-w-md overflow-y-auto p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="label flex items-center gap-1.5">
              <Store size={13} /> {stall.name}
            </p>
            <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
              {game.running ? `Pay with Score from this run. You have ${score}.` : 'Start a run in Blue Street to earn Score you can spend here.'} No money, no tokens.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm shrink-0 px-3" onClick={onClose} aria-label="Close the menu">
            <X size={16} />
          </button>
        </div>
        <ul className="mt-2 space-y-1.5">
          {stall.items.map((item) => (
            <li key={item.id} className="glass-inner flex items-center gap-2.5 p-2">
              <ItemIcon id={item.id} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{item.name}</p>
                <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
                  {item.desc}
                </p>
              </div>
              <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={() => buy(item)}>
                {item.price} Score
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 min-h-5 text-xs font-semibold" style={{ color: msg ? (msg.ok ? '#0e8f5a' : '#c4264a') : 'var(--muted)' }} role="status">
          {msg?.text ?? 'Food buffs start with the next wave and last one wave.'}
        </p>
      </div>
    </div>
  )
}

const SCREEN_BOX = {
  left: `${(THEATRE.x / 960) * 100}%`,
  top: `${(THEATRE.y / 600) * 100}%`,
  width: `${(THEATRE.w / 960) * 100}%`,
  height: `${(THEATRE.h / 600) * 100}%`,
}

/** What other players call you in the shared Hub. */
function myName(look: Look, address: string | undefined): string {
  if (look.character && look.character !== 'hero') return lookName(look)
  return address ? `Player ${address.slice(2, 6)}` : 'Player'
}

/** The Arc video on the cinema's big screen. */
function ScreenPlayer({ onLeave, net }: { onLeave: () => void; net: HubNet | null }) {
  // everyone in the cinema watches the same moment of the video: start where the screening is and keep in step
  const [startAt] = useState(() => (net && net.status === 'online' ? net.showSeconds() : 0))
  return (
    <YouTubeScreen
      onLeave={onLeave}
      leaveLabel="Leave to the Hub (Esc)"
      leaveIcon={<DoorOpen size={16} />}
      style={SCREEN_BOX}
      startAt={startAt}
      syncTime={() => (net && net.status === 'online' && net.show.startedAt !== null ? net.showSeconds() : null)}
    />
  )
}

function ShopPanel({ look, best, onLook, onClose }: { look: Look; best: number; onLook: (l: Look) => void; onClose: () => void }) {
  // an item opens with a high enough best Score, or with the Battle Pass level that rewards it
  const level = levelFor(useSeasonPoints())
  const open = (unlock: number, kind: PassKind, id: string) => best >= unlock || (passLevelOf(kind, id) > 0 && level >= passLevelOf(kind, id))
  const need = (unlock: number, kind: PassKind, id: string) => (passLevelOf(kind, id) > 0 ? `Score ${unlock} or Pass level ${passLevelOf(kind, id)}` : `Score ${unlock}`)
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-2" style={{ background: 'rgba(10,6,30,0.62)' }}>
      <div className="glass-card max-h-full w-full max-w-xl overflow-y-auto p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="label flex items-center gap-1.5">
              <Shirt size={13} /> Outfit Shop
            </p>
            <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
              Free and cosmetic only. Items unlock with your best Score in the game: {best} so far.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm shrink-0 px-3" onClick={onClose} aria-label="Close the Outfit Shop">
            <X size={16} />
          </button>
        </div>
        <div className="mt-2 flex items-start gap-3">
          <div className="glass-inner flex shrink-0 items-end justify-center px-3 pb-2 pt-1">
            <Avatar look={look} scale={1.7} />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="label mb-1">Shirt color</p>
              <div className="flex flex-wrap gap-1.5">
                {SHIRTS.map((s) => {
                  const locked = !isUnlocked(best, s.unlock)
                  return (
                    <Chip key={s.name} active={sameColor(look.primary, s.color)} locked={locked} need={`Score ${s.unlock}`} onClick={() => onLook(withCosmetic(look, { primary: s.color }))}>
                      <span className="h-3.5 w-3.5 rounded-md border border-white/60" style={{ background: s.color }} />
                      {s.name}
                    </Chip>
                  )
                })}
              </div>
            </div>
            <div>
              <p className="label mb-1">Hat</p>
              <div className="flex flex-wrap gap-1.5">
                {HATS.map((h) => (
                  <Chip key={h.id} active={(look.hat ?? 'none') === h.id} locked={!open(h.unlock, 'hat', h.id)} need={need(h.unlock, 'hat', h.id)} onClick={() => onLook(withCosmetic(look, { hat: h.id }))}>
                    {h.name}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <p className="label mb-1">Outfit</p>
              <div className="flex flex-wrap gap-1.5">
                {OUTFITS.map((o) => (
                  <Chip key={o.id} active={(look.outfit ?? 'none') === o.id} locked={!open(o.unlock, 'outfit', o.id)} need={need(o.unlock, 'outfit', o.id)} onClick={() => onLook(withCosmetic(look, { outfit: o.id }))}>
                    {o.name}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <p className="label mb-1">Gun skin and effect (Battle Pass)</p>
              <div className="flex flex-wrap gap-1.5">
                <Chip active={!look.bullets} locked={false} need="" onClick={() => onLook(withCosmetic(look, { bullets: undefined }))}>Standard bullets</Chip>
                <Chip active={look.bullets === 'neon'} locked={level < passLevelOf('bullets', 'neon')} need={`Pass level ${passLevelOf('bullets', 'neon')}`} onClick={() => onLook(withCosmetic(look, { bullets: 'neon' }))}>Neon bullets</Chip>
                <Chip active={!look.trail} locked={false} need="" onClick={() => onLook(withCosmetic(look, { trail: undefined }))}>No trail</Chip>
                <Chip active={look.trail === 'sparkle'} locked={level < passLevelOf('trail', 'sparkle')} need={`Pass level ${passLevelOf('trail', 'sparkle')}`} onClick={() => onLook(withCosmetic(look, { trail: 'sparkle' }))}>Sparkle trail</Chip>
              </div>
              <p className="mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>Battle Pass level {level}. Season Points come from playing, never from buying.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** The Blue Night Hub overlay: a walkable neon seaside city with no combat. */
export default function HubView({ look, game, startInCinema, mode, onLook, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<HubEngine | null>(null)
  const lookRef = useRef(look)
  const [info, setInfo] = useState<HubInfo>({ area: 'Blue Night Hub', kind: null, stall: null, prompt: null })
  const [far, setFar] = useState(false)
  const [night, setNight] = useState(true)
  const [muted, setMuted] = useState(audio.isMuted())
  const [shop, setShop] = useState(false)
  const [stallId, setStallId] = useState<string | null>(null)
  const [usdcShop, setUsdcShop] = useState(false)
  const [watch, setWatch] = useState(false)
  const { address } = useAccount()
  const addressRef = useRef(address)
  const [people, setPeople] = useState<{ status: NetStatus; names: { name: string; address: string | null; you?: boolean }[] }>({ status: 'off', names: [] })
  const [peopleOpen, setPeopleOpen] = useState(false)
  const [net, setNet] = useState<HubNet | null>(null)
  const [djOn, setDjOn] = useState(false)
  const [djMsg, setDjMsg] = useState<string | null>(null)
  const [miniMsg, setMiniMsg] = useState<string | null>(null)
  const [screenOn, setScreenOn] = useState(false)
  const { best: chainBest } = useMyInfo()
  const best = Math.max(loadBestScore(), chainBest)

  // sitting down starts a camera move to the big screen; the video appears on it once the move is done
  const onWatch = useCallback((open: boolean) => {
    setWatch(open)
    if (!open) {
      setScreenOn(false)
    }
  }, [])
  // DJ Mode messages show for a moment
  const onDj = useCallback((on: boolean) => {
    setDjOn(on)
    setDjMsg(on ? 'DJ Mode ON — Music up!' : 'DJ Mode OFF')
  }, [])
  const onMini = useCallback((r: MiniResult) => {
    const name = r.kind === 'dance' ? 'Disco Dance' : 'Arcade Shooting'
    setMiniMsg(r.hits > 0 ? `${name}: ${r.hits} ${r.hits === 1 ? 'hit' : 'hits'}. Up to +${Math.min(20, r.hits)} Tournament points (limit 20 a day per game, 40 a day in all).` : `${name}: no hits this time. Try again!`)
  }, [])
  useEffect(() => {
    if (!miniMsg) return
    const id = setTimeout(() => setMiniMsg(null), 6000)
    return () => clearTimeout(id)
  }, [miniMsg])
  useEffect(() => {
    if (!djMsg) return
    const id = setTimeout(() => setDjMsg(null), 2600)
    return () => clearTimeout(id)
  }, [djMsg])
  useEffect(() => {
    if (!watch) return
    const id = setTimeout(() => setScreenOn(true), 550)
    return () => clearTimeout(id)
  }, [watch])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const net = new HubNet()
    const profile = () => ({ name: myName(lookRef.current, addressRef.current), address: addressRef.current ?? null, look: lookRef.current })
    net.onChange = () =>
      setPeople({
        status: net.status,
        names: [{ name: myName(lookRef.current, addressRef.current), address: addressRef.current ?? null, you: true }, ...[...net.remotes.values()].map((r) => ({ name: r.look.character && r.look.character !== 'hero' ? lookName(r.look) : r.name, address: r.address }))],
      })
    const engine = new HubEngine(canvas, lookRef.current, { onInfo: setInfo, onShop: () => setShop(true), onStall: (id) => (id === 'usdc-shop' ? setUsdcShop(true) : setStallId(id)), onWatch, onDj, onMini }, net)
    net.start(profile())
    setNet(net)
    engineRef.current = engine
    engine.start()
    if (startInCinema) engine.enterCinema()
    audio.startMusic(HUB_TRACK)
    return () => {
      net.stop()
      engine.stop()
      engineRef.current = null
    }
  }, [onWatch, onDj, onMini, startInCinema])

  useEffect(() => {
    lookRef.current = look
    addressRef.current = address
    engineRef.current?.setLook(look)
    engineRef.current?.net?.updateProfile({ name: myName(look, address), address: address ?? null, look })
  }, [look, address])

  const emote = (kind: Emote) => void engineRef.current?.doEmote(kind)
  const toggleFar = () => {
    engineRef.current?.setFar(!far)
    setFar(!far)
  }
  const toggleNight = () => {
    engineRef.current?.setNight(!night)
    setNight(!night)
  }
  const toggleMute = () => {
    audio.setMuted(!muted)
    setMuted(!muted)
  }


  const context = info.prompt ? (
    <button type="button" className="btn btn-primary btn-sm" onClick={() => engineRef.current?.interact()}>
      {info.prompt.id === 'exit' ? <DoorOpen size={16} /> : <Clapperboard size={16} />} {info.prompt.label}
    </button>
  ) : info.stall ? (
    <button type="button" className="btn btn-primary btn-sm" onClick={() => setStallId(info.stall?.id ?? null)}>
      <Store size={16} /> {info.stall.name} menu (E)
    </button>
  ) : info.kind === 'market' ? (
      <button type="button" className="btn btn-primary btn-sm" onClick={() => emote('drink')}>
        <GlassWater size={16} /> Order drink
      </button>
    ) : info.kind === 'shop' ? (
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setShop(true)}>
        <Shirt size={16} /> Outfit Shop
      </button>
    ) : null

  return (
    <div className="absolute inset-0 z-20 select-none" style={{ background: '#171235' }}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" aria-label="Blue Night Hub" />

      <div className="absolute left-2 top-2 flex flex-col items-start gap-1.5">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onClose(mode === 'wave')}>
          {mode === 'wave' ? <SkipForward size={16} /> : <ArrowLeft size={16} />} {mode === 'wave' ? 'Next Wave' : 'Back'}
        </button>
        <span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: 'rgba(23,18,53,0.78)', border: '1px solid rgba(255,255,255,0.28)' }}>
          Blue Night Hub · {info.area}
        </span>
        {people.status !== 'off' && (
          <button type="button" className="flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-white" style={{ background: 'rgba(23,18,53,0.78)', border: '1px solid rgba(126,241,255,0.5)' }} aria-expanded={peopleOpen} onClick={() => setPeopleOpen((v) => !v)}>
            <Users size={14} />
            {people.status === 'online' ? `${people.names.length} ${people.names.length === 1 ? 'player' : 'players'} in Hub now` : 'Connecting to the shared Hub...'}
          </button>
        )}
        {peopleOpen && people.status === 'online' && (
          <ul className="max-h-40 w-52 overflow-y-auto rounded-2xl p-2 text-xs text-white" style={{ background: 'rgba(23,18,53,0.92)', border: '1px solid rgba(255,255,255,0.28)' }}>
            {people.names.map((n, i) => (
              <li key={i} className="flex items-center justify-between gap-2 px-1.5 py-1">
                <span className="truncate font-semibold">{n.name}{n.you ? ' (you)' : ''}</span>
                <span className="mono shrink-0 opacity-70">{n.address ? shortAddr(n.address) : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="absolute right-2 top-[28%] flex flex-col gap-1.5">
        <RoundButton label={far ? 'Zoom in' : 'Zoom out'} onClick={toggleFar}>
          {far ? <ZoomIn size={18} /> : <ZoomOut size={18} />}
        </RoundButton>
        <RoundButton label={night ? 'Switch to day' : 'Switch to night'} onClick={toggleNight}>
          {night ? <Sun size={18} /> : <Moon size={18} />}
        </RoundButton>
        <RoundButton label={muted ? 'Unmute' : 'Mute'} onClick={toggleMute}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </RoundButton>
        <AudioSettings panelClass="right-12 top-0" />
      </div>

      {miniMsg && (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 flex justify-center px-6">
          <span className="rounded-2xl px-4 py-2 text-center text-sm font-bold text-white" style={{ background: 'rgba(23,18,53,0.94)', border: '2px solid #ffe27a' }} role="status">
            {miniMsg}
          </span>
        </div>
      )}

      {(djMsg || djOn) && (
        <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-14">
          <span
            className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-white"
            style={{ background: djOn ? 'rgba(168,28,140,0.92)' : 'rgba(23,18,53,0.92)', border: `2px solid ${djOn ? '#ff4fd8' : '#7ef1ff'}` }}
            role="status"
          >
            {djOn ? <Volume2 size={18} /> : <VolumeX size={18} />} {djMsg ?? 'DJ Mode ON — Music up!'}
          </span>
        </div>
      )}

      <div className={`absolute inset-x-2 bottom-2 flex flex-col items-center gap-1.5 ${screenOn ? 'hidden' : ''}`}>
        <p className="rounded-full px-3 py-1 text-center text-[11px] font-semibold text-white" style={{ background: 'rgba(23,18,53,0.7)' }}>
          {info.kind === 'cinema' ? 'ARC CINEMA: E near a seat to sit and watch · move to stand up · Esc to leave' : info.kind === 'disco' ? 'Architects Disco: hit Dance or Cheer on the rainbow floor' : 'WASD or arrows to walk · keys 1-4 for emotes · E to use what is nearby'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {EMOTES.map((e) => (
            <button
              key={e.kind}
              type="button"
              onClick={() => emote(e.kind)}
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold text-white"
              style={{ background: 'rgba(168,85,247,0.82)', border: '1px solid rgba(255,255,255,0.3)' }}
            >
              {e.icon} {e.label}
            </button>
          ))}
          {context}
        </div>
      </div>

      {watch && screenOn && <ScreenPlayer net={net} onLeave={() => engineRef.current?.exitCinema()} />}
      {usdcShop && (
        <div className="absolute inset-0 z-30 overflow-y-auto p-2" style={{ background: 'rgba(5,8,24,0.78)' }}>
          <div className="mx-auto max-w-2xl">
            <UsdcShop onClose={() => setUsdcShop(false)} />
          </div>
        </div>
      )}
      {stallId && <StallPanel key={stallId} stallId={stallId} game={game} onBought={() => emote('drink')} onClose={() => setStallId(null)} />}
      {shop && <ShopPanel look={look} best={best} onLook={onLook} onClose={() => setShop(false)} />}
    </div>
  )
}
