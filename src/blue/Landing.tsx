import { useEffect, useRef, useState } from 'react'
import { ConnectKitButton } from 'connectkit'
import { Clapperboard, Coins, Crosshair, Lock, Play, Sparkles } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { useAccount } from 'wagmi'
import { CHAIN_ID, shortAddr, usd } from '@/lib/chain'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import LandingHeroes from './LandingHeroes'
import { useWalletReady } from '@/hooks/useWalletReady'
import { useHubUnlock } from './progress'

/** Where the player goes when they leave the landing page. */
export type Entry = 'play' | 'hub'

const BOXES = [
  { icon: Crosshair, color: '#ff6b8a', title: 'SHOOT ZOMBIES', text: 'Clear Waves on Blue Street, Sunny Block and Violet Lane. Zombies come from every side, 1 Boss every Wave.' },
  { icon: Sparkles, color: '#ff4fd8', title: 'BLUE NIGHT HUB', text: 'After a Wave, celebrate in the Hub: Architects Disco, food stalls, and ARC CINEMA.' },
  { icon: Coins, color: '#46e39a', title: 'EARN USDC REWARDS', text: 'Playing is free. Earn 0.05 USDC per Wave survived, up to 0.30 USDC a day. Testnet only.' },
]

/** A night skyline of lit windows behind everything on the page. */
function Skyline() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    c.width = 1200
    c.height = 260
    const state = { seed: 11 }
    const rand = () => {
      state.seed = (state.seed * 16807) % 2147483647
      return state.seed / 2147483647
    }
    const lit = ['#ff4fd8', '#ffe27a', '#38bdf8', '#7ef1ff']
    let x = 0
    while (x < 1200) {
      const w = 54 + Math.floor(rand() * 60)
      const h = 70 + Math.floor(rand() * 150)
      ctx.fillStyle = '#0c1334'
      ctx.fillRect(x, 260 - h, w, h)
      ctx.fillStyle = '#141d4a'
      ctx.fillRect(x, 260 - h, w, 4)
      for (let y = 260 - h + 12; y < 250; y += 15) {
        for (let wx = x + 7; wx < x + w - 8; wx += 12) {
          ctx.fillStyle = rand() < 0.38 ? lit[Math.floor(rand() * lit.length)] : '#10183e'
          ctx.fillRect(wx, y, 6, 8)
        }
      }
      x += w + 6
    }
  }, [])
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-44 w-full opacity-60 sm:h-56" />
}

function ConnectBar() {
  const { isConnected, chainId } = useAccount()
  const balance = useUsdcBalance()
  return (
    <div className="flex items-center gap-2">
      {isConnected && balance !== undefined && chainId === CHAIN_ID && (
        <span className="pill tnum inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-semibold">
          <TokenUSDC variant="branded" size={18} /> {usd(balance)}
        </span>
      )}
      <ConnectKitButton.Custom>
        {({ isConnected: connected, show, address }) => (
          <button type="button" className="btn btn-primary btn-sm" onClick={show}>
            {connected ? shortAddr(address) : 'Connect'}
          </button>
        )}
      </ConnectKitButton.Custom>
    </div>
  )
}


/** The first screen of the site: nothing plays and nothing loads until you press PLAY. */
export default function Landing({ onStart }: { onStart: (entry: Entry) => void }) {
  const wallet = useWalletReady()
  const lock = useHubUnlock()
  const hubUnlocked = lock.unlocked
  const [pending, setPending] = useState<Entry | null>(null)

  /** PLAY and Enter Hub need a wallet on Arc Testnet: without one they open the wallet flow instead, then carry on by themselves. */
  const go = (entry: Entry) => {
    if (wallet.ready) return onStart(entry)
    setPending(entry)
    if (wallet.state === 'wrong-network') wallet.switchNetwork()
    else wallet.openConnect()
  }
  useEffect(() => {
    if (pending && wallet.ready) onStart(pending)
  }, [pending, wallet.ready, onStart])

  return (
    <div className="relative z-10 flex min-h-dvh flex-col overflow-hidden">
      <Skyline />
      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pb-8 pt-3">
        <div className="flex justify-end">
          <ConnectBar />
        </div>

        <header className="mt-2 text-center">
          <h1 className="voxel-title">BLUE STORY</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-pretty sm:text-base" style={{ color: 'var(--ink-2)' }}>
            <strong style={{ color: '#7ef1ff' }}>Protecting the Architects</strong> — Defend 3 neighborhoods: Blue Street, Sunny Block, Violet Lane.
          </p>
        </header>

        <LandingHeroes />

        <div className="mt-4 flex justify-center">
          <button type="button" className="play-button" onClick={() => go('play')}>
            <Play size={30} fill="currentColor" /> PLAY
          </button>
        </div>
        {wallet.state === 'wrong-network' && (
          <p className="mt-3 text-center text-sm font-semibold text-pretty" style={{ color: '#ffe27a' }}>
            Wrong network — Switch to Arc Testnet{' '}
            <button type="button" className="btn btn-ghost btn-sm ml-1 align-middle" disabled={wallet.switching} onClick={wallet.switchNetwork}>
              Switch Network
            </button>
          </p>
        )}
        {wallet.state === 'disconnected' && (
          <p className="mt-3 text-center text-sm text-pretty" style={{ color: 'var(--muted)' }}>Connect your wallet to play. Testnet only.</p>
        )}

        <ul className="mt-7 grid gap-3 md:grid-cols-3">
          {BOXES.map(({ icon: Icon, color, title, text }) => (
            <li key={title} className="glass-card p-4">
              <p className="flex items-center gap-2 text-sm font-extrabold tracking-wide" style={{ color }}>
                <Icon size={17} /> {title}
              </p>
              <p className="mt-1.5 text-sm text-pretty" style={{ color: 'var(--ink-2)' }}>
                {text}
              </p>
              {title === 'BLUE NIGHT HUB' &&
                (hubUnlocked ? (
                  <div className="mt-3 space-y-2">
                    <p className="text-sm font-bold" style={{ color: '#46e39a' }}>Hub unlocked!</p>
                    <button type="button" className="btn btn-primary btn-sm w-full" onClick={() => go('hub')}>
                      <Sparkles size={16} /> Enter Hub
                    </button>
                  </div>
                ) : (
                  <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold" style={{ color: '#8f9bbd' }}>
                    <Lock size={14} className="shrink-0" /> Locked — Clear Wave 1 to unlock Hub
                  </p>
                ))}
            </li>
          ))}
        </ul>

        <p className="mt-5 text-center text-sm text-pretty" style={{ color: 'var(--ink-2)' }}>
          <span className="label mr-2" style={{ color: '#ffe27a' }}>HOW TO PLAY</span>
          WASD / arrows to move, mouse to aim, hold click to shoot. E to use what is nearby. Clear Waves to unlock the next street.
        </p>

        <p className="mt-auto flex items-center justify-center gap-1.5 pt-6 text-center text-xs text-pretty" style={{ color: 'var(--subtle)' }}>
          <Clapperboard size={13} className="shrink-0" /> Blue Story — a zombie street-defense game on Arc Testnet. Testnet only, test USDC has no real value.
        </p>
      </div>
    </div>
  )
}
