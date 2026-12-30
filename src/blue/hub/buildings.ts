// Pre-rendered voxel buildings for the Hub (drawn once, then blitted every frame).
import { block, shade } from '../voxel'

export const NEON = { pink: '#ff4fd8', purple: '#a855f7', blue: '#38bdf8', yellow: '#ffe27a', cyan: '#7ef1ff' } as const
const LIT = [NEON.pink, NEON.yellow, NEON.blue, NEON.cyan, '#ffffff']

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface BuildingSpec {
  w: number
  h: number
  d: number
  wall: string
  trim: string
  seed: number
  kind: 'tower' | 'shop' | 'disco' | 'flat' | 'cinema'
  sign?: string
  /** Door center, measured from the building's left edge. */
  door?: number
}

export interface BuildingSprite {
  canvas: HTMLCanvasElement
  /** Draw at (left - offX, baseY - offY). */
  offX: number
  offY: number
}

export function renderBuilding(s: BuildingSpec): BuildingSprite {
  const c = document.createElement('canvas')
  c.width = s.w + s.d + 8
  c.height = s.h + s.d + 8
  const ctx = c.getContext('2d')
  const offY = s.d + 4 + s.h
  if (!ctx) return { canvas: c, offX: 4, offY }
  const rand = rng(s.seed)
  const top = s.d + 4
  const base = top + s.h
  block(ctx, 4, top, s.w, s.h, s.d, s.wall)
  ctx.fillStyle = s.trim
  ctx.fillRect(4, top, s.w, 3)
  ctx.fillRect(4, top + 3, 2, s.h - 3)
  ctx.fillStyle = shade(s.wall, -0.4)
  ctx.fillRect(4, base - 26, s.w, 26)

  if (s.kind === 'cinema') {
    drawCinemaFront(ctx, s, top, base)
    return { canvas: c, offX: 4, offY }
  }
  if (s.kind === 'shop') {
    for (const px of [s.w * 0.12, s.w * 0.62]) {
      ctx.fillStyle = '#f3c8ff'
      ctx.fillRect(4 + px, base - 62, s.w * 0.26, 46)
      ctx.strokeStyle = s.trim
      ctx.lineWidth = 2
      ctx.strokeRect(4 + px, base - 62, s.w * 0.26, 46)
      // mannequins in the glass
      const mx = 4 + px + s.w * 0.13
      ctx.fillStyle = NEON.pink
      ctx.fillRect(mx - 6, base - 46, 12, 18)
      ctx.fillStyle = '#ffe0c8'
      ctx.fillRect(mx - 4, base - 56, 8, 8)
      ctx.fillStyle = NEON.cyan
      ctx.fillRect(mx - 5, base - 28, 10, 10)
    }
  } else if (s.kind === 'disco') {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `hsl(${i * 60} 90% 60%)`
      ctx.fillRect(4 + 14 + i * ((s.w - 28) / 6), base - 66, (s.w - 28) / 6 - 3, 30)
    }
  } else {
    for (let y = top + 10; y < base - 36; y += 16) {
      for (let x = 12; x + 9 < s.w; x += 14) {
        ctx.fillStyle = rand() < 0.68 ? LIT[Math.floor(rand() * LIT.length)] : '#1b1740'
        ctx.fillRect(4 + x, y, 8, 9)
      }
    }
  }

  if (s.door !== undefined) {
    ctx.fillStyle = '#ffe9a8'
    ctx.fillRect(4 + s.door - 10, base - 26, 20, 26)
    ctx.strokeStyle = s.trim
    ctx.lineWidth = 2
    ctx.strokeRect(4 + s.door - 10, base - 26, 20, 26)
  }
  if (s.sign) {
    ctx.font = 'bold 14px "Space Grotesk", sans-serif'
    const tw = ctx.measureText(s.sign).width
    const sx = 4 + s.w / 2
    ctx.fillStyle = '#0e0a24'
    ctx.fillRect(sx - tw / 2 - 8, base - 90, tw + 16, 22)
    ctx.strokeStyle = s.trim
    ctx.lineWidth = 2
    ctx.strokeRect(sx - tw / 2 - 8, base - 90, tw + 16, 22)
    ctx.fillStyle = s.trim
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(s.sign, sx, base - 79)
  }
  return { canvas: c, offX: 4, offY }
}

