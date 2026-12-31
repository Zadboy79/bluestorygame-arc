import { VIEW_H, VIEW_W } from '../layout'
import { drawNameTag, drawPlayer, drawTrail, lookName, type Pose } from '../characters'
import { drawRemote, drawRemoteTags } from './remoteDraw'
import { DJ_SPOT, FLOOR, HUB_H, HUB_W, RIVER_X } from './hubMap'
import { inHub } from './hubNpcs'
import { citizenPose, drawCitizen, drawCitizenTag } from './citizenArt'
import type { Look } from '../voxel'
import type { HubEngine } from './HubEngine'

type Ctx = CanvasRenderingContext2D

const MINI_R = 62
const MX = VIEW_W - 12 - MINI_R
const MY = 12 + MINI_R
const miniCache = new WeakMap<HubEngine, HTMLCanvasElement>()

const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export function bubble(ctx: Ctx, x: number, y: number, text: string) {
  ctx.font = '700 13px "DM Sans", sans-serif'
  const w = ctx.measureText(text).width + 16
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - 12, w, 22, 11)
  ctx.moveTo(x - 4, y + 10)
  ctx.lineTo(x, y + 16)
  ctx.lineTo(x + 4, y + 10)
  ctx.fill()
  ctx.fillStyle = '#2a1f5c'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y - 0.5)
}

function drawWater(ctx: Ctx, t: number, sy: number, vh: number) {
  ctx.fillStyle = 'rgba(160,210,255,0.28)'
  for (let y = Math.floor(sy / 34) * 34; y < sy + vh; y += 34) {
    const row = (y / 34) % 2
    for (let x = 0; x < 250; x += 52) {
      const o = Math.sin(t * 1.5 + y * 0.07 + x * 0.05)
      ctx.fillRect(x + row * 26 + o * 6, y + o * 2, 22, 3)
    }
    for (let x = RIVER_X + 6; x < RIVER_X + 100; x += 36) {
      const o = Math.sin(t * 1.7 + y * 0.09 + x * 0.04)
      ctx.fillRect(x + row * 12 + o * 4, y + o * 2, 16, 3)
    }
  }
}

function drawFloor(ctx: Ctx, e: HubEngine, t: number) {
  const cols = 10
  const rows = 7
  const tw = FLOOR.w / cols
  const th = FLOOR.h / rows
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const hue = (c * 34 + r * 28 + t * 70) % 360
      const light = 40 + 13 * Math.sin(t * 7 + c * 0.9 + r * 1.3) + e.floorBoost * 14 + e.djBoost * 18
      ctx.fillStyle = `hsla(${hue},90%,${light}%,${e.night ? 0.88 : 0.72})`
      ctx.fillRect(FLOOR.x + c * tw + 1, FLOOR.y + r * th + 1, tw - 2, th - 2)
    }
  }
}

function drawGlows(ctx: Ctx, e: HubEngine, t: number, sx: number, sy: number, vw: number, vh: number) {
  ctx.globalCompositeOperation = 'lighter'
  e.world.lights.forEach((l, i) => {
    if (l.x + l.r < sx || l.x - l.r > sx + vw || l.y + l.r < sy || l.y - l.r > sy + vh) return
    const fl = l.flicker ? 1 + l.flicker * Math.sin(t * 13 + i * 1.7) : 1
    const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r)
    g.addColorStop(0, hexA(l.color, 0.2 * fl))
    g.addColorStop(1, hexA(l.color, 0))
    ctx.fillStyle = g
    ctx.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2)
  })
  // sweeping disco spotlights
  const dc = e.discoClock
  const beams = 4 + Math.round(e.djBoost * 5)
  for (let k = 0; k < beams; k++) {
    const x = FLOOR.x + FLOOR.w / 2 + Math.cos(dc * 0.9 + k * 1.6) * 130
    const y = FLOOR.y + FLOOR.h / 2 + Math.sin(dc * 1.3 + k * 2.1) * 85
    const g = ctx.createRadialGradient(x, y, 0, x, y, 90 + e.djBoost * 20)
    const hue = (dc * 60 + k * 90) % 360
    g.addColorStop(0, `hsla(${hue},100%,60%,${0.22 + e.floorBoost * 0.2 + e.djBoost * 0.3})`)
    g.addColorStop(1, `hsla(${hue},100%,60%,0)`)
    ctx.fillStyle = g
    ctx.fillRect(x - 90, y - 90, 180, 180)
  }
  ctx.globalCompositeOperation = 'source-over'
}

