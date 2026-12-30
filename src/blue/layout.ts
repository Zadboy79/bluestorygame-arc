// Shared town geometry. Every zone is an oval neighborhood: three horizontal streets, a central avenue,
// six side alleys (ngo) that cut across the blocks, and rows of fenced houses. Zones differ in look and
// obstacles, so one layout and one pathfinder serve all of them.

export const VIEW_W = 960
export const VIEW_H = 600
export const WORLD_W = 2100
export const WORLD_H = 1700
export const CX = WORLD_W / 2
export const CY = WORLD_H / 2
/** Visible edge of the oval; the walkable area sits 30px inside it. */
export const ELL_A = 1020
export const ELL_B = 840
export const WALK_A = ELL_A - 30
export const WALK_B = ELL_B - 30

export interface Rect { x: number; y: number; w: number; h: number }
export interface Circle { x: number; y: number; r: number }
export type Dir = 'west' | 'east' | 'north' | 'south'

export const ROAD_H = 120
export const SIDEWALK = 36
export const YARD = 44
export const HOUSE_W = 160
export const HOUSE_DEPTH = 94
export const GATE_HALF = 32
export const PITCH = 256
export const ALLEY_HW = 32
export const AVENUE_HW = 60

export const streets = [290, 790, 1290].map((y0) => ({ y0, y1: y0 + ROAD_H, cy: y0 + ROAD_H / 2 }))
export const MAIN_STREET = 1

/** Vertical lanes: six alleys and the avenue (k = 0). */
export const connectors = [-3, -2, -1, 0, 1, 2, 3].map((k) => ({ k, x: CX + PITCH * k, hw: k === 0 ? AVENUE_HW : ALLEY_HW }))

export const inEllipse = (x: number, y: number, a: number, b: number) => ((x - CX) / a) ** 2 + ((y - CY) / b) ** 2 <= 1

/** Pulls a point back inside the walkable oval. */
export function clampToWalk(p: { x: number; y: number }, margin = 0) {
  const a = WALK_A - margin
  const b = WALK_B - margin
  const nx = (p.x - CX) / a
  const ny = (p.y - CY) / b
  const d = nx * nx + ny * ny
  if (d > 1) {
    const k = 1 / Math.sqrt(d)
    p.x = CX + (p.x - CX) * k
    p.y = CY + (p.y - CY) * k
  }
}

export interface HouseSlot {
  id: number
  x: number
  y0: number
  y1: number
  /** True when the front door faces south (houses above a street). */
  north: boolean
  row: number
  door: { x: number; y: number }
  gateX: number
  fenceY: number
  spanL: number
  spanR: number
}

const edges = [{ x: CX - 4 * PITCH, hw: ALLEY_HW }, ...connectors, { x: CX + 4 * PITCH, hw: ALLEY_HW }]
/** Stretches of street frontage between two vertical lanes: one house fits in each. */
export const spans = edges.slice(0, -1).map((e, i) => ({ l: e.x + e.hw, r: edges[i + 1].x - edges[i + 1].hw }))

export const houseSlots: HouseSlot[] = []
{
  streets.forEach((st, s) => {
    for (const north of [true, false]) {
      const y1 = north ? st.y0 - (SIDEWALK + 8 + YARD) : st.y1 + SIDEWALK + 8 + YARD + HOUSE_DEPTH
      const y0 = y1 - HOUSE_DEPTH
      const fenceY = north ? st.y0 - SIDEWALK - 4 : st.y1 + SIDEWALK + 4
      for (let i = 0; i < edges.length - 1; i++) {
        const spanL = edges[i].x + edges[i].hw
        const spanR = edges[i + 1].x - edges[i + 1].hw
        const cx = (spanL + spanR) / 2
        const corners = [[cx - HOUSE_W / 2, y0], [cx + HOUSE_W / 2, y0], [cx - HOUSE_W / 2, y1], [cx + HOUSE_W / 2, y1]]
        if (!corners.every(([x, y]) => inEllipse(x, y, ELL_A - 70, ELL_B - 70))) continue
        houseSlots.push({
          id: houseSlots.length, x: cx - HOUSE_W / 2, y0, y1, north, row: s * 2 + (north ? 0 : 1),
          door: { x: cx, y: north ? y1 + YARD / 2 : y0 - YARD / 2 },
          gateX: cx, fenceY, spanL, spanR,
        })
      }
    }
  })
}

/** Low fences along each yard, with a gate gap in front of every door. */
export function fenceRects(): Rect[] {
  const rects: Rect[] = []
  for (const h of houseSlots) {
    rects.push({ x: h.spanL, y: h.fenceY - 4, w: h.gateX - GATE_HALF - h.spanL, h: 8 })
    rects.push({ x: h.gateX + GATE_HALF, y: h.fenceY - 4, w: h.spanR - h.gateX - GATE_HALF, h: 8 })
  }
  return rects
}

// ---------- spawns and exits ----------
export interface SpawnPoint { x: number; y: number; dir: Dir }

export const spawnPoints: SpawnPoint[] = []
for (const st of streets) {
  for (const y of [st.y0 + 32, st.y1 - 32]) {
    const half = WALK_A * Math.sqrt(1 - ((y - CY) / WALK_B) ** 2)
    spawnPoints.push({ x: CX - half + 45, y, dir: 'west' }, { x: CX + half - 45, y, dir: 'east' })
  }
}
for (const c of connectors) {
  const h = WALK_B * Math.sqrt(1 - ((c.x - CX) / WALK_A) ** 2)
  spawnPoints.push({ x: c.x, y: CY - h + 45, dir: 'north' }, { x: c.x, y: CY + h - 45, dir: 'south' })
}

export function spawnPoint(dir: Dir): { x: number; y: number } {
  const list = spawnPoints.filter((s) => s.dir === dir)
  const s = list[Math.floor(Math.random() * list.length)]
  return { x: s.x + (Math.random() - 0.5) * 20, y: s.y + (Math.random() - 0.5) * 20 }
}

export const START = { x: CX, y: CY + 72 }
/** Walking this close to the ends of the main street (and this near its centre line) leaves the zone. */
export const EXIT_HALF = 70
export const EXIT_LEFT_X = CX - WALK_A + 16
export const EXIT_RIGHT_X = CX + WALK_A - 16
