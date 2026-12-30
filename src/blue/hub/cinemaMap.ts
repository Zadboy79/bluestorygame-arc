// ARC CINEMA: where the building stands in the Hub and the layout of the room inside. Pure data, no drawing.
import type { Rect } from '../layout'

/** The one cinema in the whole game, on the south boardwalk right behind ARCADE and CAFE. */
export const CINEMA_BUILDING = { x: 1060, base: 1150, w: 310, h: 92 }
/** Stand here, outside, and press E to go in. */
export const CINEMA_DOOR = { x: 1215, y: 1168 }

export const SCREEN = { x: 150, y: 506, w: 660, h: 76 }

export interface Seat { id: number; x: number; y: number; row: number }

const ROW_Y = [190, 252, 314, 376, 438]
const BLOCK_X = [150, 215, 280, 345, 615, 680, 745, 810]

/** 5 rows of 8 seats with a carpeted aisle down the middle. Seats face the screen at the bottom of the room. */
export const SEATS: Seat[] = ROW_Y.flatMap((y, row) => BLOCK_X.map((x, c) => ({ id: row * BLOCK_X.length + c, x, y, row })))

export const POPCORN = { x: 176, y: 146 }
export const EXIT_DOOR = { x: 480, y: 118 }
export const SPAWN = { x: 480, y: 150 }
export const BOUNDS = { x0: 72, x1: 888, y0: 104, y1: 486 }

export const ROOM_RECTS: Rect[] = [
  { x: 0, y: 0, w: 960, h: 92 },
  { x: 0, y: 0, w: 58, h: 600 },
  { x: 902, y: 0, w: 58, h: 600 },
  { x: 0, y: 496, w: 960, h: 104 },
  { x: 116, y: 84, w: 120, h: 40 },
  ...SEATS.map((s) => ({ x: s.x - 14, y: s.y - 6, w: 28, h: 12 })),
]

export const POPCORN_PRICE = 10

const near = (x: number, y: number, tx: number, ty: number, r: number) => Math.hypot(tx - x, ty - y) < r

/** The closest seat within reach that is not taken, or null. */
export function nearSeat(x: number, y: number, taken: ReadonlySet<number>): Seat | null {
  let best: Seat | null = null
  let bd = 40
  for (const s of SEATS) {
    if (taken.has(s.id)) continue
    const d = Math.hypot(s.x - x, s.y + 14 - y)
    if (d < bd) { bd = d; best = s }
  }
  return best
}
export const nearPopcorn = (x: number, y: number) => near(x, y, POPCORN.x, POPCORN.y, 52)
export const nearExit = (x: number, y: number) => near(x, y, EXIT_DOOR.x, EXIT_DOOR.y, 56)
export const nearCinemaDoor = (x: number, y: number) => near(x, y, CINEMA_DOOR.x, CINEMA_DOOR.y, 64)
