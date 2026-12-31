import { drawItemIcon } from './foodIcons'
import { CY, EXIT_LEFT_X, EXIT_RIGHT_X, VIEW_H as H, VIEW_W as W, spawnPoints, type Dir } from './layout'
import type { Atmosphere } from './propArt'

type Ctx = CanvasRenderingContext2D

export function drawHeart(ctx: Ctx, x: number, y: number, s: number, alpha = 1) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = '#ff5d7a'
  const u = s / 4
  const rows = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000']
  rows.forEach((row, ry) => {
    for (let cx = 0; cx < row.length; cx++) if (row[cx] === '1') ctx.fillRect(x - (row.length * u) / 2 + cx * u, y + ry * u - s / 2, u, u)
  })
  ctx.globalAlpha = 1
}

/** Light, tint and particles that give each zone its own time of day. */
export function drawAtmosphere(ctx: Ctx, atmos: Atmosphere, t: number) {
  if (atmos === 'sunny') {
    ctx.fillStyle = 'rgba(255,214,120,0.10)'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(255,255,255,0.07)'
    for (let i = 0; i < 3; i++) {
      const x = 160 + i * 300 + Math.sin(t * 0.4 + i) * 24
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 70, 0)
      ctx.lineTo(x + 250, H)
      ctx.lineTo(x + 140, H)
      ctx.fill()
    }
  } else if (atmos === 'dusk') {
    ctx.fillStyle = 'rgba(46,18,90,0.30)'
    ctx.fillRect(0, 0, W, H)
    const v = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 620)
    v.addColorStop(0, 'rgba(10,5,30,0)')
    v.addColorStop(1, 'rgba(10,5,30,0.5)')
    ctx.fillStyle = v
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(200,180,255,0.07)'
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.ellipse(((t * 12 + i * 260) % (W + 400)) - 200, 470 + i * 28, 200, 22, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    for (let i = 0; i < 22; i++) {
      const x = ((i * 137.5) % W) + Math.sin(t * 0.7 + i) * 16
      const y = ((i * 91.3) % H) + Math.cos(t * 0.6 + i * 2) * 14
      const a = 0.35 + Math.sin(t * 2.4 + i * 1.7) * 0.35
      ctx.fillStyle = `rgba(255,236,150,${Math.max(0, a)})`
      ctx.fillRect(x, y, 3, 3)
    }
  }
}

const ARROW: Record<Dir, number> = { west: 0, east: Math.PI, north: Math.PI / 2, south: -Math.PI / 2 }

function tri(ctx: Ctx, x: number, y: number, ang: number, size = 1) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.scale(size, size)
  ctx.beginPath()
  ctx.moveTo(14, 0)
  ctx.lineTo(-8, -11)
  ctx.lineTo(-8, 11)
  ctx.fill()
  ctx.restore()
}

/** Pulsing arrows (world space) at every road end and alley mouth the next wave comes from. */
export function drawSpawnMarkers(ctx: Ctx, dirs: Dir[], t: number) {
  ctx.fillStyle = `rgba(255,45,85,${0.55 + Math.sin(t * 8) * 0.35})`
  for (const sp of spawnPoints) if (dirs.includes(sp.dir)) tri(ctx, sp.x, sp.y, ARROW[sp.dir])
}

/** Edge-of-screen arrows (screen space) toward incoming spawn points that are out of view. */
export function drawOffscreenMarkers(ctx: Ctx, dirs: Dir[], cam: { x: number; y: number }, t: number, active: boolean) {
  if (!active) return
  const cx = W / 2
  const cy = H / 2
  const out = spawnPoints
    .filter((sp) => dirs.includes(sp.dir))
    .map((sp) => ({ dx: sp.x - cam.x - cx, dy: sp.y - cam.y - cy }))
    .filter((o) => Math.abs(o.dx) > cx + 20 || Math.abs(o.dy) > cy + 20)
    .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))
    .slice(0, 5)
  ctx.fillStyle = `rgba(255,45,85,${0.5 + Math.sin(t * 8) * 0.3})`
  for (const o of out) {
    const k = Math.min((cx - 24) / Math.abs(o.dx || 1), (cy - 24) / Math.abs(o.dy || 1))
    tri(ctx, cx + o.dx * k, cy + o.dy * k, Math.atan2(o.dy, o.dx), 0.8)
  }
}

