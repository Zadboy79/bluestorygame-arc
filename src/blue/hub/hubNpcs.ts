// Townsfolk of the Blue Night Hub: dancers, market patrons, beach sitters and strollers.
import { rng } from './buildings'
import { DJ_SPOT, FLOOR } from './hubMap'
import { AUDIENCE_SEATS, CLERK_SPOT, SEATS } from './cinemaRoom'
import { generateCitizens, type Citizen, type CitizenSpec, type Idle } from './citizen'

export type NpcKind = 'dancer' | 'patron' | 'customer' | 'sitter' | 'beach' | 'pier' | 'stroller' | 'viewer' | 'clerk' | 'dj'

export interface HubNpc {
  kind: NpcKind
  x: number
  y: number
  /** Who this person is: name, face, clothes, accessories and idle animation. No two citizens are alike. */
  c: Citizen
  phase: number
  /** Stroller route (two points) and progress along it. */
  path?: [number, number, number, number]
  s: number
  dir: 1 | -1
  speed: number
  /** Seconds left of a reaction to the player's Hi, Wave or Cheer. */
  react: number
  reactKind: 'hi' | 'wave' | 'cheer' | null
  moving: boolean
  /** Cinema audience: which seat (index into SEATS) this viewer sits in. */
  seat?: number
}

interface Place {
  kind: NpcKind
  x: number
  y: number
  idle: Idle
  danceStyle?: number
  path?: [number, number, number, number]
  speed?: number
  s?: number
  seat?: number
}

const STALL_FRONTS: [number, number, Idle][] = [
  [1064, 458, 'eat'], [1164, 458, 'eat'], [1264, 458, 'drink'], [1364, 458, 'eat'],
  [1064, 678, 'eat'], [1164, 678, 'eat'], [1264, 678, 'drink'], [1364, 678, 'eat'],
]

/** Everyone in the Hub, in one list, so names and looks can be made unique across all of them. */
function places(r: () => number): Place[] {
  const out: Place[] = []
  // the DJ behind the booth in Architects Disco
  out.push({ kind: 'dj', x: DJ_SPOT.x, y: DJ_SPOT.y - 24, idle: 'dance', danceStyle: 1 })
  // a packed dance floor: 28 dancers. A few step out of the dance for a drink, a wave or a look around.
  const rest: Record<number, Idle> = { 5: 'drink', 12: 'wave', 19: 'look', 26: 'drink' }
  for (let i = 0; i < 28; i++) {
    const col = i % 7
    const row = Math.floor(i / 7)
    out.push({
      kind: 'dancer',
      x: FLOOR.x + 34 + col * 45 + (row % 2) * 20 + (r() - 0.5) * 10,
      y: FLOOR.y + 82 + row * 42 + (r() - 0.5) * 8,
      idle: rest[i] ?? 'dance',
      danceStyle: (i + Math.floor(i / 7)) % 4,
    })
  }
  // people at the tables, and one customer at each of the eight food stalls
  const tableIdles: Idle[] = ['eat', 'drink', 'look', 'eat', 'drink', 'wave', 'eat', 'look']
  ;[[1075, 505], [1105, 545], [1175, 490], [1215, 560], [1275, 500], [1310, 548], [1375, 505], [1415, 556]].forEach(([x, y], i) => out.push({ kind: 'patron', x, y, idle: tableIdles[i] }))
  for (const [x, y, idle] of STALL_FRONTS) out.push({ kind: 'customer', x, y, idle })
  // around the beach fire, along the sand and on the pier by the Sun Wheel
  ;([[335, 664, 'look'], [388, 668, 'drink'], [362, 604, 'wave']] as [number, number, Idle][]).forEach(([x, y, idle]) => out.push({ kind: 'sitter', x, y, idle }))
  ;([[330, 230, 'wave'], [410, 460, 'look'], [320, 700, 'drink'], [395, 860, 'eat']] as [number, number, Idle][]).forEach(([x, y, idle]) => out.push({ kind: 'beach', x, y, idle }))
  ;([[220, 340, 'look'], [245, 360, 'wave'], [285, 346, 'look']] as [number, number, Idle][]).forEach(([x, y, idle]) => out.push({ kind: 'pier', x, y, idle }))
  const routes: [number, number, number, number, number][] = [
    [540, 100, 540, 1100, 38], [560, 1100, 560, 220, 34], [385, 150, 385, 1050, 30], [400, 260, 400, 800, 26],
    [620, 760, 1440, 760, 40], [1300, 560, 1720, 560, 36], [1780, 360, 1780, 1000, 32], [620, 1040, 1450, 1040, 34],
    [1620, 450, 1950, 450, 30], [1620, 980, 1960, 980, 28], [650, 740, 650, 1150, 26], [1450, 900, 1450, 1150, 30],
  ]
  routes.forEach(([x0, y0, x1, y1, speed], i) => out.push({ kind: 'stroller', x: x0, y: y0, idle: 'walk', path: [x0, y0, x1, y1], speed, s: (i * 0.23) % 1 }))
  // inside ARC CINEMA: the audience in their seats and the popcorn clerk. They are only drawn in the cinema room.
  const viewerIdles: Idle[] = ['look', 'eat', 'look', 'look', 'drink', 'look', 'eat', 'look', 'look', 'eat', 'look', 'drink', 'look', 'wave']
  AUDIENCE_SEATS.forEach((si, i) => out.push({ kind: 'viewer', x: SEATS[si].x, y: SEATS[si].y - 6, idle: viewerIdles[i % viewerIdles.length], seat: si }))
  out.push({ kind: 'clerk', x: CLERK_SPOT.x, y: CLERK_SPOT.y, idle: 'wave' })
  return out
}

