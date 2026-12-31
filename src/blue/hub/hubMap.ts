// Blue Night Hub: a walkable neon seaside city. Layout data, solids, props and light sources.
import type { Circle, Rect } from '../layout'
import { NEON, renderBuilding, type BuildingSpec } from './buildings'
import { drawArcadeCabinet, drawBench, drawBoat, drawCampfire, drawDjBooth, drawNeonLamp, drawPalm, drawParkTree, drawSpeaker, drawStall, drawSunWheel, drawUmbrella } from './hubArt'

export const HUB_W = 2000
export const HUB_H = 1200
export const START = { x: 540, y: 620 }

export const FLOOR: Rect = { x: 650, y: 440, w: 340, h: 250 }
/** The DJ booth in Architects Disco (its base). */
export const DJ_SPOT = { x: 820, y: 488 }
/** Disco Dance starts on the lower half of the dance floor. */
export const DANCE_SPOT = { x: 820, y: 655, r: 80 }
/** The Arcade Shooting cabinet on the boardwalk, between the Outfit Shop and the Arcade. */
export const ARCADE_CAB = { x: 1012, y: 1036 }
/** Where DJ Mode can be used: the dance floor and a margin around it. */
export const DISCO_ZONE: Rect = { x: 600, y: 395, w: 440, h: 335 }
export const PIER: Rect = { x: 130, y: 326, w: 150, h: 44 }
export const RIVER_X = 1480
export const BRIDGE = { y0: 500, y1: 620 }
export const COAST = { y0: 720, y1: 800 }

export interface HubProp { x: number; y: number; draw: (ctx: CanvasRenderingContext2D, t: number) => void }
export interface HubLight { x: number; y: number; r: number; color: string; flicker?: number }
export type AreaKind = 'disco' | 'market' | 'shop' | 'wheel' | 'cinema'
export interface Area { name: string; rect: Rect; kind?: AreaKind }

/** Checked in order, so small spots come before the wide streets and districts. */
export const AREAS: Area[] = [
  { name: 'ARC CINEMA', rect: { x: 1030, y: 1030, w: 370, h: 170 }, kind: 'cinema' },
  { name: 'Outfit Shop', rect: { x: 770, y: 992, w: 180, h: 70 }, kind: 'shop' },
  { name: 'Architects Disco', rect: { x: 640, y: 300, w: 360, h: 410 }, kind: 'disco' },
  { name: 'Night Market', rect: { x: 1020, y: 320, w: 450, h: 400 }, kind: 'market' },
  { name: 'Sun Wheel Pier', rect: { x: 100, y: 260, w: 220, h: 170 }, kind: 'wheel' },
  { name: 'Neon Bridge', rect: { x: 1470, y: 480, w: 120, h: 160 } },
  { name: 'Civic Towers', rect: { x: 1580, y: 0, w: 420, h: 340 } },
  { name: 'Harbor Park', rect: { x: 1580, y: 340, w: 420, h: 860 } },
  { name: 'Sunrise Beach', rect: { x: 250, y: 0, w: 230, h: 1200 } },
  { name: 'Neon Promenade', rect: { x: 480, y: 0, w: 120, h: 1200 } },
  { name: 'Coastal Street', rect: { x: 480, y: 700, w: 1000, h: 120 } },
  { name: 'Harbor Towers', rect: { x: 600, y: 0, w: 880, h: 300 } },
]

export interface StallSpot { id: string; name: string; x: number; y: number }
/** Where to stand to open a stall menu: in front of the eight market counters and the Arcade and Cafe shops. */
export const stallSpots: StallSpot[] = [
  { id: 'arcade', name: 'ARCADE', x: 1115, y: 1024 },
  { id: 'cafe', name: 'CAFE', x: 1305, y: 1024 },
  { id: 'usdc-shop', name: 'SHOP', x: 1438, y: 1024 },
]

/** Where to stand at the ARC CINEMA doors: press E to go inside. */
export const CINEMA_SPOT = { x: 1215, y: 1046 }
export const CINEMA_BOX = { x: 1040, w: 350, base: 1190, h: 118 }