/** ARC CINEMA: a marquee with chasing bulbs, film posters and red velvet doors. */
function drawCinemaFront(ctx: CanvasRenderingContext2D, s: BuildingSpec, top: number, base: number) {
  const x0 = 4
  const mw = s.w - 48
  const mx = x0 + 24
  const my = top + 12
  // marquee
  ctx.fillStyle = '#0e0a24'
  ctx.fillRect(mx, my, mw, 40)
  ctx.strokeStyle = NEON.pink
  ctx.lineWidth = 3
  ctx.strokeRect(mx, my, mw, 40)
  for (let x = mx + 4; x < mx + mw - 4; x += 14) {
    const on = Math.floor(x / 14) % 2 === 0
    ctx.fillStyle = on ? NEON.yellow : NEON.pink
    ctx.fillRect(x, my - 6, 5, 5)
    ctx.fillRect(x, my + 41, 5, 5)
  }
  ctx.font = 'bold 27px "Space Grotesk", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = NEON.pink
  ctx.fillText(s.sign ?? 'ARC CINEMA', x0 + s.w / 2 + 2, my + 22)
  ctx.fillStyle = NEON.cyan
  ctx.fillText(s.sign ?? 'ARC CINEMA', x0 + s.w / 2, my + 20)
  ctx.font = 'bold 10px "DM Sans", sans-serif'
  ctx.fillStyle = NEON.yellow
  ctx.fillText('NOW SHOWING: ARC MAINNET DRONE SHOW', x0 + s.w / 2, my + 60)
  // film posters
  const posters: [number, string[]][] = [[x0 + 28, [NEON.pink, NEON.purple, NEON.blue]], [x0 + s.w - 28 - 54, [NEON.yellow, NEON.pink, NEON.cyan]]]
  for (const [px, cols] of posters) {
    ctx.fillStyle = '#0e0a24'
    ctx.fillRect(px - 3, base - 62, 60, 52)
    cols.forEach((col, i) => {
      ctx.fillStyle = col
      ctx.fillRect(px + i * 18, base - 59, 16, 46)
    })
    ctx.fillStyle = 'rgba(14,10,36,0.55)'
    ctx.fillRect(px, base - 36, 54, 10)
    ctx.strokeStyle = NEON.yellow
    ctx.lineWidth = 1.5
    ctx.strokeRect(px - 3, base - 62, 60, 52)
  }
  // film strips along both edges
  ctx.fillStyle = '#0e0a24'
  ctx.fillRect(x0, top + 4, 14, s.h - 4)
  ctx.fillRect(x0 + s.w - 14, top + 4, 14, s.h - 4)
  ctx.fillStyle = '#d8d0ff'
  for (let y = top + 10; y < base - 6; y += 12) {
    ctx.fillRect(x0 + 4, y, 6, 6)
    ctx.fillRect(x0 + s.w - 10, y, 6, 6)
  }
  // red velvet double doors with a lit glass strip
  const dx = x0 + s.w / 2 - 38
  ctx.fillStyle = '#ffd36b'
  ctx.fillRect(dx - 4, base - 54, 84, 54)
  for (const off of [0, 38]) {
    ctx.fillStyle = '#9b1237'
    ctx.fillRect(dx + off, base - 50, 38, 50)
    ctx.fillStyle = '#ffe9a8'
    ctx.fillRect(dx + off + 14, base - 42, 10, 30)
    ctx.fillStyle = '#ffd36b'
    ctx.fillRect(dx + off + (off ? 4 : 30), base - 26, 4, 8)
  }
  ctx.fillStyle = NEON.pink
  ctx.fillRect(dx - 4, base - 58, 84, 3)
}
