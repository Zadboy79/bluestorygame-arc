import { useEffect, useRef } from 'react'
import { characterDef, drawPlayer, type Pose } from './characters'
import { block } from './voxel'
import type { CharacterId } from './voxel'

// Sam, Bobbilee and Tim, standing together on a night street. Same voxel characters, colors and outfits as in the game.
const W = 960
const H = 484
const FEET = 372

interface Hero {
  id: CharacterId
  x: number
  scale: number
  phase: number
  star?: boolean
}
const HEROES: Hero[] = [
  { id: 'sam', x: 215, scale: 3.5, phase: 0 },
  { id: 'silence', x: 745, scale: 3.5, phase: 1.7 },
  { id: 'bobbilee', x: 480, scale: 4.7, phase: 0.8, star: true },
]

function drawStage(ctx: CanvasRenderingContext2D, t: number) {
  // glow behind the main character
  const g = ctx.createRadialGradient(480, 230, 10, 480, 230, 300)
  g.addColorStop(0, 'rgba(255,79,216,0.30)')
  g.addColorStop(0.5, 'rgba(126,241,255,0.12)')
  g.addColorStop(1, 'rgba(126,241,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // the street slab, built from blocks
  block(ctx, 40, FEET + 6, 880, 30, 16, '#232a5c')
  ctx.fillStyle = '#ff4fd8'
  ctx.fillRect(40, FEET + 6, 880, 3)
  ctx.fillStyle = '#7ef1ff'
  for (let x = 70; x < 900; x += 70) ctx.fillRect(x, FEET + 24, 34, 4)
  // neon lamp posts at both ends
  for (const [lx, color] of [[70, '#ff4fd8'], [890, '#7ef1ff']] as [number, string][]) {
    ctx.fillStyle = '#10163a'
    ctx.fillRect(lx - 3, 150, 6, FEET - 144)
    ctx.fillStyle = color
    ctx.fillRect(lx - 14, 138, 28, 12)
    ctx.fillStyle = `${color}33`
    ctx.beginPath()
    ctx.arc(lx, 150, 46 + Math.sin(t * 2 + lx) * 3, 0, Math.PI * 2)
    ctx.fill()
  }
}

function nameTag(ctx: CanvasRenderingContext2D, x: number, y: number, name: string, main: boolean) {
  ctx.font = `800 ${main ? 30 : 22}px "Space Grotesk", sans-serif`
  const w = ctx.measureText(name).width + (main ? 44 : 32)
  const h = main ? 44 : 34
  ctx.fillStyle = main ? '#ff4fd8' : 'rgba(10,18,44,0.92)'
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2)
  ctx.fill()
  if (!main) {
    ctx.strokeStyle = '#7ef1ff'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(name, x, y + 1)
}

export default function LandingHeroes() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = W * dpr
    canvas.height = H * dpr
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const st = { raf: 0, last: 0 }
    const draw = (now: number) => {
      const t = now / 1000
      ctx.clearRect(0, 0, W, H)
      drawStage(ctx, t)
      for (const h of HEROES) {
        const def = characterDef(h.id)
        const step = reduce ? 0 : t * 2 + h.phase
        const pose: Pose | undefined = h.star && !reduce ? { kind: 'wave', t: t + h.phase } : undefined
        drawPlayer(ctx, h.x, FEET, def.look, 0, step, h.scale, false, false, pose)
        nameTag(ctx, h.x, FEET + 62, def.name, !!h.star)
      }
      if (!reduce) st.raf = requestAnimationFrame(draw)
    }
    st.raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(st.raf)
  }, [])

  return <canvas ref={ref} className="mx-auto block h-auto w-full max-w-4xl" style={{ aspectRatio: `${W} / ${H}` }} aria-label="Sam, Bobbilee and Tim" />
}
