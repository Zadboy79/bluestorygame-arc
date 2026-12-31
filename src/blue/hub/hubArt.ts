// Animated voxel scenery for the Hub. Every function draws with (x, y) at its base on the ground.
import { block, shade } from '../voxel'
import { NEON } from './buildings'

type Ctx = CanvasRenderingContext2D

function groundShadow(ctx: Ctx, x: number, y: number, rx: number) {
  ctx.fillStyle = 'rgba(8,4,30,0.35)'
  ctx.beginPath()
  ctx.ellipse(x, y + 2, rx, rx * 0.36, 0, 0, Math.PI * 2)
  ctx.fill()
}

export function drawPalm(ctx: Ctx, x: number, y: number, t: number) {
  groundShadow(ctx, x, y, 18)
  const sway = Math.sin(t * 1.2 + x * 0.05) * 2
  for (let i = 0; i < 5; i++) block(ctx, x - 3 + i * 1.2 + sway * i * 0.2, y - 12 - i * 11, 6, 12, 2, i % 2 ? '#8a6a52' : '#9b7960')
  const tx = x + 5 + sway
  const ty = y - 66
  ctx.strokeStyle = '#1fbf8a'
  ctx.lineCap = 'round'
  ctx.lineWidth = 6
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.sin(t * 1.4 + i) * 0.07
    ctx.beginPath()
    ctx.moveTo(tx, ty)
    ctx.quadraticCurveTo(tx + Math.cos(a) * 16, ty + Math.sin(a) * 6 - 9, tx + Math.cos(a) * 28, ty + Math.sin(a) * 9 + 8)
    ctx.stroke()
  }
  ctx.fillStyle = NEON.pink
  ctx.fillRect(tx - 2, ty + 1, 4, 4)
}

export function drawParkTree(ctx: Ctx, x: number, y: number, t: number) {
  groundShadow(ctx, x, y, 22)
  block(ctx, x - 4, y - 18, 8, 18, 3, '#6b4a3b')
  block(ctx, x - 20, y - 48, 40, 30, 8, '#1f7a5c')
  block(ctx, x - 14 + Math.sin(t + x) * 1.4, y - 66, 28, 20, 6, '#27946f')
  // fairy lights
  for (let i = 0; i < 7; i++) {
    const on = Math.sin(t * 3 + i * 1.7 + x) > -0.2
    ctx.fillStyle = on ? [NEON.pink, NEON.yellow, NEON.cyan][i % 3] : '#2a2450'
    ctx.fillRect(x - 17 + ((i * 11) % 34), y - 60 + ((i * 7) % 36), 3, 3)
  }
}

export function drawNeonLamp(ctx: Ctx, x: number, y: number, color: string) {
  groundShadow(ctx, x, y, 7)
  block(ctx, x - 2, y - 46, 4, 46, 2, '#2c2352')
  block(ctx, x - 7, y - 56, 14, 10, 3, color)
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillRect(x - 5, y - 54, 4, 2)
}

export function drawUmbrella(ctx: Ctx, x: number, y: number, color: string) {
  groundShadow(ctx, x, y, 22)
  block(ctx, x - 1.5, y - 40, 3, 40, 1, '#e8e0f0')
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y - 42, 26, 11, 0, Math.PI, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillRect(x - 3, y - 51, 6, 8)
  ctx.fillStyle = shade(color, -0.3)
  ctx.fillRect(x - 26, y - 43, 52, 2)
}

export function drawStall(ctx: Ctx, x: number, y: number, w: number, color: string, label: string, t: number) {
  groundShadow(ctx, x + w / 2, y, w * 0.55)
  block(ctx, x, y - 34, w, 34, 5, '#3a2a55')
  ctx.fillStyle = '#ffe9a8'
  ctx.fillRect(x + 6, y - 28, w - 12, 8)
  // striped awning
  const n = 6
  for (let i = 0; i < n; i++) block(ctx, x - 4 + (i * (w + 8)) / n, y - 62, (w + 8) / n, 14, 4, i % 2 ? '#ffffff' : color)
  ctx.fillStyle = '#0e0a24'
  ctx.fillRect(x + w / 2 - 28, y - 84, 56, 16)
  ctx.strokeStyle = color
  ctx.lineWidth = 1.6
  ctx.strokeRect(x + w / 2 - 28, y - 84, 56, 16)
  ctx.font = 'bold 10px "DM Sans", sans-serif'
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + w / 2, y - 76)
  // steam
  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.7 + i / 3) % 1
    ctx.fillRect(x + w * 0.3 + i * 12 + Math.sin(t * 2 + i) * 2, y - 34 - k * 18, 4, 4)
  }
}

