import { block, shade } from './voxel'
import {
  AVENUE_HW, CX, CY, ELL_A, ELL_B, GATE_HALF, ROAD_H, SIDEWALK, WALK_A, WORLD_H, WORLD_W,
  connectors, houseSlots, streets, type Rect,
} from './layout'
import type { HouseStyle } from './houseArt'

type Ctx = CanvasRenderingContext2D

export type FenceStyle = 'picket' | 'rail' | 'iron'
export type TreeStyle = 'oak' | 'palm' | 'spooky'
export type LampStyle = 'classic' | 'tiki' | 'lantern'
export type CarStyle = 'sedan' | 'truck' | 'hearse'
export type ExtraStyle = 'fountain' | 'obelisk'
export type Atmosphere = 'clear' | 'sunny' | 'dusk'

export interface Theme {
  name: string
  label: string
  grass: [string, string]
  alley: string
  path: string
  sidewalk: string
  joint: string
  curb: string
  road: string
  roadEdge: string
  centerLine: string
  laneLine: string
  roadText: string
  cobble: boolean
  hedge: string
  dots: string[]
  houseStyle: HouseStyle
  houses: { wall: string; roof: string; accent: string }[]
  fence: FenceStyle
  tree: TreeStyle
  lamp: LampStyle
  atmosphere: Atmosphere
  zombieHue: [number, number]
  accent: string
}

// ---------- background ----------
function drawStreet(ctx: Ctx, t: Theme, st: { y0: number; y1: number; cy: number }, main: boolean) {
  const W = WORLD_W
  for (const sy of [st.y0 - SIDEWALK, st.y1]) {
    ctx.fillStyle = t.sidewalk
    ctx.fillRect(0, sy, W, SIDEWALK)
    ctx.fillStyle = t.joint
    for (let x = 0; x < W; x += 40) ctx.fillRect(x, sy, 2, SIDEWALK)
    ctx.fillRect(0, sy + SIDEWALK / 2, W, 2)
  }
  ctx.fillStyle = t.road
  ctx.fillRect(0, st.y0, W, ROAD_H)
  if (t.cobble) {
    ctx.fillStyle = 'rgba(255,255,255,0.07)'
    for (let y = st.y0 + 6; y < st.y1 - 6; y += 14) {
      for (let x = (((y - st.y0) / 14) | 0) % 2 === 0 ? 0 : 9; x < W; x += 18) ctx.fillRect(x, y, 14, 10)
    }
  }
  ctx.fillStyle = t.roadEdge
  ctx.fillRect(0, st.y0, W, 6)
  ctx.fillRect(0, st.y1 - 6, W, 6)
  ctx.fillStyle = t.curb
  ctx.fillRect(0, st.y0 - 3, W, 3)
  ctx.fillRect(0, st.y1, W, 3)
  if (main) {
    ctx.fillStyle = t.centerLine
    ctx.fillRect(0, st.cy - 4, W, 3)
    ctx.fillRect(0, st.cy + 1, W, 3)
    ctx.fillStyle = t.laneLine
    for (const ly of [st.cy - 30, st.cy + 30]) for (let x = 10; x < W; x += 64) ctx.fillRect(x, ly, 36, 3)
  } else {
    ctx.fillStyle = t.centerLine
    for (let x = 6; x < W; x += 56) ctx.fillRect(x, st.cy - 1, 32, 3)
  }
  ctx.font = 'italic 700 24px "Space Grotesk", sans-serif'
  ctx.fillStyle = t.roadText
  for (const x of [CX - 760, CX + 420]) ctx.fillText(t.label, x, st.cy + (main ? -10 : 8))
}

function forestTree(ctx: Ctx, t: Theme, x: number, y: number, size: number, tone: number) {
  block(ctx, x - 4, y - 14, 8, 16, 3, '#6b4a2b')
  block(ctx, x - size / 2, y - 14 - size * 0.8, size, size * 0.8, 8, shade(t.hedge, tone))
  block(ctx, x - size * 0.34, y - 14 - size * 1.35, size * 0.68, size * 0.6, 6, shade(t.hedge, tone + 0.15))
}

