import { VIEW_H, VIEW_W } from './layout'
import { drawHero, drawZombie, bulletColor, shade } from './voxel'
import { drawNameTag, drawPlayer, drawTrail, lookName } from './characters'
import { ZONE_NAMES, hasExit, zoneBackground, type Zone } from './zones'
import { drawAtmosphere, drawExitHints, drawHeart, drawHud, drawOffscreenMarkers, drawSpawnMarkers } from './overlay'
import { drawMinimap } from './radar'
import { drawItemIcon } from './foodIcons'
import { MAX_HP, MAX_SAFETY, UNLOCK_WAVES, type Engine } from './engine'

type Ctx = CanvasRenderingContext2D

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)

const visible = (e: Engine, x: number, y: number, pad = 140) =>
  x > e.cam.x - pad && x < e.cam.x + VIEW_W + pad && y > e.cam.y - 40 && y < e.cam.y + VIEW_H + pad + 60

function drawScene(e: Engine, zone: Zone) {
  const ctx = e.ctx
  const t = e.clock
  const { cam } = e
  ctx.drawImage(zoneBackground(zone), cam.x, cam.y, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H)
  ctx.save()
  ctx.translate(-cam.x, -cam.y)

  for (const h of e.hearts) {
    if (visible(e, h.x, h.y)) drawHeart(ctx, h.x, h.y - 10 - Math.abs(Math.sin(h.t * 4)) * 6, 12, h.t > 7 && Math.floor(h.t * 8) % 2 === 0 ? 0.35 : 1)
  }
  for (const d of e.drops) {
    if (!visible(e, d.x, d.y)) continue
    const blink = d.t > 7 && Math.floor(d.t * 8) % 2 === 0
    const bob = Math.sin(d.t * 5) * 4
    ctx.globalAlpha = blink ? 0.35 : 1
    ctx.fillStyle = 'rgba(255,240,160,0.35)'
    ctx.beginPath()
    ctx.ellipse(d.x, d.y, 20 + Math.sin(d.t * 6) * 2, 9, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#fff6c2'
    ctx.lineWidth = 2
    ctx.stroke()
    drawItemIcon(ctx, d.kind, d.x, d.y - 16 + bob, d.kind === 'star' ? 30 : 26)
    ctx.globalAlpha = 1
  }
  if (e.mode === 'playing' && !e.transition && (e.spawned < e.toSpawn || e.banner.t > 0) && e.inter <= 0) drawSpawnMarkers(ctx, e.dirs, t)

  const items: { y: number; draw: () => void }[] = []
  for (const pr of zone.props) if (visible(e, pr.x, pr.y, 150)) items.push({ y: pr.y, draw: () => pr.draw(ctx, t) })
  for (const n of e.npcs[zone.index]) {
    if (visible(e, n.x, n.y)) items.push({ y: n.y, draw: () => drawHero(ctx, n.x, n.y, n.look, 0, t * (n.patrol ? 7 : 2.4) + n.phase, 0.86) })
  }
  for (const z of e.zombies) {
    if (visible(e, z.x, z.y)) items.push({ y: z.y, draw: () => drawZombie(ctx, z.x, z.y, z.step, z.kind, z.hurt > 0, z.hue) })
  }
  const p = e.p
  items.push({
    y: p.y,
    draw: () => {
      if (p.invuln > 0 && Math.floor(p.invuln * 14) % 2 === 0 && p.hp > 0 && !e.transition) ctx.globalAlpha = 0.55
      drawTrail(ctx, e.look, p.x, p.y, t)
      drawPlayer(ctx, p.x, p.y, e.look, p.aim, e.mode === 'title' ? t * 2.2 : p.step, 1, p.flash > 0)
      ctx.globalAlpha = 1
    },
  })
  items.sort((a, b) => a.y - b.y).forEach((i) => i.draw())
  if (e.look.character && e.look.character !== 'hero') drawNameTag(ctx, p.x, p.y - 92 + Math.sin(e.clock * 3) * 1.5, lookName(e.look))
  if (e.mode === 'playing' && !e.transition) drawPlayerBars(e, ctx)
  drawShots(e, ctx)
  drawEnemyFire(e, ctx)
  drawFloaters(e, ctx)
  if (e.mode === 'playing' && !e.transition) {
    drawExitHints(
      ctx,
      {
        leftName: hasExit(e.zoneIdx, 'left') ? ZONE_NAMES[e.zoneIdx - 1] : null,
        rightName: hasExit(e.zoneIdx, 'right') ? ZONE_NAMES[e.zoneIdx + 1] : null,
        rightLocked: !e.exitOpen('right'),
        wavesNeeded: Math.max(0, UNLOCK_WAVES - e.cleared[e.zoneIdx]),
      },
      t,
      zone.theme.accent,
    )
  }
  ctx.restore()
  drawAtmosphere(ctx, zone.theme.atmosphere, t)
}

/** A red HP bar above the player, and a blue ring while a shield is up. */
function drawPlayerBars(e: Engine, ctx: Ctx) {
  const p = e.p
  const w = 46
  const x = p.x - w / 2
  const y = p.y - 78
  const k = Math.max(0, Math.min(1, p.hp / MAX_HP))
  ctx.fillStyle = 'rgba(18,45,69,0.75)'
  ctx.fillRect(x - 2, y - 2, w + 4, 9)
  ctx.fillStyle = k > 0.3 ? '#e63946' : '#ff2d55'
  ctx.fillRect(x, y, w * k, 5)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(x, y, w * k, 2)
  if (e.shieldHits > 0) {
    ctx.strokeStyle = `rgba(126,192,255,${0.5 + Math.sin(e.clock * 8) * 0.2})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.ellipse(p.x, p.y - 26, 26, 38, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
}

/** Slow goo balls from shooter zombies and the boss, and a warning mark just before one fires. */
function drawEnemyFire(e: Engine, ctx: Ctx) {
  for (const s of e.enemyShots) {
    if (!visible(e, s.x, s.y, 40)) continue
    const r = s.big ? 10 : 7
    const spin = e.clock * 6 + s.x * 0.02
    ctx.fillStyle = s.big ? '#ff7a2f' : '#8cff4a'
    for (let i = 0; i < 8; i++) {
      const a = spin + (i * Math.PI) / 4
      ctx.save()
      ctx.translate(s.x, s.y)
      ctx.rotate(a)
      ctx.fillRect(r - 2, -1.6, 5, 3.2)
      ctx.restore()
    }
    ctx.beginPath()
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = s.big ? '#ffd0a0' : '#d6ffa8'
    ctx.fillRect(s.x - 3, s.y - 3, 3, 3)
  }
  for (const z of e.zombies) {
    if (!z.warn || !visible(e, z.x, z.y)) continue
    const top = z.y - (z.boss ? 126 : 66) + Math.sin(e.clock * 18) * 2
    ctx.fillStyle = '#ffd23f'
    ctx.beginPath()
    ctx.moveTo(z.x, top - 14)
    ctx.lineTo(z.x + 12, top + 6)
    ctx.lineTo(z.x - 12, top + 6)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#7a1020'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = '#7a1020'
    ctx.font = '800 13px "Space Grotesk", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('!', z.x, top - 1)
  }
}

function drawFloaters(e: Engine, ctx: Ctx) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (const f of e.floaters) {
    if (!visible(e, f.x, f.y, 80)) continue
    const k = f.t / 1.4
    ctx.globalAlpha = Math.min(1, (1 - k) * 2.2)
    ctx.font = `700 ${f.text.length > 14 ? 16 : 19}px "Space Grotesk", sans-serif`
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(18,45,69,0.85)'
    const y = f.y - k * 46
    ctx.strokeText(f.text, f.x, y)
    ctx.fillStyle = f.color
    ctx.fillText(f.text, f.x, y)
  }
  ctx.globalAlpha = 1
}

function drawShots(e: Engine, ctx: Ctx) {
  const p = e.p
  for (const b of e.bullets) {
    if (b.power) {
      ctx.fillStyle = 'rgba(255,210,63,0.35)'
      ctx.fillRect(b.x - b.vx * 0.03 - 6, b.y - b.vy * 0.03 - 6, 12, 12)
      ctx.fillStyle = '#ffb300'
      ctx.fillRect(b.x - 6, b.y - 6, 12, 12)
      ctx.fillStyle = '#fff6c2'
      ctx.fillRect(b.x - 3, b.y - 3, 6, 6)
      continue
    }
    const neon = e.look.bullets === 'neon' ? `hsl(${(e.clock * 420 + b.x * 0.6) % 360} 100% 62%)` : null
    ctx.fillStyle = neon ?? shade(bulletColor(e.look), -0.2)
    ctx.fillRect(b.x - 4, b.y - 4, 9, 9)
    ctx.fillStyle = neon ?? bulletColor(e.look)
    ctx.fillRect(b.x - 3, b.y - 3, 6, 6)
    ctx.fillStyle = '#fff'
    ctx.fillRect(b.x - 1, b.y - 1, 2, 2)
  }
  if (e.muzzle > 0) {
    ctx.fillStyle = '#fff6c2'
    ctx.beginPath()
    ctx.arc(p.x + Math.cos(p.aim) * 30, p.y - 22 + Math.sin(p.aim) * 30, 9, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const s of e.sparks) {
    ctx.globalAlpha = Math.min(1, s.life * 3)
    ctx.fillStyle = s.color
    ctx.fillRect(s.x, s.y, s.size, s.size)
  }
  ctx.globalAlpha = 1
}

/** A circular iris that closes on the hero, swaps the zone in the dark, then opens again. */
function drawIris(e: Engine, ctx: Ctx, t: number, toName: string) {
  const k = t < 0.5 ? ease(t / 0.5) : ease(1 - (t - 0.5) / 0.5)
  const radius = 1100 * (1 - k)
  const sx = e.p.x - e.cam.x
  const sy = e.p.y - e.cam.y - 20
  ctx.fillStyle = '#0d1b2f'
  ctx.beginPath()
  ctx.rect(0, 0, VIEW_W, VIEW_H)
  ctx.arc(sx, sy, Math.max(0, radius), 0, Math.PI * 2)
  ctx.fill('evenodd')
  if (k > 0.85) {
    ctx.globalAlpha = Math.min(1, (k - 0.85) / 0.15)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 40px "Space Grotesk", sans-serif'
    ctx.fillText(toName, VIEW_W / 2, VIEW_H / 2)
    ctx.globalAlpha = 1
  }
}

export function renderFrame(e: Engine) {
  const ctx = e.ctx
  const tr = e.transition
  ctx.save()
  if (e.shake > 0) ctx.translate((Math.random() - 0.5) * e.shake, (Math.random() - 0.5) * e.shake)
  drawScene(e, e.zone)
  if (e.mode === 'playing' && !tr && !e.paused) {
    drawOffscreenMarkers(ctx, e.dirs, e.cam, e.clock, (e.spawned < e.toSpawn || e.banner.t > 0) && e.inter <= 0)
  }
  if (tr) drawIris(e, ctx, tr.t, ZONE_NAMES[tr.swapped ? e.zoneIdx : tr.to])
  const { x, y } = e.mouse
  ctx.strokeStyle = '#122d45'
  ctx.lineWidth = 2
  ctx.strokeRect(x - 8, y - 8, 16, 16)
  ctx.fillStyle = e.look.accent
  ctx.fillRect(x - 2, y - 2, 4, 4)
  ctx.restore()

  if (e.mode === 'title') return
  const left = e.zombies.length + Math.max(0, e.toSpawn - e.spawned)
  const status = tr ? 'Travelling...' : e.inter > 0 ? `Next wave in ${Math.ceil(e.inter)}s` : `Wave ${e.wave} · ${left} left`
  drawHud(ctx, {
    score: e.score,
    zoneName: e.zone.name,
    zoneAccent: e.zone.theme.accent,
    status,
    hp: e.p.hp,
    maxHp: MAX_HP,
    safety: e.safety,
    maxSafety: MAX_SAFETY,
    cleared: e.cleared.reduce((a, b) => a + b, 0),
    banner: e.banner,
    paused: e.paused && e.mode === 'playing',
    stick: e.stick,
    chips: e.buffChips(),
    invChips: e.inventoryChips(),
    raid: e.raidHud(),
    boss: e.boss?.boss ? { name: e.boss.boss.name, hp: e.boss.hp, max: e.boss.boss.maxHp } : null,
  })
  drawMinimap(ctx, e)
}

