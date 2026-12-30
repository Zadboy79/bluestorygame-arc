import { block, shade } from './voxel'
import { HOUSE_DEPTH, HOUSE_W } from './layout'

export type HouseStyle = 'cottage' | 'beach' | 'gothic'

type Ctx = CanvasRenderingContext2D

function poly(ctx: Ctx, pts: [number, number][], color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.fill()
}

function cottage(ctx: Ctx, wall: string, roof: string) {
  block(ctx, -6, 8, HOUSE_W + 12, 52, 8, roof)
  ctx.fillStyle = 'rgba(0,0,0,0.12)'
  for (let y = 18; y < 60; y += 9) ctx.fillRect(-6, y, HOUSE_W + 12, 2)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(-6, 8, HOUSE_W + 12, 4)
  block(ctx, 116, -4, 18, 26, 5, '#b4533d')
  block(ctx, 0, 58, HOUSE_W, 36, 6, wall)
  block(ctx, 64, 62, 32, 5, 3, roof)
  ctx.fillStyle = '#8a4b2a'
  ctx.fillRect(71, 68, 18, 26)
  ctx.fillStyle = '#ffd23f'
  ctx.fillRect(84, 82, 3, 3)
  for (const wx of [16, 118]) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(wx - 2, 66, 30, 20)
    ctx.fillStyle = '#bfe9ff'
    ctx.fillRect(wx, 68, 26, 16)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(wx + 12, 68, 2, 16)
  }
}

// Flat roof with a deck and umbrella, a striped awning, round windows: a seaside bungalow.
function beach(ctx: Ctx, wall: string, roof: string, accent: string) {
  block(ctx, -4, 14, HOUSE_W + 8, 44, 7, roof)
  ctx.fillStyle = 'rgba(255,255,255,0.4)'
  ctx.fillRect(-4, 14, HOUSE_W + 8, 4)
  ctx.fillStyle = '#ffffff'
  for (let x = 4; x < HOUSE_W; x += 12) ctx.fillRect(x, 20, 2, 12)
  ctx.fillRect(2, 20, HOUSE_W - 4, 2)
  ctx.fillStyle = '#8a5a2b'
  ctx.fillRect(118, 24, 3, 28)
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.arc(119, 26, 20, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(119, 26, 20, Math.PI * 1.35, Math.PI * 1.65)
  ctx.lineTo(119, 26)
  ctx.fill()
  block(ctx, 0, 58, HOUSE_W, 36, 6, wall)
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? accent : '#ffffff'
    ctx.fillRect(i * 20, 58, 20, 12)
    ctx.beginPath()
    ctx.arc(i * 20 + 10, 70, 10, 0, Math.PI)
    ctx.fill()
  }
  ctx.fillStyle = '#12b5a5'
  ctx.fillRect(70, 70, 20, 24)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(84, 82, 3, 3)
  for (const wx of [14, 122]) {
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(wx + 12, 80, 13, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#9fe7ff'
    ctx.beginPath()
    ctx.arc(wx + 12, 80, 10, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.ellipse(152, 82, 4, 13, 0.2, 0, Math.PI * 2)
  ctx.fill()
}

// Pointed gable, a turret and glowing windows: a spooky town house.
function gothic(ctx: Ctx, wall: string, roof: string, accent: string) {
  poly(ctx, [[-8, 60], [80, -10], [168, 60]], roof)
  poly(ctx, [[80, -10], [168, 60], [80, 60]], shade(roof, -0.25))
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'
  ctx.lineWidth = 2
  for (let y = 10; y < 58; y += 9) {
    const half = ((y + 10) / 70) * 88
    ctx.beginPath()
    ctx.moveTo(80 - half, y)
    ctx.lineTo(80 + half, y)
    ctx.stroke()
  }
  block(ctx, -6, 22, 28, 46, 4, shade(wall, -0.12))
  poly(ctx, [[-10, 24], [8, -14], [26, 24]], shade(roof, 0.1))
  ctx.fillStyle = accent
  ctx.fillRect(4, 36, 8, 14)
  ctx.fillStyle = '#ffe27a'
  ctx.beginPath()
  ctx.arc(80, 34, 9, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#1a1030'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(80, 25)
  ctx.lineTo(80, 43)
  ctx.moveTo(71, 34)
  ctx.lineTo(89, 34)
  ctx.stroke()
  block(ctx, 0, 58, HOUSE_W, 36, 6, wall)
  ctx.fillStyle = '#1a1030'
  ctx.fillRect(70, 70, 20, 24)
  ctx.beginPath()
  ctx.arc(80, 70, 10, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = accent
  ctx.fillRect(84, 84, 3, 3)
  for (const wx of [30, 122]) {
    ctx.fillStyle = '#ffe27a'
    ctx.fillRect(wx, 66, 12, 20)
    ctx.beginPath()
    ctx.arc(wx + 6, 66, 6, Math.PI, 0)
    ctx.fill()
    ctx.fillStyle = '#1a1030'
    ctx.fillRect(wx + 5, 62, 2, 24)
    ctx.fillRect(wx, 75, 12, 2)
  }
  ctx.fillStyle = '#120a22'
  for (const [bx, by] of [[40, 14], [124, 26]]) {
    poly(ctx, [[bx - 7, by], [bx - 2, by - 3], [bx, by + 1], [bx + 2, by - 3], [bx + 7, by], [bx, by + 3]], '#120a22')
  }
}

/** Pre-rendered house sprite. South-row houses are flipped so their doors face the street. */
export function renderHouse(style: HouseStyle, north: boolean, wall: string, roof: string, accent: string): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = HOUSE_W + 24
  c.height = HOUSE_DEPTH + 34
  const ctx = c.getContext('2d')
  if (!ctx) return c
  ctx.translate(12, 24)
  if (!north) {
    ctx.translate(0, HOUSE_DEPTH)
    ctx.scale(1, -1)
  }
  ctx.fillStyle = 'rgba(18,45,69,0.18)'
  ctx.fillRect(4, HOUSE_DEPTH - 2, HOUSE_W, 8)
  if (style === 'cottage') cottage(ctx, wall, roof)
  else if (style === 'beach') beach(ctx, wall, roof, accent)
  else gothic(ctx, wall, roof, accent)
  return c
}

/** Offset of a house sprite from the house rect origin. */
export const HOUSE_SPRITE_OFFSET = { x: 12, y: 24 }