export function buildBackground(t: Theme): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = WORLD_W
  c.height = WORLD_H
  const ctx = c.getContext('2d')
  if (!ctx) return c
  ctx.fillStyle = shade(t.hedge, -0.5)
  ctx.fillRect(0, 0, WORLD_W, WORLD_H)
  ctx.fillStyle = shade(t.hedge, -0.58)
  for (let y = 0; y < WORLD_H; y += 48) for (let x = ((y / 48) % 2) * 24; x < WORLD_W; x += 48) ctx.fillRect(x, y, 24, 24)

  ctx.save()
  ctx.beginPath()
  ctx.ellipse(CX, CY, ELL_A, ELL_B, 0, 0, Math.PI * 2)
  ctx.clip()
  for (let ty = 0; ty < WORLD_H / 32 + 1; ty++) {
    for (let tx = 0; tx < WORLD_W / 32; tx++) {
      ctx.fillStyle = (tx + ty) % 2 === 0 ? t.grass[0] : t.grass[1]
      ctx.fillRect(tx * 32, ty * 32, 32, 32)
    }
  }
  // side alleys and the central avenue
  for (const cn of connectors) {
    if (cn.k === 0) {
      ctx.fillStyle = t.road
      ctx.fillRect(cn.x - AVENUE_HW, 0, AVENUE_HW * 2, WORLD_H)
      ctx.fillStyle = t.roadEdge
      ctx.fillRect(cn.x - AVENUE_HW, 0, 6, WORLD_H)
      ctx.fillRect(cn.x + AVENUE_HW - 6, 0, 6, WORLD_H)
      ctx.fillStyle = t.laneLine
      for (let y = 6; y < WORLD_H; y += 56) ctx.fillRect(cn.x - 1, y, 3, 30)
    } else {
      ctx.fillStyle = t.alley
      ctx.fillRect(cn.x - cn.hw, 0, cn.hw * 2, WORLD_H)
      ctx.fillStyle = 'rgba(0,0,0,0.08)'
      ctx.fillRect(cn.x - cn.hw, 0, 3, WORLD_H)
      ctx.fillRect(cn.x + cn.hw - 3, 0, 3, WORLD_H)
      ctx.fillStyle = 'rgba(255,255,255,0.10)'
      for (let y = 10; y < WORLD_H; y += 40) ctx.fillRect(cn.x - 1, y, 3, 14)
    }
  }
  ctx.fillStyle = t.path
  for (const h of houseSlots) {
    if (h.north) ctx.fillRect(h.gateX - 14, h.y1, 28, h.fenceY - 4 - h.y1)
    else ctx.fillRect(h.gateX - 14, h.fenceY + 4, 28, h.y0 - h.fenceY - 4)
  }
  streets.forEach((st, i) => drawStreet(ctx, t, st, i === 1))
  // the avenue runs through every street, with crossings on both sides
  for (const st of streets) {
    ctx.fillStyle = t.road
    ctx.fillRect(CX - AVENUE_HW, st.y0 - SIDEWALK, AVENUE_HW * 2, ROAD_H + SIDEWALK * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    for (let yy = st.y0 + 8; yy < st.y1 - 8; yy += 14) {
      ctx.fillRect(CX - AVENUE_HW - 46, yy, 40, 7)
      ctx.fillRect(CX + AVENUE_HW + 6, yy, 40, 7)
    }
  }
  for (const h of houseSlots) {
    for (const bx of [h.x + 4, h.x + 134]) block(ctx, bx, h.north ? h.y1 + 2 : h.y0 - 16, 26, 14, 4, t.hedge)
  }
  for (let i = 0; i < 360; i++) {
    const h = houseSlots[i % houseSlots.length]
    const x = h.spanL + 6 + Math.random() * (h.spanR - h.spanL - 12)
    const y = h.north ? h.y1 + 4 + Math.random() * 30 : h.y0 - 34 + Math.random() * 30
    if (Math.abs(x - h.gateX) < GATE_HALF) continue
    ctx.fillStyle = t.dots[i % t.dots.length]
    ctx.fillRect(x, y, 4, 4)
  }
  const main = streets[1]
  for (const x of [CX - WALK_A + 40, CX + WALK_A - 40]) {
    for (const y of [main.y0 + 14, main.y1 - 14]) {
      ctx.fillStyle = '#ff7a3c'
      ctx.beginPath()
      ctx.moveTo(x - 7, y + 8)
      ctx.lineTo(x, y - 10)
      ctx.lineTo(x + 7, y + 8)
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.fillRect(x - 4, y - 1, 8, 3)
    }
  }
  ctx.restore()

  // the tree line that closes the neighborhood
  const rings: [number, number, number][] = [[1.0, 38, -0.05], [1.045, 46, -0.18], [1.1, 54, -0.3]]
  for (const [scale, size, tone] of rings) {
    const n = Math.round(150 * scale)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.02
      const jitter = 1 + (Math.random() - 0.5) * 0.02
      forestTree(ctx, t, CX + Math.cos(a) * (ELL_A + 4) * scale * jitter, CY + Math.sin(a) * (ELL_B + 4) * scale * jitter + 20, size + Math.random() * 10, tone)
    }
  }
  return c
}