export interface ExitHints {
  leftName: string | null
  rightName: string | null
  rightLocked: boolean
  wavesNeeded: number
}

function sign(ctx: Ctx, x: number, y: number, text: string, color: string, align: CanvasTextAlign) {
  ctx.font = '700 14px "DM Sans", sans-serif'
  const w = ctx.measureText(text).width + 22
  const bx = align === 'left' ? x : x - w
  ctx.fillStyle = 'rgba(18,45,69,0.82)'
  ctx.fillRect(bx, y - 15, w, 30)
  ctx.fillStyle = color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, bx + 11, y)
}

/** Arrows and signs (world space) at the ends of the main street: an open exit glows, a locked one explains itself. */
export function drawExitHints(ctx: Ctx, h: ExitHints, t: number, accent: string) {
  const pulse = 0.65 + Math.sin(t * 5) * 0.3
  const arrow = (x: number, dir: 1 | -1) => {
    ctx.fillStyle = accent
    ctx.globalAlpha = pulse
    ctx.beginPath()
    ctx.moveTo(x + dir * 22, CY)
    ctx.lineTo(x, CY - 14)
    ctx.lineTo(x, CY + 14)
    ctx.fill()
    ctx.globalAlpha = 1
  }
  if (h.leftName) {
    arrow(EXIT_LEFT_X + 24, -1)
    sign(ctx, EXIT_LEFT_X + 20, CY + 44, `\u2190 ${h.leftName}`, '#fff', 'left')
  }
  if (h.rightName) {
    if (h.rightLocked) {
      ctx.fillStyle = 'rgba(255,45,85,0.85)'
      for (let y = CY - 66; y < CY + 66; y += 22) ctx.fillRect(EXIT_RIGHT_X + 4, y, 10, 12)
      sign(ctx, EXIT_RIGHT_X - 8, CY + 44, `Clear ${h.wavesNeeded} waves to open`, '#ffd23f', 'right')
    } else {
      arrow(EXIT_RIGHT_X - 24, 1)
      sign(ctx, EXIT_RIGHT_X - 20, CY + 44, `${h.rightName} \u2192`, '#fff', 'right')
    }
  }
}

export interface HudChip { icon: string; label: string; sub?: string; dim?: boolean }
export interface HudBoss { name: string; hp: number; max: number }

export interface HudData {
  score: number
  zoneName: string
  zoneAccent: string
  status: string
  hp: number
  maxHp: number
  safety: number
  maxSafety: number
  cleared: number
  banner: { title: string; sub: string; t: number }
  paused: boolean
  stick: { ox: number; oy: number; dx: number; dy: number } | null
  chips: HudChip[]
  /** Items from the Shop, drawn along the bottom of the screen. */
  invChips: HudChip[]
  boss: HudBoss | null
  /** Boss Raid: who is fighting and the damage each did. */
  raid: { players: { name: string; damage: number }[] } | null
}

