import { useEffect, useRef } from 'react'
import { Lock, ArrowRight, Medal, Sparkles } from 'lucide-react'
import { shortAddr } from '@/lib/chain'
import { useBoard, useClock } from './tournament/tHooks'

const CARD = 'flex flex-col rounded-3xl p-3.5 text-white sm:p-4'
const CARD_STYLE = { background: 'linear-gradient(180deg,#12204a,#0b1431)', border: '1px solid rgba(126,241,255,0.24)' } as const

const NEON = ['#ff4fd8', '#a855f7', '#38bdf8', '#ffe27a', '#7ef1ff']

/** A small night view of the Hub, drawn once: neon towers, Architects Disco, ARC CINEMA and the food stalls. */
function HubPreview() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const W = 360
    const H = 190
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, '#120a2e')
    sky.addColorStop(1, '#3a1c71')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)
    // stars and moon
    const state = { seed: 7 }
    const rand = () => {
      state.seed = (state.seed * 16807) % 2147483647
      return state.seed / 2147483647
    }
    ctx.fillStyle = '#ffffff'
    for (let i = 0; i < 40; i++) ctx.fillRect(rand() * W, rand() * 80, 1.5, 1.5)
    ctx.fillStyle = '#fff3c4'
    ctx.beginPath()
    ctx.arc(322, 26, 12, 0, Math.PI * 2)
    ctx.fill()
    // tall neon towers
    const towers: [number, number, number, string][] = [[10, 54, 38, NEON[2]], [52, 30, 34, NEON[0]], [92, 46, 30, NEON[3]], [262, 38, 36, NEON[1]], [304, 56, 42, NEON[4]]]
    for (const [x, y, w, edge] of towers) {
      ctx.fillStyle = '#241552'
      ctx.fillRect(x, y, w, 118 - y + 40)
      ctx.fillStyle = edge
      ctx.fillRect(x, y, w, 3)
      for (let wy = y + 8; wy < 128; wy += 10) {
        for (let wx = x + 4; wx < x + w - 4; wx += 8) {
          ctx.fillStyle = rand() < 0.65 ? NEON[Math.floor(rand() * NEON.length)] : '#1a1040'
          ctx.fillRect(wx, wy, 4, 5)
        }
      }
    }
    // ground
    ctx.fillStyle = '#2a2350'
    ctx.fillRect(0, 128, W, H - 128)
    // Architects Disco with a rainbow floor
    ctx.fillStyle = '#3b1f66'
    ctx.fillRect(126, 70, 110, 58)
    ctx.fillStyle = NEON[0]
    ctx.fillRect(126, 70, 110, 3)
    ctx.fillStyle = '#0e0a24'
    ctx.fillRect(134, 78, 94, 16)
    ctx.fillStyle = NEON[0]
    ctx.font = '700 10px "Space Grotesk", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('ARCHITECTS DISCO', 181, 86.5)
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = `hsl(${i * 40} 90% 58%)`
      ctx.fillRect(126 + i * 12.3, 112, 11.5, 16)
    }
    // ARC CINEMA marquee
    ctx.fillStyle = '#2a1650'
    ctx.fillRect(244, 84, 100, 44)
    ctx.fillStyle = '#0e0a24'
    ctx.fillRect(250, 90, 88, 16)
    ctx.strokeStyle = NEON[3]
    ctx.lineWidth = 1.5
    ctx.strokeRect(250, 90, 88, 16)
    ctx.fillStyle = NEON[4]
    ctx.fillText('ARC CINEMA', 294, 98.5)
    for (let x = 252; x < 336; x += 8) {
      ctx.fillStyle = x % 16 === 4 ? NEON[3] : NEON[0]
      ctx.fillRect(x, 86, 3, 3)
    }
    ctx.fillStyle = '#9b1237'
    ctx.fillRect(280, 112, 28, 16)
    // food stalls
    const stalls = [NEON[0], NEON[3], NEON[2], NEON[1]]
    stalls.forEach((c, i) => {
      const x = 10 + i * 28
      ctx.fillStyle = '#3a2a55'
      ctx.fillRect(x, 112, 24, 16)
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = k % 2 ? '#ffffff' : c
        ctx.fillRect(x - 1 + k * 6.5, 104, 6.5, 8)
      }
    })
    // street lamps and the walkway
    for (const x of [112, 250, 346]) {
      ctx.fillStyle = '#4b3f7a'
      ctx.fillRect(x, 124, 2, 22)
      ctx.fillStyle = NEON[3]
      ctx.fillRect(x - 3, 120, 8, 5)
    }
    ctx.fillStyle = '#3a2f63'
    ctx.fillRect(0, 150, W, 40)
    ctx.fillStyle = NEON[3]
    for (let x = 6; x < W; x += 30) ctx.fillRect(x, 168, 16, 2)
  }, [])
  return <canvas ref={ref} width={360} height={190} className="h-auto w-full rounded-2xl" aria-label="Preview of Blue Night Hub at night" />
}