// ---------- trees ----------
export function drawTree(ctx: Ctx, style: TreeStyle, x: number, y: number, time: number) {
  ctx.fillStyle = 'rgba(18,45,69,0.2)'
  ctx.beginPath()
  ctx.ellipse(x, y + 2, 20, 7, 0, 0, Math.PI * 2)
  ctx.fill()
  const sway = Math.sin(time * 1.3 + x) * 1.6
  if (style === 'oak') {
    block(ctx, x - 4, y - 18, 8, 18, 3, '#8a5a2b')
    block(ctx, x - 19, y - 46, 38, 28, 8, '#3fb865')
    block(ctx, x - 13 + sway, y - 64, 26, 20, 6, '#4ccf75')
  } else if (style === 'palm') {
    for (let i = 0; i < 5; i++) block(ctx, x - 3 + i * 1.4 + sway * i * 0.25, y - 12 - i * 11, 6, 12, 2, i % 2 ? '#b8864b' : '#c9964f')
    const tx = x + 5.6 + sway
    const ty = y - 66
    ctx.strokeStyle = '#2fbf6b'
    ctx.lineCap = 'round'
    ctx.lineWidth = 7
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.sin(time * 1.5 + i) * 0.08
      ctx.beginPath()
      ctx.moveTo(tx, ty)
      ctx.quadraticCurveTo(tx + Math.cos(a) * 18, ty + Math.sin(a) * 6 - 10, tx + Math.cos(a) * 30, ty + Math.sin(a) * 10 + 8)
      ctx.stroke()
    }
    ctx.fillStyle = '#7a4a1f'
    ctx.fillRect(tx - 5, ty + 2, 5, 5)
    ctx.fillRect(tx + 1, ty + 3, 5, 5)
  } else {
    block(ctx, x - 5, y - 20, 9, 20, 3, '#4a3a63')
    block(ctx, x - 14, y - 36, 6, 18, 2, '#4a3a63')
    block(ctx, x + 6, y - 40, 6, 20, 2, '#4a3a63')
    block(ctx, x - 22, y - 56, 24, 22, 6, '#5b3a8c')
    block(ctx, x - 2 + sway, y - 64, 26, 24, 6, '#7a52b8')
    block(ctx, x - 12, y - 78 + sway * 0.4, 20, 16, 5, '#8f68d0')
    ctx.fillStyle = `rgba(255,226,122,${0.55 + Math.sin(time * 3 + x) * 0.35})`
    ctx.fillRect(x - 12, y - 34, 3, 3)
    ctx.fillRect(x + 12, y - 36, 3, 3)
  }
}