export function drawSunWheel(ctx: Ctx, cx: number, baseY: number, r: number, t: number) {
  const cy = baseY - r - 26
  groundShadow(ctx, cx, baseY, r * 0.6)
  block(ctx, cx - r * 0.55, baseY - 28, 10, 28, 3, '#4b3f7a')
  block(ctx, cx + r * 0.55 - 10, baseY - 28, 10, 28, 3, '#4b3f7a')
  ctx.strokeStyle = '#4b3f7a'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(cx - r * 0.5, baseY - 24)
  ctx.lineTo(cx, cy)
  ctx.lineTo(cx + r * 0.5, baseY - 24)
  ctx.stroke()
  const hue = (t * 40) % 360
  ctx.strokeStyle = `hsl(${hue} 95% 62%)`
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = `hsl(${(hue + 120) % 360} 95% 62%)`
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 2
  const spin = t * 0.35
  for (let i = 0; i < 8; i++) {
    const a = spin + (i / 8) * Math.PI * 2
    const px = cx + Math.cos(a) * r
    const py = cy + Math.sin(a) * r
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(px, py)
    ctx.stroke()
    ctx.fillStyle = [NEON.pink, NEON.yellow, NEON.cyan, NEON.purple][i % 4]
    ctx.fillRect(px - 7, py - 2, 14, 12)
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    ctx.fillRect(px - 5, py, 10, 3)
  }
  ctx.fillStyle = NEON.yellow
  ctx.beginPath()
  ctx.arc(cx, cy, 8, 0, Math.PI * 2)
  ctx.fill()
}

export function drawSpeaker(ctx: Ctx, x: number, y: number, t: number) {
  groundShadow(ctx, x, y, 14)
  block(ctx, x - 11, y - 38, 22, 38, 4, '#1c1738')
  const pulse = 3 + Math.sin(t * 8) * 1.2
  ctx.fillStyle = NEON.pink
  ctx.beginPath()
  ctx.arc(x, y - 14, 6 + pulse * 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = NEON.cyan
  ctx.beginPath()
  ctx.arc(x, y - 29, 3.5 + pulse * 0.15, 0, Math.PI * 2)
  ctx.fill()
}

export function drawDjBooth(ctx: Ctx, x: number, y: number, t: number) {
  groundShadow(ctx, x, y, 44)
  block(ctx, x - 40, y - 26, 80, 26, 5, '#241d4a')
  ctx.fillStyle = '#0e0a24'
  ctx.fillRect(x - 32, y - 22, 26, 14)
  ctx.fillRect(x + 6, y - 22, 26, 14)
  for (const sx of [x - 19, x + 19]) {
    ctx.strokeStyle = NEON.cyan
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(sx, y - 15, 5, t * 6, t * 6 + 4.5)
    ctx.stroke()
  }
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = [NEON.pink, NEON.yellow, NEON.cyan, NEON.purple, NEON.blue][i]
    ctx.fillRect(x - 36 + i * 17, y - 30 - ((Math.sin(t * 7 + i) + 1) * 4), 10, 4)
  }
}

export function drawBench(ctx: Ctx, x: number, y: number) {
  groundShadow(ctx, x, y, 24)
  block(ctx, x - 20, y - 12, 40, 6, 2, '#8a5a44')
  block(ctx, x - 20, y - 24, 40, 6, 2, '#a06a50')
  ctx.fillStyle = '#2c2352'
  ctx.fillRect(x - 18, y - 6, 4, 6)
  ctx.fillRect(x + 14, y - 6, 4, 6)
}

export function drawCampfire(ctx: Ctx, x: number, y: number, t: number) {
  groundShadow(ctx, x, y, 16)
  block(ctx, x - 14, y - 6, 28, 6, 2, '#6b4a3b')
  const f = Math.sin(t * 14) * 2
  ctx.fillStyle = '#ff7a3c'
  ctx.beginPath()
  ctx.moveTo(x - 9, y - 6)
  ctx.lineTo(x, y - 26 - f)
  ctx.lineTo(x + 9, y - 6)
  ctx.fill()
  ctx.fillStyle = NEON.yellow
  ctx.beginPath()
  ctx.moveTo(x - 4, y - 6)
  ctx.lineTo(x, y - 17 - f)
  ctx.lineTo(x + 4, y - 6)
  ctx.fill()
}

export function drawBoat(ctx: Ctx, x: number, y: number, t: number, color: string) {
  const bob = Math.sin(t * 1.6 + x) * 2
  ctx.fillStyle = 'rgba(8,4,30,0.3)'
  ctx.beginPath()
  ctx.ellipse(x, y + 4, 30, 8, 0, 0, Math.PI * 2)
  ctx.fill()
  block(ctx, x - 26, y - 12 + bob, 52, 12, 5, color)
  block(ctx, x - 9, y - 26 + bob, 18, 14, 3, '#f4efff')
  ctx.fillStyle = NEON.yellow
  ctx.fillRect(x - 5, y - 22 + bob, 4, 4)
  ctx.fillRect(x + 1, y - 22 + bob, 4, 4)
}

/** The Arcade Shooting cabinet on the boardwalk: a light-up target game, no gun. */
export function drawArcadeCabinet(ctx: Ctx, x: number, y: number, t: number) {
  groundShadow(ctx, x, y, 20)
  block(ctx, x - 15, y - 56, 30, 56, 5, '#2a1d5e')
  ctx.fillStyle = '#0b0720'
  ctx.fillRect(x - 11, y - 50, 22, 20)
  // the screen: a target that pulses
  const pulse = (Math.sin(t * 5) + 1) / 2
  for (const [r, c] of [[8, NEON.pink], [5, '#ffffff'], [2.5, NEON.yellow]] as const) {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(x, y - 40, r + pulse * 1.2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = NEON.cyan
  ctx.fillRect(x - 13, y - 26, 26, 3)
  ctx.fillStyle = NEON.pink
  ctx.beginPath()
  ctx.arc(x - 6, y - 17, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = NEON.yellow
  ctx.beginPath()
  ctx.arc(x + 6, y - 17, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = NEON.pink
  ctx.fillRect(x - 15, y - 62, 30, 6)
}