const STEPS = ['Shoot zombies to earn Score', 'Buy health, ammo and guns in the Shop with USDC', 'Clear Waves to unlock Sunny Block and Violet Lane']

/** Three cards under the game: the Hub, how to play, and the top five. */
export default function HomeCards({
  onEnterHub,
  onOpenBoard,
  hubUnlocked,
  onLocked,
  savedOnchain,
  saving,
  onSave,
}: {
  onEnterHub: () => void
  onOpenBoard: () => void
  hubUnlocked: boolean
  onLocked: () => void
  savedOnchain: boolean
  saving: boolean
  onSave: () => void
}) {
  const { week } = useClock()
  const rows = useBoard(week).data?.rows ?? []
  const top = Array.from({ length: 5 }, (_, i) => rows[i] ?? null)

  return (
    <section className="grid gap-2.5 md:grid-cols-3" aria-label="More about Blue Story">
      <article className={CARD} style={CARD_STYLE}>
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#ff4fd8]">Blue Night Hub</p>
        <div className="mt-2">
          <HubPreview />
        </div>
        <p className="mt-2 text-xs text-pretty text-white/70">Walk a neon seaside city at night: Architects Disco, ARC CINEMA and the food stalls.</p>
        {hubUnlocked ? (
          <>
            <p className="mt-3 text-sm font-bold text-[#46e39a]">Hub unlocked!</p>
            <button type="button" className="btn btn-primary mt-2 w-full" onClick={onEnterHub}>
              <Sparkles size={16} /> Enter Hub
            </button>
            {!savedOnchain && (
              <button type="button" className="btn btn-ghost btn-sm mt-2 w-full" disabled={saving} onClick={onSave}>
                {saving ? 'Saving...' : 'Save unlock to wallet'}
              </button>
            )}
          </>
        ) : (
          <>
            <button type="button" aria-disabled="true" className="btn btn-primary mt-3 w-full cursor-not-allowed opacity-50" style={{ filter: 'grayscale(1)' }} onClick={onLocked}>
              <Lock size={16} /> Enter Hub
            </button>
            <p className="mt-1.5 text-center text-xs font-semibold text-[#8f9bbd]">Locked — Clear Wave 1 to unlock Hub</p>
          </>
        )}
      </article>

      <article className={CARD} style={CARD_STYLE}>
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#7ef1ff]">How to play</p>
        <ol className="mt-3 space-y-2.5">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-start gap-3 rounded-2xl p-2.5" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)' }}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-extrabold" style={{ background: ['#2f80ff', '#a855f7', '#ff4fd8'][i] }}>
                {i + 1}
              </span>
              <span className="text-sm font-semibold text-pretty">{s}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-white/60">WASD or arrows to move, mouse to aim, hold click to shoot. Move fast to dodge the goo from Shooter Zombies. Touch: drag on the left to move, tap on the right to shoot.</p>
      </article>

      <article className={CARD} style={CARD_STYLE}>
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#ffe27a]">
          <Medal size={13} /> Leaderboard top 5 · Tournament
        </p>
        <ol className="mt-3 space-y-1.5">
          {top.map((r, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl px-3 py-2" style={{ background: 'rgba(255,255,255,0.06)', opacity: r ? 1 : 0.6 }}>
              <span className="w-5 text-sm font-extrabold text-[#ffe27a]">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r ? shortAddr(r.player) : `Player ${i + 1}`}</span>
              <span className="tnum text-sm font-bold">{r ? r.score : 0}</span>
            </li>
          ))}
        </ol>
        <button type="button" className="btn btn-ghost mt-3 w-full" onClick={onOpenBoard}>
          Full leaderboard <ArrowRight size={16} />
        </button>
      </article>
    </section>
  )
}