// ---------- lamps ----------
function glow(ctx: Ctx, x: number, y: number, r: number, rgba: string) {
  const g = ctx.createRadialGradient(x, y, 2, x, y, r)
  g.addColorStop(0, rgba)
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

export function drawLamp(ctx: Ctx, style: LampStyle, x: number, y: number, time: number) {
  ctx.fillStyle = 'rgba(18,45,69,0.2)'
  ctx.beginPath()
  ctx.ellipse(x, y + 1, 9, 3, 0, 0, Math.PI * 2)
  ctx.fill()
  if (style === 'classic') {
    block(ctx, x - 2, y - 50, 4, 50, 2, '#2b3a55')
    block(ctx, x - 8, y - 60, 16, 11, 3, '#ffd23f')
    glow(ctx, x, y - 54, 38, 'rgba(255,230,140,0.38)')
  } else if (style === 'tiki') {
    block(ctx, x - 3, y - 46, 6, 46, 2, '#c9a34a')
    block(ctx, x - 8, y - 54, 16, 8, 3, '#7a4a1f')
    const f = 7 + Math.sin(time * 9 + x) * 2
    ctx.fillStyle = '#ff7a3c'
    ctx.beginPath()
    ctx.ellipse(x, y - 60, 6, f, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffd23f'
    ctx.beginPath()
    ctx.ellipse(x, y - 58, 3, f * 0.6, 0, 0, Math.PI * 2)
    ctx.fill()
    glow(ctx, x, y - 58, 44, 'rgba(255,160,60,0.4)')
  } else {
    block(ctx, x - 2, y - 54, 4, 54, 2, '#1c1530')
    block(ctx, x - 9, y - 66, 18, 12, 4, '#b57cff')
    ctx.fillStyle = '#f3e8ff'
    ctx.fillRect(x - 3, y - 62, 6, 5)
    glow(ctx, x, y - 60, 62, `rgba(181,124,255,${0.5 + Math.sin(time * 2 + x) * 0.08})`)
  }
}

// ---------- fences ----------
export function drawFence(ctx: Ctx, style: FenceStyle, r: Rect) {
  const yb = r.y + 6
  if (style === 'picket') {
    ctx.fillStyle = '#e5e7f0'
    ctx.fillRect(r.x, yb - 8, r.w, 3)
    ctx.fillRect(r.x, yb - 3, r.w, 3)
    for (let x = r.x + 2; x < r.x + r.w - 4; x += 10) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x, yb - 15, 6, 17)
      ctx.fillStyle = '#c9ccdc'
      ctx.fillRect(x + 6, yb - 13, 1, 15)
    }
  } else if (style === 'rail') {
    ctx.fillStyle = '#e9a05a'
    ctx.fillRect(r.x, yb - 12, r.w, 3)
    ctx.fillRect(r.x, yb - 5, r.w, 3)
    const cols = ['#ff6b6b', '#ffd23f', '#12b5a5', '#ff9a3c']
    for (let x = r.x + 2, i = 0; x < r.x + r.w - 4; x += 20, i++) {
      ctx.fillStyle = cols[i % cols.length]
      ctx.fillRect(x, yb - 17, 6, 20)
      ctx.fillStyle = 'rgba(0,0,0,0.15)'
      ctx.fillRect(x + 6, yb - 15, 1, 18)
    }
  } else {
    ctx.fillStyle = '#1c1530'
    ctx.fillRect(r.x, yb - 10, r.w, 2)
    ctx.fillRect(r.x, yb - 3, r.w, 2)
    for (let x = r.x + 2; x < r.x + r.w - 4; x += 9) {
      ctx.fillStyle = '#2c2147'
      ctx.fillRect(x, yb - 15, 3, 17)
      ctx.fillStyle = '#b57cff'
      ctx.beginPath()
      ctx.moveTo(x - 1, yb - 15)
      ctx.lineTo(x + 1.5, yb - 21)
      ctx.lineTo(x + 4, yb - 15)
      ctx.fill()
    }
  }
}

