import {
  AVENUE_HW, CX, CY, ELL_A, ELL_B, HOUSE_DEPTH, HOUSE_W, ROAD_H, VIEW_H, VIEW_W, WALK_A, connectors, houseSlots, spawnPoints, streets,
} from './layout'
import { shade } from './voxel'
import type { Zone } from './zones'
import type { Engine } from './engine'

type Ctx = CanvasRenderingContext2D

/** Radius of the round minimap in the corner of the game view. */
export const MINI_R = 86
const MX = VIEW_W - 14 - MINI_R
const MY = VIEW_H - 14 - MINI_R
const SX = (MINI_R - 5) / ELL_A
const SY = (MINI_R - 5) / ELL_B
const px = (x: number) => MINI_R + (x - CX) * SX
const py = (y: number) => MINI_R + (y - CY) * SY

const bases = new Map<number, HTMLCanvasElement>()

/** The static layout of a zone drawn once: oval town, streets, alleys and houses. */
function buildBase(zone: Zone): HTMLCanvasElement {
  const scale = 2
  const c = document.createElement('canvas')
  c.width = MINI_R * 2 * scale
  c.height = MINI_R * 2 * scale
  const ctx = c.getContext('2d')
  if (!ctx) return c
  ctx.scale(scale, scale)
  const t = zone.theme
  ctx.fillStyle = shade(t.hedge, -0.5)
  ctx.fillRect(0, 0, MINI_R * 2, MINI_R * 2)
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(MINI_R, MINI_R, ELL_A * SX, ELL_B * SY, 0, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = t.grass[0]
  ctx.fillRect(0, 0, MINI_R * 2, MINI_R * 2)
  for (const cn of connectors) {
    ctx.fillStyle = cn.k === 0 ? t.road : t.alley
    const w = (cn.k === 0 ? AVENUE_HW : cn.hw) * 2 * SX
    ctx.fillRect(px(cn.x) - w / 2, 0, w, MINI_R * 2)
  }
  for (const st of streets) {
    ctx.fillStyle = t.sidewalk
    ctx.fillRect(0, py(st.y0 - 36), MINI_R * 2, (ROAD_H + 72) * SY)
    ctx.fillStyle = t.road
    ctx.fillRect(0, py(st.y0), MINI_R * 2, ROAD_H * SY)
  }
  ctx.fillStyle = t.road
  ctx.fillRect(px(CX) - AVENUE_HW * SX, 0, AVENUE_HW * 2 * SX, MINI_R * 2)
  for (const h of houseSlots) {
    ctx.fillStyle = t.houses[h.id % t.houses.length].roof
    ctx.fillRect(px(h.x), py(h.y0), HOUSE_W * SX, HOUSE_DEPTH * SY)
  }
  ctx.restore()
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(MINI_R, MINI_R, ELL_A * SX, ELL_B * SY, 0, 0, Math.PI * 2)
  ctx.stroke()
  return c
}

export function drawMinimap(ctx: Ctx, e: Engine) {
  let base = bases.get(e.zone.index)
  if (!base) {
    base = buildBase(e.zone)
    bases.set(e.zone.index, base)
  }
  const t = e.clock
  ctx.save()
  ctx.translate(MX - MINI_R, MY - MINI_R)
  // soft backdrop and clip to a circle
  ctx.shadowColor = 'rgba(18,45,69,0.35)'
  ctx.shadowBlur = 12
  ctx.fillStyle = 'rgba(13,27,47,0.85)'
  ctx.beginPath()
  ctx.arc(MINI_R, MINI_R, MINI_R, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.beginPath()
  ctx.arc(MINI_R, MINI_R, MINI_R - 1, 0, Math.PI * 2)
  ctx.clip()
  ctx.drawImage(base, 0, 0, MINI_R * 2, MINI_R * 2)

  // streets where the next wave arrives
  if (e.mode === 'playing' && !e.transition && (e.spawned < e.toSpawn || e.banner.t > 0) && e.inter <= 0) {
    ctx.fillStyle = `rgba(255,45,85,${0.55 + Math.sin(t * 8) * 0.35})`
    for (const sp of spawnPoints) {
      if (e.dirs.includes(sp.dir)) ctx.fillRect(px(sp.x) - 2.5, py(sp.y) - 2.5, 5, 5)
    }
  }
  // zone exits
  ctx.fillStyle = '#ffd23f'
  if (e.exitOpen('left')) ctx.fillRect(px(CX - WALK_A) + 1, py(CY) - 3, 3, 6)
  if (e.exitOpen('right')) ctx.fillRect(px(CX + WALK_A) - 4, py(CY) - 3, 3, 6)

  // what the camera can see
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 1
  ctx.strokeRect(px(e.cam.x), py(e.cam.y), VIEW_W * SX, VIEW_H * SY)

  for (const z of e.zombies) {
    ctx.fillStyle = z.kind === 'brute' ? '#ffd23f' : z.kind === 'shooter' ? '#c77dff' : '#ff2d55'
    const r = z.kind === 'brute' ? 2.6 : 1.9
    ctx.fillRect(px(z.x) - r, py(z.y) - r, r * 2, r * 2)
  }
  ctx.fillStyle = '#2f80ff'
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(px(e.p.x), py(e.p.y), 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.translate(MX - MINI_R, MY - MINI_R)
  ctx.strokeStyle = e.zone.theme.accent
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(MINI_R, MINI_R, MINI_R - 1, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.font = '700 10px "DM Sans", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('N', MINI_R, 9)
  ctx.restore()
}
