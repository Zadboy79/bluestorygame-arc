// Inside ARC CINEMA: a single-screen room with a big screen, voxel seats, a popcorn counter and an exit door.
import { VIEW_H, VIEW_W, type Circle, type Rect } from '../layout'
import { block, shade } from '../voxel'
import { drawRemote, drawRemoteTags } from './remoteDraw'
import { drawNameTag, lookName } from '../characters'
import { citizenPose, drawCitizen, drawCitizenTag } from './citizenArt'
import { bubble, drawHeroPlayer } from './hubRender'
import type { HubEngine } from './HubEngine'

type Ctx = CanvasRenderingContext2D

export interface Seat { x: number; y: number; row: number }

const SEAT_XS = [230, 292, 354, 416, 522, 584, 646, 708]
const SEAT_YS = [322, 392, 462]
export const SEATS: Seat[] = SEAT_YS.flatMap((y, row) => SEAT_XS.map((x) => ({ x, y, row })))
/** Seats already taken by the audience (indices into SEATS). The other ten are free. */
export const AUDIENCE_SEATS = [1, 2, 5, 6, 8, 10, 11, 13, 15, 17, 19, 20, 22, 23]

export const SCREEN = { x: 150, y: 30, w: 660, h: 160 }
/** The big screen in the close-up view from the seat: 16:9, and where the video is shown. */
export const THEATRE = { x: 128, y: 22, w: 704, h: 396 }
export const ROOM_START = { x: 480, y: 538 }
export const EXIT_SPOT = { x: 480, y: 566 }
export const POPCORN_SPOT = { x: 135, y: 564 }
export const CLERK_SPOT = { x: 150, y: 494 }
export const ROOM_BOUNDS = { x0: 56, x1: 904, y0: 240, y1: 580 }
export const roomRects: Rect[] = [{ x: 40, y: 484, w: 196, h: 54 }]
export const seatCircles = (taken: number[]): Circle[] => taken.map((i) => ({ x: SEATS[i].x, y: SEATS[i].y - 6, r: 13 }))

const ROW_COLORS = ['#d6285e', '#b01e55', '#8c1a4e']
const SEAT_REACH = 32

export function seatNear(x: number, y: number, taken: Set<number>): number | null {
  let best: number | null = null
  let bd = SEAT_REACH
  SEATS.forEach((s, i) => {
    if (taken.has(i)) return
    const d = Math.hypot(s.x - x, s.y - y)
    if (d < bd) { bd = d; best = i }
  })
  return best
}
export const nearPopcorn = (x: number, y: number) => Math.hypot(POPCORN_SPOT.x - x, POPCORN_SPOT.y - y) < 50
export const nearExit = (x: number, y: number) => Math.hypot(EXIT_SPOT.x - x, EXIT_SPOT.y - y) < 46

function seatBack(ctx: Ctx, s: Seat) {
  const col = ROW_COLORS[s.row]
  block(ctx, s.x - 19, s.y - 42, 38, 30, 6, col)
  ctx.fillStyle = shade(col, 0.25)
  ctx.fillRect(s.x - 15, s.y - 38, 30, 4)
}
function seatFront(ctx: Ctx, s: Seat) {
  const col = ROW_COLORS[s.row]
  block(ctx, s.x - 19, s.y - 14, 38, 14, 5, shade(col, -0.18))
  ctx.fillStyle = shade(col, -0.35)
  ctx.fillRect(s.x - 23, s.y - 26, 5, 20)
  ctx.fillRect(s.x + 18, s.y - 26, 5, 20)
}