// ---------- vehicles and extras ----------
export function drawCar(ctx: Ctx, style: CarStyle, r: Rect, color: string) {
  ctx.fillStyle = 'rgba(18,45,69,0.22)'
  ctx.fillRect(r.x + 4, r.y + r.h - 4, r.w, 6)
  if (style === 'sedan') {
    block(ctx, r.x, r.y + 12, r.w, 22, 6, color)
    block(ctx, r.x + 16, r.y + 2, 48, 12, 5, shade(color, 0.15))
    ctx.fillStyle = '#bfe9ff'
    ctx.fillRect(r.x + 20, r.y + 4, 18, 8)
    ctx.fillRect(r.x + 42, r.y + 4, 18, 8)
  } else if (style === 'truck') {
    block(ctx, r.x, r.y + 2, r.w - 24, 32, 6, '#ffffff')
    block(ctx, r.x + r.w - 26, r.y + 14, 26, 20, 5, color)
    ctx.fillStyle = color
    ctx.fillRect(r.x, r.y + 18, r.w - 24, 6)
    ctx.fillStyle = '#bfe9ff'
    ctx.fillRect(r.x + r.w - 20, r.y + 17, 14, 8)
    ctx.fillStyle = '#ffd9a0'
    ctx.beginPath()
    ctx.moveTo(r.x + 22, r.y - 4)
    ctx.lineTo(r.x + 32, r.y + 14)
    ctx.lineTo(r.x + 12, r.y + 14)
    ctx.fill()
    ctx.fillStyle = '#ff8fa3'
    ctx.beginPath()
    ctx.arc(r.x + 22, r.y - 4, 7, 0, Math.PI * 2)
    ctx.fill()
  } else {
    block(ctx, r.x, r.y + 8, r.w, 26, 6, color)
    ctx.fillStyle = '#b57cff'
    ctx.fillRect(r.x, r.y + 20, r.w, 3)
    ctx.fillStyle = '#d9c2ff'
    ctx.fillRect(r.x + 8, r.y + 12, r.w - 40, 6)
    ctx.fillStyle = '#bfe9ff'
    ctx.fillRect(r.x + r.w - 24, r.y + 12, 16, 8)
  }
  ctx.fillStyle = '#122d45'
  ctx.fillRect(r.x + 8, r.y + 30, 16, 9)
  ctx.fillRect(r.x + r.w - 24, r.y + 30, 16, 9)
}

export function drawExtra(ctx: Ctx, style: ExtraStyle, x: number, y: number, time: number) {
  ctx.fillStyle = 'rgba(18,45,69,0.22)'
  ctx.beginPath()
  ctx.ellipse(x, y + 6, 38, 14, 0, 0, Math.PI * 2)
  ctx.fill()
  if (style === 'fountain') {
    ctx.fillStyle = '#d9d2c1'
    ctx.beginPath()
    ctx.ellipse(x, y, 34, 18, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#6fd3ff'
    ctx.beginPath()
    ctx.ellipse(x, y - 2, 28, 14, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.ellipse(x, y - 2, 12 + ((time * 14) % 14), 6 + ((time * 7) % 7), 0, 0, Math.PI * 2)
    ctx.stroke()
    block(ctx, x - 5, y - 30, 10, 28, 3, '#e8e2d2')
    ctx.fillStyle = '#bfeaff'
    ctx.beginPath()
    ctx.ellipse(x, y - 34 + Math.sin(time * 6) * 2, 5, 9, 0, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.fillStyle = '#4a3f63'
    ctx.beginPath()
    ctx.ellipse(x, y, 26, 14, 0, 0, Math.PI * 2)
    ctx.fill()
    block(ctx, x - 10, y - 56, 20, 52, 4, '#6b5c8f')
    ctx.fillStyle = '#b57cff'
    ctx.fillRect(x - 3, y - 48, 6, 10)
    glow(ctx, x, y - 44, 52, `rgba(181,124,255,${0.4 + Math.sin(time * 2) * 0.1})`)
  }
}
