import type { Look } from './voxel'
import {
  CX, CY, HOUSE_DEPTH, HOUSE_W, WALK_A, WALK_B, fenceRects, houseSlots, inEllipse, spans, streets,
  type Circle, type HouseSlot, type Rect,
} from './layout'
import { HOUSE_SPRITE_OFFSET, renderHouse } from './houseArt'
import {
  buildBackground, drawCar, drawExtra, drawFence, drawLamp, drawTree,
  type CarStyle, type ExtraStyle, type Theme,
} from './propArt'
import { Nav } from './nav'

export interface House extends HouseSlot {
  hit: number
  sprite: HTMLCanvasElement
}
export interface Prop { x: number; y: number; draw: (ctx: CanvasRenderingContext2D, t: number) => void }
export interface NpcSpec { x: number; y: number; look: Look; patrol?: [number, number]; speed: number }

interface ZoneDef {
  theme: Theme
  tagline: string
  seed: number
  cars: { color: string; style: CarStyle }[]
  extra?: { style: ExtraStyle; r: number }
  npcs: Look[]
}

const palette = (rows: [string, string, string][]) => rows.map(([wall, roof, accent]) => ({ wall, roof, accent }))

const BLUE: Theme = {
  name: 'Blue Street', label: 'BLUE STREET',
  grass: ['#9be3a0', '#92dc98'], alley: '#d8d0bf', path: '#ece4d2',
  sidewalk: '#e9e7f1', joint: '#d3d0e0', curb: '#c7c3d6',
  road: '#4b5878', roadEdge: '#3d4965', centerLine: '#ffd23f', laneLine: 'rgba(255,255,255,0.8)', roadText: 'rgba(255,255,255,0.45)',
  cobble: false, hedge: '#3fb865', dots: ['#ffffff', '#ffd23f', '#ff8fa3', '#c9b6ff'],
  houseStyle: 'cottage',
  houses: palette([
    ['#cfe6ff', '#2f6fe0', '#fff'], ['#ffe7a3', '#e0584f', '#fff'], ['#ffd0dc', '#8b5cf6', '#fff'], ['#d3f2c8', '#f59e0b', '#fff'],
    ['#ffe0c2', '#10a37f', '#fff'], ['#d9ecff', '#2f80ff', '#fff'], ['#fff3b0', '#ef476f', '#fff'], ['#e6d4ff', '#7a5af8', '#fff'],
  ]),
  fence: 'picket', tree: 'oak', lamp: 'classic', atmosphere: 'clear', zombieHue: [95, 155], accent: '#2f80ff',
}

const SUNNY: Theme = {
  name: 'Sunny Block', label: 'SUNNY BLOCK',
  grass: ['#c8ec7a', '#bfe56f'], alley: '#ecd9a3', path: '#f6e8c0',
  sidewalk: '#f7e3b0', joint: '#e6cf98', curb: '#e0c48a',
  road: '#5a5f6e', roadEdge: '#4a4e5c', centerLine: '#ff9a3c', laneLine: 'rgba(255,255,255,0.85)', roadText: 'rgba(255,240,170,0.6)',
  cobble: false, hedge: '#ff7a8a', dots: ['#ff6b6b', '#ffd23f', '#ffffff', '#12b5a5'],
  houseStyle: 'beach',
  houses: palette([
    ['#fff1a6', '#12b5a5', '#ff6b6b'], ['#ffd0b0', '#ff7a3c', '#12b5a5'], ['#c8f3ff', '#ff5d9e', '#ffd23f'], ['#ffe0f0', '#2f9bff', '#ff7a3c'],
    ['#ffe8a0', '#ff7a3c', '#2f9bff'], ['#d6fff0', '#ff5d9e', '#ffd23f'], ['#ffd6d6', '#12b5a5', '#ff6b6b'], ['#fff6c8', '#7a5af8', '#ff9a3c'],
  ]),
  fence: 'rail', tree: 'palm', lamp: 'tiki', atmosphere: 'sunny', zombieHue: [55, 95], accent: '#ff9a3c',
}