function keyHint(ctx: Ctx, x: number, y: number, t: number) {
  const bob = Math.sin(t * 5) * 2
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(x, y + bob, 11, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#a855f7'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = '#122d45'
  ctx.font = '700 13px "Space Grotesk", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('E', x, y + bob + 1)
}

function drawScreen(ctx: Ctx, t: number, watching: boolean) {
  const S = SCREEN
  ctx.fillStyle = '#05030f'
  ctx.fillRect(S.x - 12, S.y - 12, S.w + 24, S.h + 24)
  ctx.strokeStyle = '#ff4fd8'
  ctx.lineWidth = 4
  ctx.strokeRect(S.x - 12, S.y - 12, S.w + 24, S.h + 24)
  ctx.strokeStyle = '#7ef1ff'
  ctx.lineWidth = 1.5
  ctx.strokeRect(S.x - 6, S.y - 6, S.w + 12, S.h + 12)
  const n = 24
  for (let i = 0; i < n; i++) {
    const hue = watching ? (t * 50 + i * 15) % 360 : 262 + Math.sin(t * 0.6 + i * 0.4) * 24
    ctx.fillStyle = `hsl(${hue} ${watching ? 80 : 55}% ${watching ? 52 : 26}%)`
    ctx.fillRect(S.x + (i * S.w) / n, S.y, S.w / n + 1, S.h)
  }
  ctx.fillStyle = 'rgba(8,4,24,0.5)'
  ctx.fillRect(S.x, S.y + S.h * 0.3, S.w, S.h * 0.42)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 40px "Space Grotesk", sans-serif'
  ctx.fillText(watching ? 'NOW PLAYING' : 'ARC CINEMA', S.x + S.w / 2, S.y + S.h * 0.46)
  ctx.fillStyle = '#ffe27a'
  ctx.font = '600 16px "DM Sans", sans-serif'
  ctx.fillText(watching ? 'Arc Mainnet is Live · Drone Show' : 'Now showing: Arc Mainnet is Live · Drone Show', S.x + S.w / 2, S.y + S.h * 0.64)
  if (watching) {
    ctx.fillStyle = `rgba(190,210,255,${0.06 + Math.sin(t * 3) * 0.02})`
    ctx.beginPath()
    ctx.moveTo(S.x + 40, S.y + S.h)
    ctx.lineTo(S.x + S.w - 40, S.y + S.h)
    ctx.lineTo(880, VIEW_H)
    ctx.lineTo(80, VIEW_H)
    ctx.closePath()
    ctx.fill()
  }
}

function drawPopcorn(ctx: Ctx, t: number) {
  // neon sign
  ctx.fillStyle = '#0e0a24'
  ctx.fillRect(52, 392, 172, 26)
  ctx.strokeStyle = '#ffe27a'
  ctx.lineWidth = 2
  ctx.strokeRect(52, 392, 172, 26)
  ctx.fillStyle = Math.sin(t * 7) > -0.7 ? '#ffe27a' : '#8a7a3a'
  ctx.font = '700 17px "Space Grotesk", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('POPCORN', 138, 406)
  // machine
  block(ctx, 68, 436, 64, 50, 8, '#c2185b')
  ctx.fillStyle = 'rgba(255,255,255,0.32)'
  ctx.fillRect(74, 444, 52, 34)
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#fff6d0' : '#ffd36b'
    ctx.fillRect(78 + ((i * 17) % 44), 450 + ((i * 11) % 24) + Math.sin(t * 6 + i) * 1.5, 6, 6)
  }
  ctx.fillStyle = '#ffd23f'
  ctx.fillRect(66, 430, 68, 6)
  // counter with striped buckets
  block(ctx, 40, 490, 196, 48, 10, '#7b1d3a')
  ctx.fillStyle = '#ffd36b'
  ctx.fillRect(40, 490, 196, 4)
  for (let i = 0; i < 3; i++) {
    const bx = 154 + i * 26
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k % 2 ? '#ffffff' : '#e02a4a'
      ctx.fillRect(bx + k * 4.5, 470, 4.5, 20)
    }
    ctx.fillStyle = '#fff2b0'
    ctx.fillRect(bx - 1, 463, 20, 8)
  }
}