/** The player, with a bright pulsing ring and a white outline so they are easy to find in a crowd. */
export function drawHeroPlayer(ctx: Ctx, look: Look, x: number, y: number, hop: number, step: number, pose: Pose | undefined, t: number) {
  const pulse = 0.5 + Math.sin(t * 4) * 0.5
  ctx.fillStyle = `rgba(255,79,216,${0.28 + pulse * 0.2})`
  ctx.beginPath()
  ctx.ellipse(x, y + 2, 30 + pulse * 3, 12 + pulse, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 2.5
  ctx.stroke()
  for (const [ox, oy] of [[-2.4, 0], [2.4, 0], [0, -2.4], [0, 2.4], [-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]]) {
    drawPlayer(ctx, x + ox, y + oy - hop, look, 0, step, 1, true, false, pose)
  }
  drawTrail(ctx, look, x, y, t)
  drawPlayer(ctx, x, y - hop, look, 0, step, 1, false, false, pose)
}

/** Big pink name tag above the player. Scales up when the camera is zoomed out. */
export function drawMyTag(ctx: Ctx, look: Look, x: number, y: number, zoom: number) {
  const myName = look.character && look.character !== 'hero' ? lookName(look) : 'You'
  const pk = 1.25 * Math.min(1.6, Math.max(1, 0.9 / zoom))
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(pk, pk)
  ctx.font = '700 12px "DM Sans", sans-serif'
  const pw = ctx.measureText(myName).width + 20
  ctx.fillStyle = '#ff4fd8'
  ctx.beginPath()
  ctx.roundRect(-pw / 2, -12, pw, 24, 12)
  ctx.fill()
  drawNameTag(ctx, 0, 0, myName)
  ctx.restore()
}

function drawMinimap(ctx: Ctx, e: HubEngine, vw: number, vh: number) {
  let base = miniCache.get(e)
  if (!base) {
    base = document.createElement('canvas')
    base.width = MINI_R * 4
    base.height = MINI_R * 4
    const b = base.getContext('2d')
    if (b) {
      b.scale(2, 2)
      b.beginPath()
      b.arc(MINI_R, MINI_R, MINI_R, 0, Math.PI * 2)
      b.clip()
      b.fillStyle = '#0e0a24'
      b.fillRect(0, 0, MINI_R * 2, MINI_R * 2)
      const s = (MINI_R * 2 - 8) / HUB_W
      b.drawImage(e.ground, 0, 0, HUB_W, HUB_H, 4, MINI_R - (HUB_H * s) / 2, HUB_W * s, HUB_H * s)
      for (const m of e.world.marks) {
        b.fillStyle = m.color
        b.fillRect(4 + m.x * s - 3, MINI_R - (HUB_H * s) / 2 + m.y * s - 3, 6, 6)
      }
    }
    miniCache.set(e, base)
  }
  ctx.fillStyle = 'rgba(14,10,36,0.6)'
  ctx.beginPath()
  ctx.arc(MX, MY, MINI_R + 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.drawImage(base, MX - MINI_R, MY - MINI_R, MINI_R * 2, MINI_R * 2)
  const s = (MINI_R * 2 - 8) / HUB_W
  const ox = MX - MINI_R + 4
  const oy = MY - (HUB_H * s) / 2
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'
  ctx.lineWidth = 1.2
  ctx.strokeRect(ox + e.cam.x * s, oy + e.cam.y * s, vw * s, vh * s)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(ox + e.p.x * s, oy + e.p.y * s, 4.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ff4fd8'
  ctx.beginPath()
  ctx.arc(ox + e.p.x * s, oy + e.p.y * s, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#7ef1ff'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(MX, MY, MINI_R + 3, 0, Math.PI * 2)
  ctx.stroke()
}

/** A floating label over the DJ booth. */
function djPill(ctx: Ctx, x: number, y: number, text: string, color: string, scale: number, t: number) {
  ctx.save()
  ctx.translate(x, y + Math.sin(t * 3) * 2)
  ctx.scale(scale, scale)
  ctx.font = '700 13px "DM Sans", sans-serif'
  const w = ctx.measureText(text).width + 22
  ctx.fillStyle = 'rgba(10,6,36,0.88)'
  ctx.beginPath()
  ctx.roundRect(-w / 2, -13, w, 26, 13)
  ctx.fill()
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, 0.5)
  ctx.restore()
}

export function renderHub(e: HubEngine) {
  const ctx = e.ctx
  const t = e.clock
  const z = e.zoom
  const vw = VIEW_W / z
  const vh = VIEW_H / z
  const sx = Math.max(0, Math.min(HUB_W - vw, e.cam.x))
  const sy = Math.max(0, Math.min(HUB_H - vh, e.cam.y))
  ctx.drawImage(e.ground, sx, sy, vw, vh, 0, 0, VIEW_W, VIEW_H)
  ctx.save()
  ctx.scale(z, z)
  ctx.translate(-sx, -sy)
  drawWater(ctx, t, sy, vh)
  drawFloor(ctx, e, e.discoClock)

  const vis = (x: number, y: number, pad = 140) => x > sx - pad && x < sx + vw + pad && y > sy - 20 && y < sy + vh + pad + 160
  const items: { y: number; draw: () => void }[] = []
  for (const pr of e.world.props) if (vis(pr.x, pr.y, 200)) items.push({ y: pr.y, draw: () => pr.draw(ctx, t) })
  const tags: { x: number; y: number; name: string }[] = []
  for (const n of e.npcs) {
    if (!inHub(n) || !vis(n.x, n.y, 60)) continue
    items.push({
      y: n.y,
      draw: () => {
        const dancing = n.c.idle === 'dance' && !(n.react > 0 && n.reactKind)
        // in DJ Mode the disco runs on a faster clock and the dancers cycle through more moves
        const tt = dancing ? e.discoClock : t
        const step = dancing ? tt * 9 + n.phase : n.c.idle === 'walk' && n.moving ? t * 8 + n.phase : t * 1.6 + n.phase
        const ds = dancing && e.djBoost > 0.5 ? (n.c.danceStyle + Math.floor(e.discoClock / 2.2 + n.phase)) % 4 : n.c.danceStyle
        const amp = ds === 3 ? 6 : ds === 1 ? 4 : 3
        const hop = dancing ? Math.abs(Math.sin(tt * (ds === 2 ? 5 : 8) + n.phase)) * (amp + e.djBoost * 3) : n.reactKind === 'cheer' ? Math.abs(Math.sin(t * 9)) * 8 : 0
        // some dance moves sway the whole body
        const sway = dancing && ds % 2 === 0 ? Math.sin(tt * 4 + n.phase) * (ds === 2 ? 0.14 : 0.07) : 0
        ctx.save()
        ctx.translate(n.x, n.y)
        ctx.rotate(sway)
        ctx.translate(-n.x, -n.y)
        drawCitizen(ctx, n.x, n.y - hop, n.c, step, 0.92, dancing ? { kind: 'dance', t: tt + n.phase, style: ds } : citizenPose(n, t))
        ctx.restore()
        if (n.react > 1.3 && n.reactKind === 'hi') bubble(ctx, n.x, n.y - 82, 'Hi!')
        // zoomed out, only people near the player get a tag so the crowd stays readable
        if (z >= 0.8 || Math.hypot(n.x - e.p.x, n.y - e.p.y) < 320) tags.push({ x: n.x, y: n.y - hop - (64 * 0.92 * n.c.height + 11), name: n.c.name })
      },
    })
  }
  const people: { x: number; y: number; name: string }[] = []
  if (e.net) {
    for (const r of e.net.remotes.values()) {
      if (r.scene !== 'hub' || !vis(r.x, r.y, 60)) continue
      items.push({ y: r.y, draw: () => drawRemote(ctx, r, r.x, r.y, t, people) })
    }
  }
  const p = e.p
  const em = e.emote
  items.push({
    y: p.y,
    draw: () => {
      let pose: Pose | undefined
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
  items.sort((a, b) => a.y - b.y).forEach((i) => i.draw())
  const tagScale = Math.min(1.5, Math.max(1, 0.85 / z))
  for (const tg of tags) drawCitizenTag(ctx, tg.x, tg.y, tg.name, tagScale)
  drawRemoteTags(ctx, people)
  // the DJ booth: a hint to click the DJ, or a badge while DJ Mode is on
  const djDist = Math.hypot(e.p.x - DJ_SPOT.x, e.p.y - DJ_SPOT.y)
  if (e.dj) djPill(ctx, DJ_SPOT.x, DJ_SPOT.y - 118, 'DJ MODE ON', '#ff4fd8', tagScale, t)
  else if (djDist < 520) djPill(ctx, DJ_SPOT.x, DJ_SPOT.y - 118, 'Click the DJ to turn the music up!', '#38bdf8', tagScale, t)

  // marker and name above the player, plus emote speech bubbles
  const bob = Math.sin(t * 4) * 2
  ctx.fillStyle = '#ff4fd8'
  ctx.beginPath()
  ctx.moveTo(p.x - 6, p.y - 98 + bob)
  ctx.lineTo(p.x + 6, p.y - 98 + bob)
  ctx.lineTo(p.x, p.y - 90 + bob)
  ctx.fill()
  drawMyTag(ctx, e.look, p.x, p.y - 108 + bob, z)
  if (em?.kind === 'hi' && em.t < 1.7) bubble(ctx, p.x, p.y - 128, 'Hi!')
  if (em?.kind === 'cheer' && em.t < 1.5) bubble(ctx, p.x, p.y - 128, 'Woo!')
  if (em?.kind === 'drink' && em.t < 2) bubble(ctx, p.x, p.y - 128, 'Cheers!')

  for (const s of e.sparks) {
    ctx.globalAlpha = Math.min(1, (s.life / s.max) * 1.6)
    ctx.fillStyle = s.color
    if (s.kind === 'note') {
      ctx.fillRect(s.x, s.y - 8, 3, 9)
      ctx.fillRect(s.x - 3, s.y, 6, 4)
      ctx.fillRect(s.x, s.y - 9, 7, 2.5)
    } else if (s.kind === 'bubble') {
      ctx.beginPath()
      ctx.arc(s.x, s.y, 3, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6)
    }
  }
  ctx.globalAlpha = 1
  if (e.night) drawGlows(ctx, e, t, sx, sy, vw, vh)
  ctx.restore()

  if (!e.night) {
    ctx.fillStyle = 'rgba(255,240,200,0.5)'
    ctx.fillRect(0, 0, VIEW_W, VIEW_H)
  }
  drawMinimap(ctx, e, vw, vh)
  e.mini?.draw(ctx, e.pointer)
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
}