const VIOLET: Theme = {
  name: 'Violet Lane', label: 'VIOLET LANE',
  grass: ['#6a4fa3', '#614797'], alley: '#3b2f55', path: '#4a3d68',
  sidewalk: '#7f76a0', joint: '#6d6490', curb: '#5d5480',
  road: '#2a2142', roadEdge: '#1f1833', centerLine: '#b57cff', laneLine: 'rgba(220,200,255,0.55)', roadText: 'rgba(220,200,255,0.4)',
  cobble: true, hedge: '#4d2f7a', dots: ['#e9d5ff', '#ffe27a', '#ff8fe6', '#9be8ff'],
  houseStyle: 'gothic',
  houses: palette([
    ['#4b3a7a', '#1f1a3d', '#ffe27a'], ['#3a4a7a', '#3b2161', '#ff8fe6'], ['#5a3a6a', '#24193f', '#9be8ff'], ['#3a5a6a', '#2e1c52', '#ffb86b'],
    ['#4a3a7a', '#2e1c52', '#ff8fe6'], ['#5a4a8a', '#1f1a3d', '#9be8ff'], ['#3a3a6a', '#3b2161', '#ffe27a'], ['#6a3a7a', '#24193f', '#ffb86b'],
  ]),
  fence: 'iron', tree: 'spooky', lamp: 'lantern', atmosphere: 'dusk', zombieHue: [250, 300], accent: '#b57cff',
}

const look = (primary: string, secondary: string, accent: string): Look => ({ primary, secondary, accent })

const DEFS: ZoneDef[] = [
  {
    theme: BLUE, tagline: 'Quiet cottages and picket fences', seed: 11,
    cars: [{ color: '#e0584f', style: 'sedan' }, { color: '#ffd23f', style: 'sedan' }, { color: '#2f80ff', style: 'sedan' }],
    npcs: [look('#ff6fb5', '#7a2e8f', '#7ef1b3'), look('#ff9a3c', '#5a3a00', '#2f80ff'), look('#2fd6a0', '#0e5c4a', '#ff6b6b'), look('#8b5cf6', '#2e1a6b', '#5fe3ff'), look('#ffd23f', '#7a4a00', '#2f80ff'), look('#ff6b6b', '#5a1a1a', '#ffd23f')],
  },
  {
    theme: SUNNY, tagline: 'Seaside bungalows in the sun', seed: 23,
    cars: [{ color: '#ff5d9e', style: 'truck' }, { color: '#12b5a5', style: 'sedan' }, { color: '#ffd23f', style: 'truck' }],
    extra: { style: 'fountain', r: 26 },
    npcs: [look('#ffd23f', '#ff7a3c', '#12b5a5'), look('#12b5a5', '#0e5c4a', '#ff5d9e'), look('#ff5d9e', '#7a2e8f', '#ffd23f'), look('#2f9bff', '#12318f', '#ffd23f'), look('#ff9a3c', '#7a3a00', '#12b5a5'), look('#7ef1b3', '#0e5c4a', '#ff5d9e')],
  },
  {
    theme: VIOLET, tagline: 'Spooky town houses after dusk', seed: 37,
    cars: [{ color: '#1c1530', style: 'hearse' }, { color: '#7a5af8', style: 'sedan' }, { color: '#3b2161', style: 'hearse' }],
    extra: { style: 'obelisk', r: 20 },
    npcs: [look('#e9d5ff', '#4b3a7a', '#ffe27a'), look('#9be8ff', '#2e1c52', '#ff8fe6'), look('#ffb86b', '#3b2161', '#9be8ff'), look('#ff8fe6', '#24193f', '#ffe27a'), look('#b57cff', '#1f1a3d', '#ffe27a'), look('#ffe27a', '#4b3a7a', '#ff8fe6')],
  },
]

function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface Zone {
  index: number
  name: string
  tagline: string
  theme: Theme
  houses: House[]
  props: Prop[]
  npcs: NpcSpec[]
  solidRects: Rect[]
  solidCircles: Circle[]
  nav: Nav
  extra: Circle | null
}

