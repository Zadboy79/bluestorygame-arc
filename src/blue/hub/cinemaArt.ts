// Drawing for ARC CINEMA: the neon sign and poster outside, the screen, seats and popcorn stand inside.
import { block, shade } from '../voxel'
import { SCREEN } from './cinemaMap'

type Ctx = CanvasRenderingContext2D

const PINK = '#ff4fd8'
const PURPLE = '#a855f7'
const BLUE = '#38bdf8'
const YELLOW = '#ffe27a'

function glowText(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, glow: number, t = 0) {
  ctx.save()
  ctx.font = `800 ${size}px "Space Grotesk", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const flicker = 0.88 + Math.sin(t * 9) * 0.06 + (Math.sin(t * 41) > 0.96 ? -0.25 : 0)
  ctx.globalAlpha = Math.max(0.5, flicker)
  ctx.shadowColor = color
  ctx.shadowBlur = glow
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
  ctx.shadowBlur = 0
  ctx.fillStyle = '#ffffff'
  ctx.globalAlpha = Math.max(0.5, flicker) * 0.75
  ctx.fillText(text, x, y)
  ctx.restore()
}

/** The big neon marquee over the entrance. `cx` is the middle of the sign, `y` the bottom of its frame. */
export function drawMarquee(ctx: Ctx, cx: number, y: number, t: number) {
  const w = 252
  const h = 52
  const x = cx - w / 2
  block(ctx, x, y - h, w, h, 8, '#140a33')
  // chasing bulbs around the frame
  for (let i = 0; i < 22; i++) {
    const on = (Math.floor(t * 6) + i) % 3 === 0
    ctx.fillStyle = on ? YELLOW : '#6b5a1f'
    ctx.fillRect(x + 4 + i * 11, y - h + 3, 5, 5)
    ctx.fillRect(x + 4 + i * 11, y - 8, 5, 5)
  }
  ctx.strokeStyle = PINK
  ctx.lineWidth = 2
  ctx.strokeRect(x + 2, y - h + 2, w - 4, h - 4)
  glowText(ctx, 'ARC CINEMA', cx, y - h / 2, 30, PINK, 16, t)
}

/** The poster board on the front wall: ARC MAINNET IS LIVE in bright neon letters. */
export function drawPoster(ctx: Ctx, x: number, y: number, t: number) {
  const w = 118
  const h = 70
  ctx.fillStyle = 'rgba(8,4,30,0.5)'
  ctx.fillRect(x + 4, y + 4, w, h)
  ctx.fillStyle = '#0b0724'
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = BLUE
  ctx.lineWidth = 3
  ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3)
  ctx.strokeStyle = PINK
  ctx.lineWidth = 1.2
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12)
  glowText(ctx, 'ARC MAINNET', x + w / 2, y + 26, 15, '#7ef1ff', 10, t + 1)
  glowText(ctx, 'IS LIVE', x + w / 2, y + 48, 21, YELLOW, 12, t + 2)
}

// ---------- inside ----------

function lerp(a: number, b: number, k: number) {
  return a + (b - a) * k
}
const smooth = (k: number) => k * k * (3 - 2 * k)

const DRONES = 64
const SKY: number[] = Array.from({ length: 22 }, (_, i) => 6 + ((i * 37) % 17) + (i % 5) * 3)

/** Formations the drone lights morph between: a ring, an arrow-like "A", and a wave across the skyline. */
function formation(kind: number, i: number, cx: number, cy: number): [number, number] {
  const k = i / DRONES
  if (kind === 0) {
    const a = k * Math.PI * 2
    return [cx + Math.cos(a) * 26, cy + Math.sin(a) * 15]
  }
  if (kind === 1) {
    // an A: two legs and a bar
    if (k < 0.4) return [cx - 22 + (k / 0.4) * 22, cy + 17 - (k / 0.4) * 34]
    if (k < 0.8) return [cx + ((k - 0.4) / 0.4) * 22, cy - 17 + ((k - 0.4) / 0.4) * 34]
    return [cx - 11 + ((k - 0.8) / 0.2) * 22, cy + 5]
  }
  return [SCREEN.x + 20 + k * (SCREEN.w - 40), cy + Math.sin(k * 12) * 12]
}

/** The big movie screen at the front of the room: a looping drone-show teaser, not the video itself. */
export function drawScreen(ctx: Ctx, t: number) {
  const s = SCREEN
  ctx.fillStyle = '#05030f'
  ctx.fillRect(s.x - 12, s.y - 8, s.w + 24, s.h + 14)
  ctx.strokeStyle = PINK
  ctx.lineWidth = 3
  ctx.strokeRect(s.x - 11, s.y - 7, s.w + 22, s.h + 12)
  ctx.strokeStyle = BLUE
  ctx.lineWidth = 1.5
  ctx.strokeRect(s.x - 6, s.y - 3, s.w + 12, s.h + 4)
  ctx.save()
  ctx.beginPath()
  ctx.rect(s.x, s.y, s.w, s.h)
  ctx.clip()
  const g = ctx.createLinearGradient(0, s.y, 0, s.y + s.h)
  g.addColorStop(0, '#040a2e')
  g.addColorStop(1, '#233a85')
  ctx.fillStyle = g
  ctx.fillRect(s.x, s.y, s.w, s.h)
  // city skyline and a bridge along the bottom
  ctx.fillStyle = '#0a0f33'
  SKY.forEach((hh, i) => ctx.fillRect(s.x + i * 30, s.y + s.h - hh, 24, hh))
  ctx.fillStyle = '#ffd37a'
  SKY.forEach((hh, i) => {
    if (i % 2 === 0) ctx.fillRect(s.x + i * 30 + 6, s.y + s.h - hh + 3, 3, 3)
  })
  ctx.strokeStyle = '#ff7a4a'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(s.x + 430, s.y + s.h - 4)
  ctx.quadraticCurveTo(s.x + 520, s.y + s.h - 30, s.x + 610, s.y + s.h - 4)
  ctx.stroke()
  // drone lights morphing between shapes
  const cx = s.x + s.w / 2
  const cy = s.y + 30
  const phase = (t * 0.22) % 3
  const from = Math.floor(phase)
  const k = smooth(Math.min(1, Math.max(0, (phase - from) * 1.6 - 0.2)))
  for (let i = 0; i < DRONES; i++) {
    const [ax, ay] = formation(from, i, cx, cy)
    const [bx, by] = formation((from + 1) % 3, i, cx, cy)
    const x = lerp(ax, bx, k)
    const y = lerp(ay, by, k)
    ctx.globalAlpha = 0.6 + Math.sin(t * 6 + i) * 0.4
    ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#7ec0ff'
    ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
  }
  ctx.globalAlpha = 1
  ctx.restore()
  ctx.font = '700 11px "Space Grotesk", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText('ARC MAINNET IS LIVE', cx, s.y + 8)
  ctx.font = '600 10px "DM Sans", sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.78)'
  ctx.fillText('Video: Arc Mainnet Launch - via X @arc', cx, s.y + s.h + 14)
}

const SEAT_COLORS = ['#b4235a', '#7a2bd9', '#2f6df0', '#d98f1f', '#1fa3a3']

export function drawSeatBack(ctx: Ctx, x: number, y: number, row: number) {
  const c = SEAT_COLORS[row % SEAT_COLORS.length]
  block(ctx, x - 14, y - 42, 28, 38, 5, c)
  ctx.fillStyle = shade(c, 0.45)
  ctx.fillRect(x - 14, y - 43, 28, 2)
}

/** The cushion and armrests are drawn after whoever sits there, so they cover the legs. */
export function drawSeatFront(ctx: Ctx, x: number, y: number, row: number) {
  const c = SEAT_COLORS[row % SEAT_COLORS.length]
  block(ctx, x - 14, y - 7, 28, 13, 4, shade(c, -0.12))
  block(ctx, x - 18, y - 16, 5, 20, 3, shade(c, -0.3))
  block(ctx, x + 13, y - 16, 5, 20, 3, shade(c, -0.3))
  ctx.fillStyle = PURPLE
  ctx.fillRect(x - 14, y + 4, 28, 2)
}

export function drawPopcornStand(ctx: Ctx, t: number) {
  // glass machine behind the counter
  ctx.fillStyle = '#1b1240'
  ctx.fillRect(148, 46, 56, 50)
  ctx.fillStyle = '#ffe9a8'
  ctx.fillRect(152, 50, 48, 38)
  for (let i = 0; i < 14; i++) {
    const px = 156 + ((i * 17) % 40)
    const py = 54 + ((i * 11 + Math.floor(t * 8 + i)) % 30)
    ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#fff2c0'
    ctx.fillRect(px, py, 4, 4)
  }
  ctx.fillStyle = '#c4264a'
  ctx.fillRect(148, 44, 56, 6)
  block(ctx, 116, 84, 120, 40, 6, '#7a1f3d')
  for (let i = 0; i < 6; i++) block(ctx, 112 + i * 21, 76, 21, 10, 4, i % 2 ? '#ffffff' : '#ff4f6e')
  glowText(ctx, 'POPCORN', 176, 34, 14, YELLOW, 10, t + 3)
  // a bucket on the counter
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(210, 100, 14, 16)
  ctx.fillStyle = '#ff4f6e'
  ctx.fillRect(212, 100, 3, 16)
  ctx.fillRect(218, 100, 3, 16)
}