function drawRoomBackdrop(ctx: Ctx, t: number, watching: boolean) {
  ctx.fillStyle = '#0d0820'
  ctx.fillRect(0, 0, VIEW_W, VIEW_H)
  // back wall and neon trim
  ctx.fillStyle = '#1a0f3d'
  ctx.fillRect(0, 0, VIEW_W, 214)
  ctx.fillStyle = '#231550'
  for (let x = 0; x < VIEW_W; x += 60) ctx.fillRect(x, 0, 3, 214)
  ctx.fillStyle = '#ff4fd8'
  ctx.fillRect(0, 212, VIEW_W, 3)
  // carpet
  ctx.fillStyle = '#2b1148'
  ctx.fillRect(0, 215, VIEW_W, VIEW_H - 215)
  for (let x = 0; x < VIEW_W; x += 48) {
    ctx.fillStyle = x % 96 === 0 ? '#331660' : '#2b1148'
    ctx.fillRect(x, 215, 48, VIEW_H - 215)
  }
  ctx.fillStyle = '#7a1030'
  ctx.fillRect(445, 215, 48, VIEW_H - 215)
  ctx.fillStyle = '#ffd36b'
  ctx.fillRect(445, 215, 3, VIEW_H - 215)
  ctx.fillRect(490, 215, 3, VIEW_H - 215)
  // stage edge with lights
  ctx.fillStyle = '#3a2160'
  ctx.fillRect(110, 192, 740, 22)
  for (let x = 124; x < 850; x += 34) {
    ctx.fillStyle = Math.floor(x / 34 + t * 4) % 2 ? '#ffe27a' : '#ff4fd8'
    ctx.fillRect(x, 198, 6, 6)
  }
  // curtains
  for (const cx of [60, 810]) {
    ctx.fillStyle = '#8a1030'
    ctx.fillRect(cx, 8, 90, 204)
    ctx.fillStyle = '#a3163c'
    for (let i = 0; i < 6; i++) ctx.fillRect(cx + 6 + i * 15, 8, 6, 204)
  }
  drawScreen(ctx, t, watching)
  // side walls
  ctx.fillStyle = '#120a2b'
  ctx.fillRect(0, 215, 36, VIEW_H - 215)
  ctx.fillRect(VIEW_W - 36, 215, 36, VIEW_H - 215)
  // exit door
  ctx.fillStyle = '#ffe9a8'
  ctx.fillRect(440, 574, 80, 26)
  ctx.strokeStyle = '#2fd6a0'
  ctx.lineWidth = 3
  ctx.strokeRect(440, 574, 80, 26)
  ctx.fillStyle = '#2fd6a0'
  ctx.font = '700 13px "Space Grotesk", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('EXIT', 480, 564)
}

/** Draws the cinema for the current state: the room, or, once seated, a camera push-in to the big screen. */
export function renderCinema(e: HubEngine) {
  const ctx = e.ctx
  const k = e.watchK
  if (k < 0.985) {
    ctx.save()
    if (k > 0.002) {
      const s = 1 + 0.55 * k
      ctx.translate(480, 110)
      ctx.scale(s, s)
      ctx.translate(-480, -110)
    }
    renderRoom(e)
    ctx.restore()
  }
  if (k > 0.3) {
    ctx.save()
    ctx.globalAlpha = Math.min(1, (k - 0.3) / 0.6)
    drawTheatre(e)
    ctx.restore()
  }
}