function buildZone(index: number): Zone {
  const def = DEFS[index]
  const t = def.theme
  const rand = rng(def.seed)
  const houses: House[] = houseSlots.map((s) => {
    const pal = t.houses[s.id % t.houses.length]
    return { ...s, hit: 0, sprite: renderHouse(t.houseStyle, s.north, pal.wall, pal.roof, pal.accent) }
  })
  const fences = fenceRects()

  // street trees and lamps sit at the ends of every stretch of sidewalk, never in front of a lane
  const trees: Circle[] = []
  const lamps: Circle[] = []
  streets.forEach((st, si) => {
    for (const side of [0, 1]) {
      const y = side === 0 ? st.y0 - 16 : st.y1 + 16
      spans.forEach((sp, i) => {
        const ends: [number, boolean][] = [[sp.l + 14, (i + side + si) % 2 === 0], [sp.r - 14, (i + side + si) % 2 !== 0]]
        for (const [x, isTree] of ends) {
          if (!inEllipse(x, y, WALK_A - 40, WALK_B - 40)) continue
          if (isTree) trees.push({ x, y, r: 9 })
          else lamps.push({ x, y, r: 6 })
        }
      })
    }
  })

  // parked cars hug the curb, away from the crossings
  const cars: { rect: Rect; color: string; style: CarStyle }[] = []
  const used = new Set<string>()
  let carNo = 0
  streets.forEach((st, si) => {
    const want = si === 1 ? 3 : 2
    for (let tries = 0, made = 0; made < want && tries < 40; tries++) {
      const i = Math.floor(rand() * spans.length)
      const top = rand() < 0.5
      const c = (spans[i].l + spans[i].r) / 2
      const key = `${si}:${i}:${top}`
      if (used.has(key) || Math.abs(c - CX) < 200 || !inEllipse(c, st.cy, WALK_A - 160, WALK_B - 160)) continue
      used.add(key)
      const style = def.cars[carNo++ % def.cars.length]
      cars.push({ rect: { x: c - 44 + (rand() - 0.5) * 24, y: top ? st.y0 + 8 : st.y1 - 48, w: 88, h: 40 }, ...style })
      made++
    }
  })

  const extra: Circle | null = def.extra ? { x: CX, y: CY, r: def.extra.r } : null
  const solidRects: Rect[] = [
    ...houses.map((h) => ({ x: h.x, y: h.y0, w: HOUSE_W, h: HOUSE_DEPTH })),
    ...fences,
    ...cars.map((c) => c.rect),
  ]
  const solidCircles: Circle[] = [...trees, ...lamps, ...(extra ? [extra] : [])]

  const props: Prop[] = [
    ...houses.map((h): Prop => ({
      x: h.x + HOUSE_W / 2,
      y: h.y1,
      draw: (ctx) => {
        ctx.drawImage(h.sprite, h.x - HOUSE_SPRITE_OFFSET.x, h.y0 - HOUSE_SPRITE_OFFSET.y)
        if (h.hit > 0) {
          ctx.fillStyle = `rgba(255,45,85,${Math.min(0.5, h.hit)})`
          ctx.fillRect(h.x, h.y0, HOUSE_W, HOUSE_DEPTH)
        }
      },
    })),
    ...fences.map((r): Prop => ({ x: r.x + r.w / 2, y: r.y + 8, draw: (ctx) => drawFence(ctx, t.fence, r) })),
    ...trees.map((c): Prop => ({ x: c.x, y: c.y, draw: (ctx, time) => drawTree(ctx, t.tree, c.x, c.y, time) })),
    ...lamps.map((c): Prop => ({ x: c.x, y: c.y, draw: (ctx, time) => drawLamp(ctx, t.lamp, c.x, c.y, time) })),
    ...cars.map((c): Prop => ({ x: c.rect.x + c.rect.w / 2, y: c.rect.y + c.rect.h, draw: (ctx) => drawCar(ctx, c.style, c.rect, c.color) })),
  ]
  if (extra && def.extra) {
    const style = def.extra.style
    props.push({ x: extra.x, y: extra.y + 8, draw: (ctx, time) => drawExtra(ctx, style, extra.x, extra.y, time) })
  }

  // neighbors: two wave from their yards, four stroll along the sidewalks
  const npcs: NpcSpec[] = []
  const near = houses.filter((h) => h.row >= 2 && h.row <= 3)
  for (let i = 0; i < 2 && near.length > 0; i++) {
    const h = near[Math.floor(rand() * near.length)]
    npcs.push({ x: h.door.x + 50 * (i === 0 ? 1 : -1), y: h.door.y, look: def.npcs[i], speed: 0 })
  }
  const main = streets[1]
  const walks: [number, number, number][] = [
    [main.y0 - 20, CX - 720, CX - 220],
    [main.y1 + 20, CX + 200, CX + 700],
    [streets[0].y1 + 20, CX - 560, CX - 160],
    [streets[2].y0 - 20, CX + 180, CX + 600],
  ]
  walks.forEach(([y, a, b], i) => npcs.push({ x: a + (b - a) * rand(), y, look: def.npcs[2 + i], patrol: [a, b], speed: 20 + i * 3 }))

  return {
    index, name: t.name, tagline: def.tagline, theme: t, houses, props, npcs, solidRects, solidCircles,
    nav: new Nav(solidRects, solidCircles), extra,
  }
}