export function makeNpcs(): HubNpc[] {
  const r = rng(2024)
  const spots = places(r)
  const specs: CitizenSpec[] = spots.map((p) => ({ idle: p.idle, danceStyle: p.danceStyle }))
  const citizens = generateCitizens(specs, r)
  return spots.map((p, i) => ({
    kind: p.kind,
    x: p.x,
    y: p.y,
    c: p.kind === 'dj' ? djCitizen(citizens[i]) : citizens[i],
    phase: r() * 6,
    path: p.path,
    s: p.s ?? 0,
    dir: 1,
    speed: p.speed ?? 0,
    react: 0,
    reactKind: null,
    moving: p.kind === 'stroller',
    seat: p.seat,
  }))
}

/** The DJ keeps their own look but always wears headphones, and has a fixed name. */
function djCitizen(c: Citizen): Citizen {
  const hat = ['cap', 'hat', 'beanie'].includes(c.hairStyle)
  return { ...c, name: 'DJ Neon', accessories: ['headphones'], hairStyle: hat ? 'short' : c.hairStyle }
}

/** People standing in the Hub streets, as opposed to the cinema audience and clerk. */
export const inHub = (n: HubNpc) => n.kind !== 'viewer' && n.kind !== 'clerk'
export const inCinema = (n: HubNpc) => n.kind === 'viewer' || n.kind === 'clerk'

export function updateNpcs(npcs: HubNpc[], dt: number) {
  for (const n of npcs) {
    n.react = Math.max(0, n.react - dt)
    if (n.react <= 0) n.reactKind = null
    if (n.kind !== 'stroller' || !n.path) continue
    const [x0, y0, x1, y1] = n.path
    const len = Math.hypot(x1 - x0, y1 - y0) || 1
    // stop for a moment to answer the player
    n.moving = n.react <= 0
    if (n.moving) {
      n.s += (n.dir * n.speed * dt) / len
      if (n.s > 1) { n.s = 1; n.dir = -1 }
      if (n.s < 0) { n.s = 0; n.dir = 1 }
    }
    n.x = x0 + (x1 - x0) * n.s
    n.y = y0 + (y1 - y0) * n.s
  }
}
