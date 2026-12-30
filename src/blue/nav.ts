import { WALK_A, WALK_B, WORLD_H, WORLD_W, inEllipse, type Circle, type Rect } from './layout'

export const CELL = 16
const COLS = Math.ceil(WORLD_W / CELL)
const ROWS = Math.ceil(WORLD_H / CELL)
const COUNT = COLS * ROWS
export const UNREACHED = 65535
/** Walkers are treated as circles this big when marking blocked cells. */
const R = 9

const NEIGHBORS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]

export class Nav {
  readonly walk = new Uint8Array(COUNT)
  private doors = new Map<number, Uint16Array>()
  private playerCell = -1
  private playerDist: Uint16Array | null = null

  constructor(rects: Rect[], circles: Circle[]) {
    for (let cy = 0; cy < ROWS; cy++) {
      for (let cx = 0; cx < COLS; cx++) {
        this.walk[cy * COLS + cx] = inEllipse((cx + 0.5) * CELL, (cy + 0.5) * CELL, WALK_A - R, WALK_B - R) ? 1 : 0
      }
    }
    for (const r of rects) this.blockRect(r.x - R, r.y - R, r.x + r.w + R, r.y + r.h + R)
    for (const c of circles) {
      const rr = c.r + R
      const c0 = Math.max(0, Math.floor((c.x - rr) / CELL))
      const c1 = Math.min(COLS - 1, Math.floor((c.x + rr) / CELL))
      const r0 = Math.max(0, Math.floor((c.y - rr) / CELL))
      const r1 = Math.min(ROWS - 1, Math.floor((c.y + rr) / CELL))
      for (let cy = r0; cy <= r1; cy++) {
        for (let cx = c0; cx <= c1; cx++) {
          if (Math.hypot((cx + 0.5) * CELL - c.x, (cy + 0.5) * CELL - c.y) < rr) this.walk[cy * COLS + cx] = 0
        }
      }
    }
  }

  private blockRect(x0: number, y0: number, x1: number, y1: number) {
    const c0 = Math.max(0, Math.floor(x0 / CELL))
    const c1 = Math.min(COLS - 1, Math.floor(x1 / CELL))
    const r0 = Math.max(0, Math.floor(y0 / CELL))
    const r1 = Math.min(ROWS - 1, Math.floor(y1 / CELL))
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        const mx = (cx + 0.5) * CELL
        const my = (cy + 0.5) * CELL
        if (mx > x0 && mx < x1 && my > y0 && my < y1) this.walk[cy * COLS + cx] = 0
      }
    }
  }

  private cellOf(x: number, y: number) {
    const cx = Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL)))
    const cy = Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL)))
    return cy * COLS + cx
  }

  /** The closest walkable cell to a point, searching outward a few rings, or -1. */
  nearestWalk(x: number, y: number, rings = 6): number {
    const start = this.cellOf(x, y)
    if (this.walk[start]) return start
    const sx = start % COLS
    const sy = (start / COLS) | 0
    for (let ring = 1; ring <= rings; ring++) {
      let best = -1
      let bestD = Infinity
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue
          const cx = sx + dx
          const cy = sy + dy
          if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS || !this.walk[cy * COLS + cx]) continue
          const d = dx * dx + dy * dy
          if (d < bestD) {
            bestD = d
            best = cy * COLS + cx
          }
        }
      }
      if (best >= 0) return best
    }
    return -1
  }

  /** Breadth-first distance (in cells) from every walkable cell to `start`. */
  private bfs(start: number): Uint16Array {
    const dist = new Uint16Array(COUNT).fill(UNREACHED)
    const queue = new Int32Array(COUNT)
    let head = 0
    let tail = 0
    dist[start] = 0
    queue[tail++] = start
    while (head < tail) {
      const i = queue[head++]
      const cx = i % COLS
      const cy = (i / COLS) | 0
      const d = dist[i] + 1
      for (const [dx, dy] of NEIGHBORS) {
        const nx = cx + dx
        const ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue
        const j = ny * COLS + nx
        if (!this.walk[j] || dist[j] !== UNREACHED) continue
        if (dx !== 0 && dy !== 0 && (!this.walk[cy * COLS + nx] || !this.walk[ny * COLS + cx])) continue
        dist[j] = d
        queue[tail++] = j
      }
    }
    return dist
  }

  /** Distance field toward a fixed spot such as a front door. Cached per key. */
  doorField(key: number, x: number, y: number): Uint16Array | null {
    const cached = this.doors.get(key)
    if (cached) return cached
    const start = this.nearestWalk(x, y)
    if (start < 0) return null
    const field = this.bfs(start)
    this.doors.set(key, field)
    return field
  }

  /** Distance field toward the player, rebuilt only when the player changes cell. */
  playerField(x: number, y: number): Uint16Array | null {
    const start = this.nearestWalk(x, y)
    if (start < 0) return this.playerDist
    if (start !== this.playerCell || !this.playerDist) {
      this.playerCell = start
      this.playerDist = this.bfs(start)
    }
    return this.playerDist
  }

  /** The centre of the neighbouring cell that is closest to the target, or null at the target or off the grid. */
  next(field: Uint16Array, x: number, y: number): [number, number] | null {
    const here = this.nearestWalk(x, y, 3)
    if (here < 0 || field[here] === UNREACHED) return null
    const cx = here % COLS
    const cy = (here / COLS) | 0
    let best = here
    let bestD = field[here]
    for (const [dx, dy] of NEIGHBORS) {
      const nx = cx + dx
      const ny = cy + dy
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue
      const j = ny * COLS + nx
      if (!this.walk[j] || field[j] >= bestD) continue
      if (dx !== 0 && dy !== 0 && (!this.walk[cy * COLS + nx] || !this.walk[ny * COLS + cx])) continue
      bestD = field[j]
      best = j
    }
    if (best === here) return null
    return [((best % COLS) + 0.5) * CELL, (((best / COLS) | 0) + 0.5) * CELL]
  }

  /** True when a straight line stays on walkable cells, so a walker can head straight for the target. */
  clear(x0: number, y0: number, x1: number, y1: number): boolean {
    const d = Math.hypot(x1 - x0, y1 - y0)
    const steps = Math.ceil(d / 6)
    for (let i = 1; i < steps; i++) {
      const t = i / steps
      if (!this.walk[this.cellOf(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)]) return false
    }
    return true
  }
}