export const ZONE_COUNT = DEFS.length
export const ZONE_NAMES = DEFS.map((d) => d.theme.name)
export const ZONE_ACCENTS = DEFS.map((d) => d.theme.accent)
export const ZONE_THEMES = DEFS.map((d) => d.theme)
export const hasExit = (zone: number, side: 'left' | 'right') => (side === 'left' ? zone > 0 : zone < ZONE_COUNT - 1)

export function buildZones(): Zone[] {
  return DEFS.map((_, i) => buildZone(i))
}

// The ground layer is large, so keep at most two zones' worth in memory.
const bgCache = new Map<number, HTMLCanvasElement>()
export function zoneBackground(zone: Zone): HTMLCanvasElement {
  let bg = bgCache.get(zone.index)
  if (!bg) bg = buildBackground(zone.theme)
  bgCache.delete(zone.index)
  bgCache.set(zone.index, bg)
  while (bgCache.size > 2) {
    const oldest = bgCache.keys().next().value
    if (oldest === undefined) break
    bgCache.delete(oldest)
  }
  return bg
}

/** Pushes a circle (x, y, r) out of every solid in a zone. Mutates p. */
export function resolve(zone: Pick<Zone, 'solidRects' | 'solidCircles'>, p: { x: number; y: number }, r: number) {
  for (let pass = 0; pass < 2; pass++) {
    for (const s of zone.solidRects) {
      if (p.x < s.x - r || p.x > s.x + s.w + r || p.y < s.y - r || p.y > s.y + s.h + r) continue
      const cx = Math.max(s.x, Math.min(p.x, s.x + s.w))
      const cy = Math.max(s.y, Math.min(p.y, s.y + s.h))
      let dx = p.x - cx
      let dy = p.y - cy
      const d = Math.hypot(dx, dy)
      if (d >= r) continue
      if (d === 0) {
        const left = p.x - s.x
        const right = s.x + s.w - p.x
        const top = p.y - s.y
        const bottom = s.y + s.h - p.y
        const m = Math.min(left, right, top, bottom)
        if (m === left) p.x = s.x - r
        else if (m === right) p.x = s.x + s.w + r
        else if (m === top) p.y = s.y - r
        else p.y = s.y + s.h + r
      } else {
        dx /= d
        dy /= d
        p.x = cx + dx * r
        p.y = cy + dy * r
      }
    }
    for (const c of zone.solidCircles) {
      const dx = p.x - c.x
      const dy = p.y - c.y
      if (Math.abs(dx) > r + c.r || Math.abs(dy) > r + c.r) continue
      const d = Math.hypot(dx, dy)
      const min = r + c.r
      if (d < min && d > 0) {
        p.x = c.x + (dx / d) * min
        p.y = c.y + (dy / d) * min
      }
    }
  }
}

/** True when a bullet at (x, y) is inside a house or a car (fences are low and let bullets through). */
export function hitsSolid(zone: Pick<Zone, 'solidRects'>, x: number, y: number): boolean {
  return zone.solidRects.some((s) => s.h > 12 && x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h)
}