export function drawHud(ctx: Ctx, h: HudData) {
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,255,255,0.84)'
  ctx.fillRect(12, 10, 190, 36)
  ctx.fillRect(12, 50, 190, 26)
  ctx.fillRect(W / 2 - 110, 10, 220, 30)
  ctx.fillRect(W - 12 - 180, 10, 180, 66)
  ctx.fillStyle = h.zoneAccent
  ctx.fillRect(12, 50, 6, 26)
  ctx.fillStyle = '#122d45'
  ctx.textAlign = 'left'
  ctx.font = '700 22px "Space Grotesk", sans-serif'
  ctx.fillText(`Score ${h.score}`, 26, 29)
  ctx.font = '700 14px "DM Sans", sans-serif'
  ctx.fillText(h.zoneName, 28, 64)
  ctx.textAlign = 'center'
  ctx.font = '600 15px "DM Sans", sans-serif'
  ctx.fillText(h.status, W / 2, 26)
  // HP out of 100
  const hpK = Math.max(0, Math.min(1, h.hp / h.maxHp))
  ctx.fillStyle = 'rgba(18,45,69,0.2)'
  ctx.fillRect(W - 176, 16, 164, 17)
  ctx.fillStyle = hpK > 0.3 ? '#e63946' : '#ff2d55'
  ctx.fillRect(W - 176, 16, 164 * hpK, 17)
  ctx.fillStyle = 'rgba(255,255,255,0.3)'
  ctx.fillRect(W - 176, 16, 164 * hpK, 5)
  ctx.font = '800 12px "Space Grotesk", sans-serif'
  ctx.textAlign = 'left'
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(18,45,69,0.7)'
  ctx.strokeText(`HP ${Math.ceil(h.hp)}/${h.maxHp}`, W - 170, 25)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(`HP ${Math.ceil(h.hp)}/${h.maxHp}`, W - 170, 25)
  ctx.fillStyle = 'rgba(18,45,69,0.18)'
  ctx.fillRect(W - 176, 46, 164, 8)
  ctx.fillStyle = h.safety <= 3 ? '#ff2d55' : '#2f80ff'
  ctx.fillRect(W - 176, 46, (164 * h.safety) / h.maxSafety, 8)
  ctx.fillStyle = '#122d45'
  ctx.textAlign = 'left'
  ctx.font = '600 11px "DM Sans", sans-serif'
  ctx.fillText(`Street safety ${h.safety}/${h.maxSafety} · cleared ${h.cleared}`, W - 176, 66)

  drawChips(ctx, h.chips)
  drawInventoryBar(ctx, h.invChips)
  if (h.boss) drawBossBar(ctx, h.boss)
  if (h.raid) {
    // Boss Raid: the players sharing this boss and the damage each has done
    const rows = h.raid.players.slice(0, 4)
    const top = 86
    ctx.fillStyle = 'rgba(20,10,50,0.82)'
    ctx.fillRect(W - 12 - 180, top, 180, 28 + rows.length * 22)
    ctx.fillStyle = '#ff7a8a'
    ctx.textAlign = 'left'
    ctx.font = '800 12px "DM Sans", sans-serif'
    ctx.fillText('BOSS RAID', W - 12 - 170, top + 14)
    ctx.font = '600 13px "DM Sans", sans-serif'
    rows.forEach((r, i) => {
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.fillText(`${i + 1}. ${r.name}`, W - 12 - 170, top + 36 + i * 22)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffe27a'
      ctx.fillText(String(r.damage), W - 12 - 10, top + 36 + i * 22)
    })
  }

  if (h.banner.t > 0) {
    ctx.globalAlpha = Math.min(1, h.banner.t)
    ctx.fillStyle = 'rgba(18,45,69,0.7)'
    ctx.fillRect(0, 232, W, 76)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.font = '700 34px "Space Grotesk", sans-serif'
    ctx.fillText(h.banner.title, W / 2, 258)
    ctx.font = '500 16px "DM Sans", sans-serif'
    ctx.fillText(h.banner.sub, W / 2, 290)
    ctx.globalAlpha = 1
  }
  if (h.paused) {
    ctx.fillStyle = 'rgba(18,45,69,0.55)'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.font = '700 40px "Space Grotesk", sans-serif'
    ctx.fillText('Paused', W / 2, H / 2 - 10)
    ctx.font = '500 16px "DM Sans", sans-serif'
    ctx.fillText('Click or press P to resume', W / 2, H / 2 + 28)
  }
  if (h.stick) {
    ctx.strokeStyle = 'rgba(18,45,69,0.4)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(h.stick.ox, h.stick.oy, 50, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(18,45,69,0.45)'
    ctx.beginPath()
    ctx.arc(h.stick.ox + h.stick.dx * 50, h.stick.oy + h.stick.dy * 50, 20, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Active and waiting food buffs, ammo, lives and the star, stacked under the zone label. */
function drawChips(ctx: Ctx, chips: HudChip[]) {
  const shown = chips.slice(0, 6)
  shown.forEach((c, i) => {
    const y = 84 + i * 30
    ctx.font = '600 12px "DM Sans", sans-serif'
    const sub = c.sub ? c.sub.toUpperCase() : ''
    const w = 36 + ctx.measureText(c.label).width + (sub ? ctx.measureText(sub).width + 12 : 0)
    ctx.globalAlpha = c.dim ? 0.7 : 1
    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    ctx.fillRect(12, y, w, 26)
    drawItemIcon(ctx, c.icon, 27, y + 13, 22)
    ctx.fillStyle = '#122d45'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(c.label, 44, y + 14)
    if (sub) {
      ctx.fillStyle = '#7a3fe0'
      ctx.font = '700 10px "DM Sans", sans-serif'
      ctx.fillText(sub, 52 + ctx.measureText(c.label).width + 2, y + 14)
    }
    ctx.globalAlpha = 1
  })
  if (chips.length > shown.length) {
    ctx.fillStyle = '#122d45'
    ctx.font = '700 12px "DM Sans", sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(`+${chips.length - shown.length} more`, 14, 84 + shown.length * 30 + 10)
  }
}

function drawBossBar(ctx: Ctx, b: HudBoss) {
  const x = W / 2 - 170
  const y = 46
  const k = Math.max(0, Math.min(1, b.hp / b.max))
  ctx.fillStyle = 'rgba(40,8,20,0.82)'
  ctx.fillRect(x - 4, y - 2, 348, 26)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(x, y + 2, 340, 18)
  ctx.fillStyle = k > 0.3 ? '#ff2d55' : '#ff8a1f'
  ctx.fillRect(x, y + 2, 340 * k, 18)
  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  ctx.fillRect(x, y + 2, 340 * k, 5)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 13px "Space Grotesk", sans-serif'
  ctx.fillText(`${b.name}  ${Math.max(0, Math.ceil(b.hp))}/${b.max}`, W / 2, y + 12)
}

/** The Shop items you own, as a row along the bottom: icon, how many, and the key that uses it. */
function drawInventoryBar(ctx: Ctx, chips: HudChip[]) {
  if (chips.length === 0) return
  ctx.font = '700 12px "DM Sans", sans-serif'
  const widths = chips.map((c) => 38 + ctx.measureText(c.label).width + (c.sub ? ctx.measureText(c.sub).width + 8 : 0))
  const total = widths.reduce((a, b) => a + b + 6, -6)
  let x = Math.max(60, (W - total) / 2 - 40)
  const y = H - 46
  chips.forEach((c, i) => {
    const w = widths[i]
    if (x + w > 772) return
    ctx.fillStyle = 'rgba(10,18,44,0.82)'
    ctx.fillRect(x, y, w, 30)
    ctx.strokeStyle = 'rgba(126,241,255,0.45)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(x, y, w, 30)
    drawItemIcon(ctx, c.icon, x + 16, y + 15, 24)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(c.label, x + 32, y + 16)
    if (c.sub) {
      ctx.fillStyle = c.sub.length === 1 ? '#ffe27a' : '#9fd0ff'
      ctx.font = '800 10px "DM Sans", sans-serif'
      ctx.fillText(c.sub.length === 1 ? `[${c.sub}]` : c.sub, x + 32 + ctx.measureText(c.label).width + 6, y + 16)
      ctx.font = '700 12px "DM Sans", sans-serif'
    }
    x += w + 6
  })
}