/** The view from the seat: a big 16:9 screen, curtains, and the backs of the audience's heads. The video sits on the screen. */
function drawTheatre(e: HubEngine) {
  const ctx = e.ctx
  const t = e.clock
  const S = THEATRE
  ctx.fillStyle = '#07040f'
  ctx.fillRect(0, 0, VIEW_W, VIEW_H)
  // curtains and a valance
  for (const cx of [0, 842]) {
    ctx.fillStyle = '#7d0f2e'
    ctx.fillRect(cx, 0, 118, 440)
    ctx.fillStyle = '#a3163c'
    for (let i = 0; i < 7; i++) ctx.fillRect(cx + 6 + i * 16, 0, 7, 440)
  }
  ctx.fillStyle = '#8a1030'
  ctx.fillRect(0, 0, VIEW_W, 14)
  // screen frame with neon edges and a soft glow
  ctx.fillStyle = 'rgba(126,241,255,0.10)'
  ctx.fillRect(S.x - 26, S.y - 22, S.w + 52, S.h + 44)
  ctx.fillStyle = '#02010a'
  ctx.fillRect(S.x - 12, S.y - 12, S.w + 24, S.h + 24)
  ctx.strokeStyle = '#ff4fd8'
  ctx.lineWidth = 4
  ctx.strokeRect(S.x - 12, S.y - 12, S.w + 24, S.h + 24)
  ctx.strokeStyle = '#7ef1ff'
  ctx.lineWidth = 1.5
  ctx.strokeRect(S.x - 6, S.y - 6, S.w + 12, S.h + 12)
  // what the screen shows while the video is loading
  const n = 32
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `hsl(${(t * 40 + i * 11) % 360} 70% 24%)`
    ctx.fillRect(S.x + (i * S.w) / n, S.y, S.w / n + 1, S.h)
  }
  ctx.fillStyle = 'rgba(2,1,10,0.55)'
  ctx.fillRect(S.x, S.y, S.w, S.h)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 34px "Space Grotesk", sans-serif'
  ctx.fillText('ARC CINEMA', S.x + S.w / 2, S.y + S.h * 0.42)
  ctx.fillStyle = '#ffe27a'
  ctx.font = '600 16px "DM Sans", sans-serif'
  ctx.fillText('Arc Mainnet is Live · Drone Show', S.x + S.w / 2, S.y + S.h * 0.55)
  // the audience seen from behind: seat backs, then heads and shoulders in the colors of the real viewers
  const viewers = e.npcs.filter((n) => n.kind === 'viewer')
  const back = (x: number, y: number, w: number) => {
    block(ctx, x - w / 2, y, w, 90, 8, '#34102a')
    ctx.fillStyle = '#4d1a3c'
    ctx.fillRect(x - w / 2 + 6, y + 6, w - 12, 5)
  }
  const head = (x: number, y: number, hair: string, shirt: string, wide: number) => {
    block(ctx, x - wide * 0.9, y + 26, wide * 1.8, 34, 8, shade(shirt, -0.62))
    block(ctx, x - wide / 2, y - 6, wide, wide * 1.05, 6, shade(hair, -0.55))
    ctx.fillStyle = 'rgba(255,255,255,0.10)'
    ctx.fillRect(x - wide / 2 + 3, y - 3, wide - 6, 4)
  }
  const rowA = viewers.slice(0, 8)
  const rowB = viewers.slice(8)
  rowA.forEach((v, i) => {
    const x = 72 + i * 116 + (i % 2) * 8
    back(x, 500, 92)
    head(x, 486 + (i % 3) * 3, v.c.hairStyle === 'bald' ? v.c.skin : v.c.hairColor, v.c.shirt, 24)
  })
  rowB.forEach((v, i) => {
    const x = 130 + i * 136
    back(x, 548, 108)
    head(x, 538 + (i % 2) * 4, v.c.hairStyle === 'bald' ? v.c.skin : v.c.hairColor, v.c.shirt, 28)
  })
  // the player's own head, bottom center
  back(480, 548, 108)
  head(480, 534, e.look.accent, e.look.primary, 28)
  // light from the screen on the audience
  ctx.fillStyle = `rgba(130,170,255,${0.07 + Math.sin(t * 5) * 0.03})`
  ctx.fillRect(0, 420, VIEW_W, VIEW_H - 420)
}