export function nearCinemaDoor(x: number, y: number): boolean {
  return Math.hypot(CINEMA_SPOT.x - x, CINEMA_SPOT.y - y) < 54
}

export function nearStall(x: number, y: number): StallSpot | null {
  let best: StallSpot | null = null
  let bd = 62
  for (const st of stallSpots) {
    const d = Math.hypot(st.x - x, st.y - y)
    if (d < bd) { bd = d; best = st }
  }
  return best
}

export function areaAt(x: number, y: number): Area | null {
  return AREAS.find((a) => x >= a.rect.x && x <= a.rect.x + a.rect.w && y >= a.rect.y && y <= a.rect.y + a.rect.h) ?? null
}

export interface HubWorld {
  props: HubProp[]
  rects: Rect[]
  circles: Circle[]
  lights: HubLight[]
  /** Landmarks for the minimap. */
  marks: { x: number; y: number; color: string }[]
}

let cached: HubWorld | null = null

const LAMP_COLORS = [NEON.pink, NEON.cyan, NEON.yellow, NEON.purple]

export function buildHubWorld(): HubWorld {
  if (cached) return cached
  const props: HubProp[] = []
  const rects: Rect[] = [
    // sea, with a gap for the pier
    { x: 0, y: 0, w: 250, h: 326 },
    { x: 0, y: 370, w: 250, h: 830 },
    { x: 0, y: 326, w: 130, h: 44 },
    // river, with a gap for the bridge
    { x: RIVER_X, y: 0, w: 100, h: BRIDGE.y0 },
    { x: RIVER_X, y: BRIDGE.y1, w: 100, h: HUB_H - BRIDGE.y1 },
  ]
  const circles: Circle[] = []
  const lights: HubLight[] = []
  const marks: HubWorld['marks'] = []

  const building = (spec: BuildingSpec, left: number, base: number, solidDepth: number) => {
    const sprite = renderBuilding(spec)
    props.push({ x: left + spec.w / 2, y: base, draw: (ctx) => ctx.drawImage(sprite.canvas, left - sprite.offX, base - sprite.offY) })
    rects.push({ x: left, y: base - solidDepth, w: spec.w, h: solidDepth })
    return sprite
  }

  // Harbor Towers along the north of the district
  const towerLefts = [620, 790, 960, 1130, 1300]
  const towerH = [200, 240, 180, 230, 210]
  const towerWall = ['#2b2360', '#33276e', '#262064', '#3a2b78', '#2a2a6a']
  const trims = [NEON.pink, NEON.cyan, NEON.yellow, NEON.purple, NEON.blue]
  towerLefts.forEach((l, i) => {
    building({ w: 140, h: towerH[i], d: 18, wall: towerWall[i], trim: trims[i], seed: 11 + i, kind: 'tower' }, l, 260, 56)
    lights.push({ x: l + 70, y: 200, r: 90, color: trims[i], flicker: 0.1 })
  })
  // Civic Towers across the river
  ;[1620, 1750, 1880].forEach((l, i) => {
    building({ w: 100, h: [225, 262, 205][i], d: 16, wall: ['#3a2f7a', '#2e3a7a', '#44307a'][i], trim: [NEON.yellow, NEON.cyan, NEON.pink][i], seed: 31 + i, kind: 'tower', sign: i === 1 ? 'CIVIC' : undefined }, l, 280, 50)
    lights.push({ x: l + 50, y: 240, r: 100, color: [NEON.yellow, NEON.cyan, NEON.pink][i] })
  })
  // Disco Bar and Outfit Shop
  building({ w: 360, h: 110, d: 18, wall: '#3b1f66', trim: NEON.pink, seed: 5, kind: 'disco', sign: 'ARCHITECTS DISCO', door: 180 }, 640, 420, 70)
  lights.push({ x: 820, y: 380, r: 190, color: NEON.pink, flicker: 0.15 })
  building({ w: 240, h: 130, d: 18, wall: '#2c2a6e', trim: NEON.purple, seed: 7, kind: 'shop', sign: 'OUTFIT SHOP', door: 120 }, 740, 990, 70)
  lights.push({ x: 860, y: 990, r: 150, color: NEON.purple })
  building({ w: 150, h: 120, d: 16, wall: '#42235f', trim: NEON.cyan, seed: 9, kind: 'flat', sign: 'ARCADE', door: 75 }, 1040, 990, 60)
  building({ w: 170, h: 110, d: 16, wall: '#2a3470', trim: NEON.yellow, seed: 13, kind: 'flat', sign: 'CAFE', door: 85 }, 1220, 990, 60)
  // the SHOP kiosk (test USDC), right next to the Cafe
  building({ w: 80, h: 104, d: 14, wall: '#123a4a', trim: '#46f0a0', seed: 41, kind: 'flat', sign: 'SHOP', door: 40 }, 1398, 990, 60)
  lights.push({ x: 1438, y: 960, r: 90, color: '#46f0a0' })
  // ARC CINEMA, south of the Arcade and the Cafe
  building({ w: CINEMA_BOX.w, h: CINEMA_BOX.h, d: 18, wall: '#2a1650', trim: NEON.pink, seed: 21, kind: 'cinema', sign: 'ARC CINEMA', door: 175 }, CINEMA_BOX.x, CINEMA_BOX.base, CINEMA_BOX.h)
  lights.push({ x: 1215, y: 1100, r: 190, color: NEON.pink, flicker: 0.12 }, { x: 1215, y: 1056, r: 90, color: NEON.yellow })
  marks.push({ x: 1215, y: 1120, color: NEON.pink })
  marks.push({ x: 820, y: 560, color: NEON.pink }, { x: 860, y: 1030, color: NEON.purple }, { x: 1240, y: 520, color: NEON.yellow }, { x: 170, y: 340, color: NEON.cyan })

  // Disco: DJ booth and speakers
  props.push({ x: 820, y: 488, draw: (ctx, t) => drawDjBooth(ctx, 820, 488, t) })
  props.push({ x: ARCADE_CAB.x, y: ARCADE_CAB.y, draw: (ctx, t) => drawArcadeCabinet(ctx, ARCADE_CAB.x, ARCADE_CAB.y, t) })
  circles.push({ x: ARCADE_CAB.x, y: ARCADE_CAB.y - 4, r: 14 })
  lights.push({ x: ARCADE_CAB.x, y: ARCADE_CAB.y - 40, r: 70, color: NEON.pink, flicker: 0.2 })
  rects.push({ x: 780, y: 462, w: 80, h: 26 })
  for (const sx of [672, 968]) {
    props.push({ x: sx, y: 470, draw: (ctx, t) => drawSpeaker(ctx, sx, 470, t) })
    circles.push({ x: sx, y: 468, r: 12 })
  }
  for (const [lx, ly] of [[660, 700], [980, 700], [660, 450], [980, 450]]) {
    props.push({ x: lx, y: ly, draw: (ctx) => drawNeonLamp(ctx, lx, ly, NEON.pink) })
    circles.push({ x: lx, y: ly, r: 5 })
  }

  // Night Market stalls and tables
  const stallDefs: [number, number, string, string][] = [
    [1050, 420, 'NOODLES', NEON.pink], [1150, 420, 'TACOS', NEON.yellow], [1250, 420, 'BOBA', NEON.cyan], [1350, 420, 'DESSERTS', NEON.purple],
    [1050, 640, 'POPS', NEON.cyan], [1150, 640, 'WAFFLES', NEON.yellow], [1250, 640, 'JUICE', NEON.pink], [1350, 640, 'DUMPLINGS', NEON.purple],
  ]
  stallSpots.splice(3)
  for (const [sx, sy, label, color] of stallDefs) {
    stallSpots.push({ id: label.toLowerCase(), name: label, x: sx + 40, y: sy + 28 })
    props.push({ x: sx + 40, y: sy, draw: (ctx, t) => drawStall(ctx, sx, sy, 80, color, label, t) })
    rects.push({ x: sx, y: sy - 30, w: 80, h: 30 })
    lights.push({ x: sx + 40, y: sy - 50, r: 70, color })
  }
  for (const [tx, ty] of [[1090, 520], [1190, 540], [1290, 520], [1390, 540]]) {
    props.push({
      x: tx, y: ty,
      draw: (ctx) => {
        ctx.fillStyle = 'rgba(8,4,30,0.3)'
        ctx.beginPath()
        ctx.ellipse(tx, ty + 2, 22, 8, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#4b3f7a'
        ctx.fillRect(tx - 3, ty - 14, 6, 14)
        ctx.fillStyle = NEON.yellow
        ctx.fillRect(tx - 18, ty - 20, 36, 7)
        ctx.fillStyle = NEON.pink
        for (const s of [-26, 26]) ctx.fillRect(tx + s - 5, ty - 10, 10, 10)
      },
    })
  }

  // Beach, promenade, park
  const palms = [[300, 120], [420, 190], [380, 420], [290, 560], [430, 650], [320, 820], [440, 900], [300, 1040], [420, 1110], [280, 260]]
  for (const [px, py] of palms) {
    props.push({ x: px, y: py, draw: (ctx, t) => drawPalm(ctx, px, py, t) })
    circles.push({ x: px, y: py, r: 7 })
  }
  ;([[350, 500, NEON.pink], [400, 760, NEON.blue], [330, 940, NEON.yellow], [380, 1070, NEON.purple], [320, 340, NEON.cyan]] as [number, number, string][]).forEach(([ux, uy, uc]) => {
    props.push({ x: ux, y: uy, draw: (ctx) => drawUmbrella(ctx, ux, uy, uc) })
    circles.push({ x: ux, y: uy, r: 5 })
  })
  props.push({ x: 360, y: 640, draw: (ctx, t) => drawCampfire(ctx, 360, 640, t) })
  circles.push({ x: 360, y: 638, r: 14 })
  lights.push({ x: 360, y: 620, r: 110, color: '#ff9a3c', flicker: 0.25 })
  ;([[60, 480, '#ff4fd8'], [90, 720, '#38bdf8'], [150, 960, '#ffe27a']] as [number, number, string][]).forEach(([bx, by, bc]) => props.push({ x: bx, y: by, draw: (ctx, t) => drawBoat(ctx, bx, by, t, bc) }))
  props.push({ x: 170, y: 352, draw: (ctx, t) => drawSunWheel(ctx, 170, 352, 92, t) })
  circles.push({ x: 150, y: 348, r: 18 })
  lights.push({ x: 170, y: 250, r: 190, color: NEON.cyan })

  const lampSpots: [number, number][] = []
  for (let y = 90; y < 1180; y += 150) lampSpots.push([492, y], [588, y + 70])
  for (let x = 660; x < 1480; x += 200) lampSpots.push([x, 712], [x + 100, 808])
  lampSpots.push([1600, 600], [1700, 400], [1900, 460], [1700, 1000], [1900, 1000], [1620, 820])
  lampSpots.forEach(([lx, ly], i) => {
    const color = LAMP_COLORS[i % LAMP_COLORS.length]
    props.push({ x: lx, y: ly, draw: (ctx) => drawNeonLamp(ctx, lx, ly, color) })
    circles.push({ x: lx, y: ly, r: 5 })
    lights.push({ x: lx, y: ly - 48, r: 80, color })
  })
  const trees = [[1620, 440], [1690, 560], [1800, 440], [1930, 540], [1640, 700], [1760, 700], [1930, 700], [1620, 940], [1740, 1080], [1880, 1120], [1990, 880], [1660, 1130]]
  for (const [tx, ty] of trees) {
    props.push({ x: tx, y: ty, draw: (ctx, t) => drawParkTree(ctx, tx, ty, t) })
    circles.push({ x: tx, y: ty, r: 8 })
  }
  for (const [bx, by] of [[1720, 640], [1860, 640], [1700, 900], [1960, 960]]) {
    props.push({ x: bx, y: by, draw: (ctx) => drawBench(ctx, bx, by) })
    rects.push({ x: bx - 20, y: by - 10, w: 40, h: 10 })
  }
  circles.push({ x: 1805, y: 830, r: 40 }, { x: 1875, y: 830, r: 40 })

  cached = { props, rects, circles, lights, marks }
  return cached
}