function renderRoom(e: HubEngine) {
  const ctx = e.ctx
  const t = e.clock
  const p = e.p
  ctx.save()
  drawRoomBackdrop(ctx, t, e.watching)

  const viewerAt = new Map<number, (typeof e.npcs)[number]>()
  for (const n of e.npcs) if (n.kind === 'viewer' && n.seat !== undefined) viewerAt.set(n.seat, n)
  const tags: { x: number; y: number; name: string }[] = []
  const items: { y: number; draw: () => void }[] = []
  const people: { x: number; y: number; name: string }[] = []
  const sitting = new Map<number, NonNullable<typeof e.net>['remotes'] extends Map<number, infer R> ? R : never>()
  if (e.net) for (const r of e.net.remotes.values()) if (r.scene === 'cinema' && r.seat !== null) sitting.set(r.seat, r)

  SEATS.forEach((s, i) => {
    items.push({
      y: s.y,
      draw: () => {
        seatBack(ctx, s)
        const v = viewerAt.get(i)
        if (v) {
          // viewers lean back, watch the screen and now and then reach for popcorn
          drawCitizen(ctx, v.x, v.y, v.c, t * 1.4 + v.phase, 0.95, citizenPose(v, t))
          tags.push({ x: v.x, y: v.y - (64 * 0.95 * v.c.height + 11), name: v.c.name })
        } else if (sitting.has(i)) {
          drawRemote(ctx, sitting.get(i)!, s.x, s.y - 6, t, people)
        } else if (e.seat === i) {
          drawHeroPlayer(ctx, e.look, s.x, s.y - 6, 0, 0, e.emote ? { kind: e.emote.kind === 'drink' ? 'drink' : e.emote.kind === 'cheer' ? 'cheer' : e.emote.kind === 'dance' ? 'dance' : 'wave', t: e.emote.t } : undefined, t)
        }
        seatFront(ctx, s)
      },
    })
  })
  const clerk = e.npcs.find((n) => n.kind === 'clerk')
  if (clerk) {
    items.push({
      y: clerk.y,
      draw: () => {
        drawCitizen(ctx, clerk.x, clerk.y, clerk.c, t * 1.6 + clerk.phase, 0.95, citizenPose(clerk, t))
        tags.push({ x: clerk.x, y: clerk.y - (64 * 0.95 * clerk.c.height + 11), name: clerk.c.name })
      },
    })
  }
  if (e.net) {
    for (const r of e.net.remotes.values()) {
      if (r.scene !== 'cinema' || r.seat !== null) continue
      items.push({ y: r.y, draw: () => drawRemote(ctx, r, r.x, r.y, t, people) })
    }
  }
  items.push({ y: 538, draw: () => drawPopcorn(ctx, t) })
  if (e.seat === null) {
    const em = e.emote
    items.push({
      y: p.y,
      draw: () => {
        let pose: { kind: 'wave' | 'cheer' | 'dance' | 'drink'; t: number } | undefined
        let step = p.step
        let hop = 0
        if (em) {
          const k = em.kind
          pose = { kind: k === 'hi' || k === 'wave' ? 'wave' : k, t: em.t }
          if (k === 'dance') { step = em.t * 9; hop = Math.abs(Math.sin(em.t * 8)) * 3 }
          else if (k === 'cheer') { step = em.t * 12; hop = Math.abs(Math.sin(em.t * 9)) * 14 }
          else step = 0
        } else if (!e.isMoving) step = 0
        drawHeroPlayer(ctx, e.look, p.x, p.y, hop, step, pose, t)
      },
    })
  }
  items.sort((a, b) => a.y - b.y).forEach((i) => i.draw())
  for (const tg of tags) drawCitizenTag(ctx, tg.x, tg.y, tg.name, 1)
  drawRemoteTags(ctx, people)

  // the player's own name, always visible, plus the E hint for whatever is in reach
  const seatedAt = e.seat !== null ? SEATS[e.seat] : null
  const px = seatedAt ? seatedAt.x : p.x
  const py = seatedAt ? seatedAt.y - 6 : p.y
  const myName = e.look.character && e.look.character !== 'hero' ? lookName(e.look) : 'You'
  ctx.font = '700 12px "DM Sans", sans-serif'
  const pw = ctx.measureText(myName).width + 20
  ctx.fillStyle = '#ff4fd8'
  ctx.beginPath()
  ctx.roundRect(px - pw / 2, py - 108 + Math.sin(t * 4) * 2 - 12, pw, 24, 12)
  ctx.fill()
  drawNameTag(ctx, px, py - 108 + Math.sin(t * 4) * 2, myName)
  if (e.prompt) keyHint(ctx, e.prompt.x, e.prompt.y, t)
  const em = e.emote
  if (em?.kind === 'hi' && em.t < 1.7) bubble(ctx, px, py - 130, 'Hi!')
  if (em?.kind === 'cheer' && em.t < 1.5) bubble(ctx, px, py - 130, 'Woo!')
  if (em?.kind === 'drink' && em.t < 2) bubble(ctx, px, py - 130, 'Yum!')

  for (const s of e.sparks) {
    ctx.globalAlpha = Math.min(1, (s.life / s.max) * 1.6)
    ctx.fillStyle = s.color
    if (s.kind === 'note') {
      ctx.fillRect(s.x, s.y - 8, 3, 9)
      ctx.fillRect(s.x - 3, s.y, 6, 4)
    } else if (s.kind === 'bubble') {
      ctx.beginPath()
      ctx.arc(s.x, s.y, 3, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6)
    }
  }
  ctx.globalAlpha = 1
  if (e.stick) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(e.stick.ox, e.stick.oy, 50, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.beginPath()
    ctx.arc(e.stick.ox + e.stick.dx * 50, e.stick.oy + e.stick.dy * 50, 20, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
