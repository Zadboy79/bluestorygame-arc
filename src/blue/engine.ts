import { tracker } from './tournament/tracker'
import { RaidNet } from './raidNet'
import type { Look, ZombieKind } from './voxel'
import {
  CX, CY, EXIT_HALF, EXIT_LEFT_X, EXIT_RIGHT_X, START, VIEW_H, VIEW_W, WALK_A, WORLD_H, WORLD_W, clampToWalk, spawnPoint, type Dir,
} from './layout'
import { ZONE_COUNT, ZONE_NAMES, buildZones, hasExit, hitsSolid, resolve, type Zone } from './zones'
import { audio, sfx } from './audio'
import { renderFrame } from './render'
import { EMPTY_INVENTORY, type Inventory } from './shop/inventory'
import { BUFF_ICON, BUFF_LABEL, BUFF_VALUES, WAVE_BUFFS, type BuffKind, type BuyResult, type MenuItem } from './menu'

export { VIEW_H as H, VIEW_W as W }

export type Mode = 'title' | 'playing' | 'over'
export const UNLOCK_WAVES = 2
export const MAX_HP = 100
export const MAX_SAFETY = 16

export interface RunResult {
  score: number
  kills: number
  /** Waves cleared in each zone during this run. */
  cleared: number[]
  seconds: number
  reason: 'fell' | 'street'
}

export interface Snapshot {
  mode: Mode
  zone: number
  px: number
  py: number
  zombies: { x: number; y: number; kind: ZombieKind }[]
  wave: number
  dirs: Dir[]
  safety: number
  spawning: boolean
  unlocked: number
  cleared: number[]
}

export interface Bullet { x: number; y: number; vx: number; vy: number; life: number; power?: boolean; pierce?: number; hits?: Zombie[] }
export interface Zombie {
  x: number; y: number; hp: number; kind: ZombieKind; step: number; hurt: number
  speed: number; hue: number; mode: 'player' | 'house'; house: number
  stuck: number; side: number; sideT: number
  boss?: { name: string; maxHp: number }
  /** The shared Boss Raid boss: its HP comes from the game server. */
  raid?: boolean
  /** Seconds until a shooter zombie or boss fires its next projectile. */
  shootT?: number
  /** True just before it fires, so the player can dodge. */
  warn?: boolean
}
/** A slow projectile from a shooter zombie or boss. */
export type GameEvent = { type: 'kill' } | { type: 'wave'; info: { zone: number; wave: number; kills: number; seconds: number; scoreGained: number } }

export interface EnemyShot { x: number; y: number; vx: number; vy: number; life: number; big?: boolean }
export type DropKind = 'ammo' | 'coin' | 'safety' | 'star'
export interface Drop { x: number; y: number; kind: DropKind; t: number }
export interface Floater { x: number; y: number; text: string; color: string; t: number }
export interface Chip { icon: string; label: string; sub?: string; dim?: boolean }
export interface Heart { x: number; y: number; t: number }
export interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }
export interface Npc { x: number; y: number; look: Look; patrol?: [number, number]; dir: 1 | -1; speed: number; phase: number }
export interface Transition { to: number; dir: 1 | -1; t: number; swapped: boolean }

const FIRE_DELAY = 0.16
/** Damage from a zombie bite and from a projectile, out of 100 HP. */
const BITE_DMG = 10
const SHOT_DMG = 10
const SHOT_SPEED = 175
const SHOOT_EVERY = 3
const BOSS_SHOOT_EVERY = 3.5
/** Shooter zombies per wave: none in wave 1, then 2, 4 and 6 from wave 4. */
const shooterCount = (wave: number) => (wave < 2 ? 0 : wave === 2 ? 2 : wave === 3 ? 4 : 6)
/** Boss hit points are a multiple of a four-hit standard zombie: 5x, 8x, then 12x from wave 3. */
const BOSS_HP = [20, 32, 48]
const BOSS_SPEED = [34, 50, 72]
const DROP_LIFE = 10
const MAX_AMMO = 300
const DIR_SETS: Dir[][] = [
  ['west', 'east'],
  ['north', 'south'],
  ['west', 'east', 'north'],
  ['south', 'north', 'west'],
  ['west', 'east', 'north', 'south'],
]

const makeNpcs = (zones: Zone[]): Npc[][] =>
  zones.map((z) => z.npcs.map((n, i) => ({ x: n.x, y: n.y, look: n.look, patrol: n.patrol, dir: 1, speed: n.speed, phase: i * 1.3 })))

export class Engine {
  ctx: CanvasRenderingContext2D
  zones = buildZones()
  zoneIdx = 0
  npcs = makeNpcs(this.zones)
  mode: Mode = 'title'
  paused = false
  /** True while the wallet gate is up (no wallet, wrong network): nothing moves and no key or click is accepted. */
  locked = false
  /** True while the Hub overlay is open: the run is held exactly as it was. */
  hubOpen = false
  /** True from the moment a wave is cleared until the next wave starts (the Go to Hub prompt shows). */
  celebrating = false
  clock = 0
  keys = new Set<string>()
  mouse = { x: VIEW_W / 2, y: VIEW_H / 2, down: false, id: -1 }
  cam = { x: 0, y: 0 }
  stick: { id: number; ox: number; oy: number; dx: number; dy: number } | null = null
  look: Look

  p = { x: START.x, y: START.y, hp: MAX_HP, invuln: 0, step: 0, aim: 0, cd: 0, flash: 0 }
  bullets: Bullet[] = []
  zombies: Zombie[] = []
  hearts: Heart[] = []
  sparks: Spark[] = []
  score = 0
  kills = 0
  time = 0
  shake = 0
  muzzle = 0
  safety = MAX_SAFETY
  cleared = [0, 0, 0]
  unlocked = 0
  transition: Transition | null = null
  /** Power ammo: each shot with ammo left deals double damage and pierces one zombie. Normal shots stay unlimited. */
  ammo = 0
  extraLives = 0
  /** Seconds left of the star's double Score. */
  starT = 0
  /** Food bought in the Hub: starts with the next wave, lasts one wave. */
  pending: BuffKind[] = []
  active: BuffKind[] = []
  drops: Drop[] = []
  floaters: Floater[] = []
  bossSpawned = false
  bossWait = 0
  /** Projectiles flying at the player. */
  enemyShots: EnemyShot[] = []
  /** What the player bought in the Shop (set from outside; the engine uses it up during a run). */
  inv: Inventory = { ...EMPTY_INVENTORY }
  /** Called when a Shop item is used: item id (0 health, 1 ammo, 2 big ammo, 3 shield) and count. */
  onUse: ((id: number, n: number) => void) | null = null
  /** Hits the active shield can still block. */
  shieldHits = 0
  private shootersLeft = 0
  private autoCd = 0
  /** A Boss Raid in progress (weekends): the game server keeps the boss HP. */
  raid: { net: RaidNet; z: Zombie | null; pending: number; sendT: number; leaveT: number; announced: boolean } | null = null
  private waveKills = 0
  private waveT0 = 0
  private waveScore0 = 0
  /** The game reports kills and cleared waves here: the Tournament counts them (the game server checks them). */
  onGameEvent: ((e: GameEvent) => void) | null = null
  private stepT = 0
  private groanT = 3

  toSpawn = 0
  spawned = 0
  spawnTimer = 0
  inter = 0
  dirs: Dir[] = DIR_SETS[0]
  banner = { title: '', sub: '', t: 0 }

  private raf = 0
  private last = 0
  private running = false

  constructor(
    public canvas: HTMLCanvasElement,
    look: Look,
    private onMode: (mode: Mode, result?: RunResult) => void,
    private onProgress: (cleared: number[]) => void,
  ) {
    this.look = look
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = VIEW_W * dpr
    canvas.height = VIEW_H * dpr
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not supported in this browser')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.ctx = ctx
    this.resetTitle()
    this.snapCamera()
  }

  get zone(): Zone {
    return this.zones[this.zoneIdx]
  }
  get wave() {
    return this.cleared[this.zoneIdx] + 1
  }

  setLook(look: Look) {
    this.look = look
  }

  has(k: BuffKind) {
    return this.active.includes(k)
  }

  /** Score earned from kills, coins and clears: x2 with the star, +30% with dumplings. */
  gain(n: number) {
    return Math.round(n * (this.starT > 0 ? 2 : 1) * (this.has('score') ? BUFF_VALUES.score : 1))
  }

  float(x: number, y: number, text: string, color = '#ffffff') {
    this.floaters.push({ x, y, text, color, t: 0 })
  }

  get boss(): Zombie | undefined {
    return this.zombies.find((z) => z.boss)
  }

  /** Buy a Hub item with Score. Only works during a run; never touches tokens or rewards. */
  buy(item: MenuItem): BuyResult {
    const score = this.mode === 'playing' ? this.score : 0
    if (score < item.price) return { ok: false, msg: 'Not enough Score' }
    const k = item.buff
    if (WAVE_BUFFS.includes(k) && this.pending.includes(k)) return { ok: false, msg: 'Already ready for the next Wave' }
    if (k === 'safety' && this.safety >= MAX_SAFETY) return { ok: false, msg: 'Street safety is already full' }
    if (k === 'life' && this.extraLives >= BUFF_VALUES.maxLives) return { ok: false, msg: 'You already have the most extra lives' }
    this.score -= item.price
    if (k === 'safety') this.safety = Math.min(MAX_SAFETY, this.safety + 1)
    else if (k === 'ammo') this.ammo = Math.min(MAX_AMMO, this.ammo + BUFF_VALUES.ammo)
    else if (k === 'life') this.extraLives += 1
    else this.pending.push(k)
    sfx.coin()
    const msg = k === 'safety' ? 'Street safety +1' : k === 'ammo' ? `+${BUFF_VALUES.ammo} ammo` : k === 'life' ? '+1 extra life' : `${BUFF_LABEL[k]} ready for the next Wave`
    return { ok: true, msg }
  }

  /** Icons shown on the HUD: timers, ammo, lives, food active now and food waiting for the next wave. */
  buffChips(): Chip[] {
    const out: Chip[] = []
    if (this.starT > 0) out.push({ icon: 'star', label: `x2 Score ${Math.ceil(this.starT)}s` })
    if (this.ammo > 0) out.push({ icon: 'ammo', label: `Ammo ${this.ammo}` })
    if (this.extraLives > 0) out.push({ icon: 'life', label: `Life x${this.extraLives}` })
    for (const k of this.active) out.push({ icon: BUFF_ICON[k], label: BUFF_LABEL[k] })
    for (const k of this.pending) out.push({ icon: BUFF_ICON[k], label: BUFF_LABEL[k], sub: 'next', dim: true })
    return out
  }

  start() {
    this.attach()
    this.running = true
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.detach()
    audio.stopMusic()
  }

  snapshot(): Snapshot {
    return {
      mode: this.mode,
      zone: this.zoneIdx,
      px: this.p.x,
      py: this.p.y,
      zombies: this.zombies.map((z) => ({ x: z.x, y: z.y, kind: z.kind })),
      wave: this.wave,
      dirs: this.dirs,
      safety: this.safety,
      spawning: this.spawned < this.toSpawn,
      unlocked: this.unlocked,
      cleared: [...this.cleared],
    }
  }

  exitOpen(side: 'left' | 'right') {
    if (!hasExit(this.zoneIdx, side)) return false
    return side === 'left' || this.zoneIdx + 1 <= this.unlocked
  }

  /** Holds the run while the Hub is open. Nothing about the wave, score or rewards changes. */
  openHub() {
    this.hubOpen = true
    this.mouse.down = false
    this.keys.clear()
    this.stick = null
    audio.stopMusic()
  }

  /** Leaves the Hub. From a celebration the next wave starts right away; from the lobby nothing else changes. */
  closeHub(nextWave: boolean) {
    this.hubOpen = false
    this.last = performance.now()
    if (this.mode === 'playing') {
      audio.startMusic(this.zoneIdx)
      if (nextWave && this.celebrating) this.inter = Math.min(this.inter, 0.6)
    } else {
      audio.stopMusic()
    }
  }

  private setMode(mode: Mode, result?: RunResult) {
    this.mode = mode
    this.onMode(mode, result)
  }

  private resetTitle() {
    this.zoneIdx = 0
    this.zombies = [0, 1, 2, 3, 4].map((i) => ({
      x: CX - 420 + i * 210, y: i % 2 === 0 ? CY - 28 : CY + 30, hp: 1, kind: i === 2 ? 'brute' : 'walker', step: i * 2, hurt: 0,
      speed: i % 2 === 0 ? 30 : -30, hue: 100 + i * 14, mode: 'player', house: 0, stuck: 0, side: 1, sideT: 0,
    }))
    this.bullets = []
    this.enemyShots = []
    this.hearts = []
    this.sparks = []
    this.p = { x: START.x, y: START.y, hp: MAX_HP, invuln: 0, step: 0, aim: 0, cd: 0, flash: 0 }
    this.toSpawn = 0
    this.spawned = 0
    this.banner.t = 0
  }

  play() {
    if (this.locked) return
    this.zoneIdx = 0
    this.zombies = []
    this.bullets = []
    this.enemyShots = []
    this.shieldHits = 0
    this.shootersLeft = 0
    this.hearts = []
    this.sparks = []
    this.npcs = makeNpcs(this.zones)
    this.p = { x: START.x, y: START.y, hp: MAX_HP, invuln: 0, step: 0, aim: 0, cd: 0, flash: 0 }
    this.snapCamera()
    this.score = 0
    this.kills = 0
    this.time = 0
    this.safety = MAX_SAFETY
    this.cleared = [0, 0, 0]
    this.unlocked = 0
    this.transition = null
    this.ammo = 0
    this.extraLives = 0
    this.starT = 0
    this.pending = []
    this.active = []
    this.drops = []
    this.floaters = []
    this.bossSpawned = false
    this.bossWait = 0
    this.paused = false
    this.hubOpen = false
    this.celebrating = false
    this.toSpawn = 0
    this.spawned = 0
    this.inter = 1.8
    this.dirs = DIR_SETS[0]
    this.banner = { title: this.zone.name, sub: this.zone.tagline, t: 2.4 }
    for (const z of this.zones) for (const h of z.houses) h.hit = 0
    audio.startMusic(0)
    this.setMode('playing')
  }

  // ---------- input ----------
  private toCanvas(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * VIEW_W, y: ((e.clientY - r.top) / r.height) * VIEW_H }
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (this.mode !== 'playing' || this.hubOpen || this.locked) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) this.paused = !this.paused
    if (!e.repeat && !this.paused) {
      if (e.code === 'Digit5' || e.code === 'Numpad5') this.useHealth()
      else if (e.code === 'Digit6' || e.code === 'Numpad6') this.useAmmo()
    }
    this.keys.add(e.code)
  }
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code)
  private onBlur = () => {
    this.keys.clear()
    this.mouse.down = false
    if (this.mode === 'playing') this.paused = true
  }
  private onPointerDown = (e: PointerEvent) => {
    if (this.locked) return
    const c = this.toCanvas(e)
    this.canvas.setPointerCapture(e.pointerId)
    if (this.paused && this.mode === 'playing') this.paused = false
    if (e.pointerType === 'touch' && c.x < VIEW_W * 0.4 && !this.stick) {
      this.stick = { id: e.pointerId, ox: c.x, oy: c.y, dx: 0, dy: 0 }
      return
    }
    this.mouse = { x: c.x, y: c.y, down: true, id: e.pointerId }
  }
  private onPointerMove = (e: PointerEvent) => {
    const c = this.toCanvas(e)
    if (this.stick && e.pointerId === this.stick.id) {
      const dx = c.x - this.stick.ox
      const dy = c.y - this.stick.oy
      const len = Math.hypot(dx, dy)
      const k = len > 50 ? 50 / len : 1
      this.stick.dx = (dx * k) / 50
      this.stick.dy = (dy * k) / 50
      return
    }
    if (e.pointerType === 'mouse' || e.pointerId === this.mouse.id) {
      this.mouse.x = c.x
      this.mouse.y = c.y
    }
  }
  private onPointerUp = (e: PointerEvent) => {
    if (this.stick && e.pointerId === this.stick.id) this.stick = null
    else if (e.pointerType === 'mouse' || e.pointerId === this.mouse.id) this.mouse.down = false
  }
  private onContext = (e: Event) => e.preventDefault()

  private attach() {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('pointermove', this.onPointerMove)
    this.canvas.addEventListener('pointerup', this.onPointerUp)
    this.canvas.addEventListener('pointercancel', this.onPointerUp)
    this.canvas.addEventListener('contextmenu', this.onContext)
  }
  private detach() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointercancel', this.onPointerUp)
    this.canvas.removeEventListener('contextmenu', this.onContext)
  }

  // ---------- loop ----------
  private loop = (now: number) => {
    if (!this.running) return
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    if (this.hubOpen) {
      this.raf = requestAnimationFrame(this.loop)
      return
    }
    this.clock += dt
    if (!this.paused && !this.locked) {
      this.updateNpcs(dt)
      if (this.mode === 'title') this.updateTitle(dt)
      else if (this.mode === 'playing') {
        if (this.transition) this.updateTransition(dt)
        else this.update(dt)
      }
      this.updateEffects(dt)
    }
    this.updateCamera(dt)
    renderFrame(this)
    this.raf = requestAnimationFrame(this.loop)
  }

  private updateNpcs(dt: number) {
    for (const n of this.npcs[this.zoneIdx]) {
      if (!n.patrol) continue
      n.x += n.dir * n.speed * dt
      if (n.x < n.patrol[0]) n.dir = 1
      if (n.x > n.patrol[1]) n.dir = -1
    }
  }

  private updateTitle(dt: number) {
    for (const z of this.zombies) {
      z.x += z.speed * dt
      z.step += dt * 7
      if (z.x > CX + WALK_A - 60) z.x = CX - WALK_A + 60
      if (z.x < CX - WALK_A + 60) z.x = CX + WALK_A - 60
    }
    this.p.aim = Math.atan2(this.aimY - (this.p.y - 22), this.aimX - this.p.x)
  }

  private updateEffects(dt: number) {
    this.shake = Math.max(0, this.shake - dt * 30)
    this.muzzle -= dt
    for (const h of this.zone.houses) h.hit = Math.max(0, h.hit - dt)
    for (const s of this.sparks) {
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.vy += 300 * dt
      s.life -= dt
    }
    this.sparks = this.sparks.filter((s) => s.life > 0)
    for (const f of this.floaters) f.t += dt
    this.floaters = this.floaters.filter((f) => f.t < 1.4)
    this.banner.t = Math.max(0, this.banner.t - dt)
  }

  // ---------- camera ----------
  get aimX() {
    return this.mouse.x + this.cam.x
  }
  get aimY() {
    return this.mouse.y + this.cam.y
  }

  private cameraTarget() {
    const lead = this.mode === 'playing' ? 0.16 : 0
    const tx = this.p.x - VIEW_W / 2 + (this.mouse.x - VIEW_W / 2) * lead
    const ty = this.p.y - VIEW_H / 2 - 20 + (this.mouse.y - VIEW_H / 2) * lead
    return {
      x: Math.max(0, Math.min(WORLD_W - VIEW_W, tx)),
      y: Math.max(0, Math.min(WORLD_H - VIEW_H, ty)),
    }
  }

  private snapCamera() {
    const t = this.cameraTarget()
    this.cam.x = t.x
    this.cam.y = t.y
  }

  private updateCamera(dt: number) {
    const t = this.cameraTarget()
    const k = Math.min(1, dt * 7)
    this.cam.x += (t.x - this.cam.x) * k
    this.cam.y += (t.y - this.cam.y) * k
  }

  // ---------- zones ----------
  private beginTransition(dir: 1 | -1) {
    this.transition = { to: this.zoneIdx + dir, dir, t: 0, swapped: false }
    this.zombies = []
    this.bullets = []
    this.enemyShots = []
    this.hearts = []
    this.drops = []
    this.mouse.down = false
    this.p.invuln = 3
    sfx.zone()
  }

  private updateTransition(dt: number) {
    const tr = this.transition
    if (!tr) return
    tr.t = Math.min(1, tr.t + dt / 1.5)
    this.p.step += dt * 14
    this.p.aim = tr.dir > 0 ? 0 : Math.PI
    if (!tr.swapped) {
      this.p.x += tr.dir * 80 * dt
      if (tr.t >= 0.5) {
        tr.swapped = true
        this.enterZone(tr.to, tr.dir)
      }
    } else if (tr.t < 0.85) {
      this.p.x += tr.dir * 70 * dt
    }
    if (tr.t >= 1) this.transition = null
  }

  private enterZone(to: number, dir: 1 | -1) {
    this.zoneIdx = to
    this.p.x = dir > 0 ? EXIT_LEFT_X + 20 : EXIT_RIGHT_X - 20
    this.p.y = CY
    this.snapCamera()
    this.celebrating = false
    this.toSpawn = 0
    this.spawned = 0
    this.inter = 2.4
    this.dirs = DIR_SETS[Math.min(this.cleared[to] + to, DIR_SETS.length - 1)]
    this.banner = { title: this.zone.name, sub: this.zone.tagline, t: 2.6 }
    audio.setZone(to)
  }

  // ---------- gameplay ----------
  private update(dt: number) {
    const p = this.p
    this.time += dt
    p.cd -= dt
    p.invuln -= dt
    p.flash -= dt

    let ax = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0)
    let ay = (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0)
    if (this.stick) {
      ax += this.stick.dx
      ay += this.stick.dy
    }
    const len = Math.hypot(ax, ay)
    if (len > 0.05) {
      const k = Math.min(1, len) / len
      const run = this.has('speed') ? BUFF_VALUES.speed : 1
      p.x += ax * k * 190 * run * dt
      p.y += ay * k * 190 * run * dt
      p.step += dt * 14
      this.stepT -= dt
      if (this.stepT <= 0) {
        sfx.step()
        this.stepT = 0.33
      }
      resolve(this.zone, p, 10)
      clampToWalk(p, 4)
    }
    const inExitBand = Math.abs(p.y - CY) <= EXIT_HALF
    if (inExitBand && ax > 0.1 && p.x >= EXIT_RIGHT_X && this.exitOpen('right')) this.beginTransition(1)
    else if (inExitBand && ax < -0.1 && p.x <= EXIT_LEFT_X && this.exitOpen('left')) this.beginTransition(-1)
    if (this.transition) return

    p.aim = Math.atan2(this.aimY - (p.y - 22), this.aimX - p.x)
    // Shop packs load themselves: health when you are low, power bullets when you run out
    this.autoCd = Math.max(0, this.autoCd - dt)
    if (p.hp > 0 && p.hp <= 30 && this.inv.health > 0 && this.autoCd <= 0) {
      this.useHealth()
      this.autoCd = 1
    }
    if (this.mouse.down && this.ammo <= 0 && this.inv.ammo + this.inv.bigammo > 0) this.useAmmo()
    if (this.mouse.down && p.cd <= 0) {
      // Fast Gun shoots 30% faster, Double Shot fires two bullets at once; normal shots never run out
      p.cd = FIRE_DELAY * (this.has('rapid') ? BUFF_VALUES.rapidDelay : 1) * (this.inv.fastgun ? 0.7 : 1)
      const mx = p.x + Math.cos(p.aim) * 28
      const my = p.y - 22 + Math.sin(p.aim) * 28
      for (const off of this.inv.doubleshot ? [-0.07, 0.07] : [0]) {
        const a = p.aim + off + (Math.random() - 0.5) * 0.08
        const power = this.ammo > 0
        if (power) this.ammo -= 1
        this.bullets.push({ x: mx, y: my, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, life: 1.1, power, pierce: power ? 1 : 0, hits: [] })
        this.burst(mx, my, power ? '#ffffff' : this.look.accent, power ? 5 : 3, 90)
      }
      this.muzzle = 0.05
      sfx.shoot()
    }
    for (const b of this.bullets) {
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.life -= dt
      if (hitsSolid(this.zone, b.x, b.y)) {
        b.life = 0
        this.burst(b.x, b.y, '#ffffff', 3, 80)
      }
    }
    this.bullets = this.bullets.filter((b) => b.life > 0 && b.x > 0 && b.x < WORLD_W && b.y > 0 && b.y < WORLD_H)
    this.updateEnemyShots(dt)

    if (this.raid) this.updateRaid(dt)
    else this.updateWaves(dt)
    this.updateZombies(dt)
    this.groanT -= dt
    if (this.groanT <= 0) {
      if (this.zombies.length > 0) sfx.groan()
      this.groanT = 2.5 + Math.random() * 4
    }
    this.updateCombat()

    for (const h of this.hearts) h.t += dt
    this.hearts = this.hearts.filter((h) => {
      if (Math.hypot(h.x - p.x, h.y - p.y) < 26) {
        p.hp = Math.min(MAX_HP, p.hp + 10)
        this.burst(h.x, h.y - 10, '#ff5d7a', 10, 140)
        sfx.coin()
        return false
      }
      return h.t < 9
    })
    this.starT = Math.max(0, this.starT - dt)
    this.drops = this.drops.filter((d) => {
      d.t += dt
      if (d.t >= DROP_LIFE) return false
      if (Math.hypot(d.x - p.x, d.y - p.y) < 26) {
        this.pickup(d)
        return false
      }
      return true
    })

    if (p.hp <= 0 && this.extraLives > 0) {
      this.extraLives -= 1
      p.hp = 30
      p.invuln = 2.5
      this.float(p.x, p.y - 70, 'Extra life used!', '#ff7a9c')
      this.burst(p.x, p.y - 22, '#ff7a9c', 24, 240)
      sfx.coin()
    }
    if (p.hp <= 0) this.waveFailed()
    else if (this.safety <= 0) this.endRun('street')
  }

  private startWave() {
    this.waveKills = 0
    this.waveT0 = this.time
    this.waveScore0 = this.score
    this.celebrating = false
    const z = this.zoneIdx
    const w = this.wave
    this.toSpawn = Math.ceil((6 + w * 4 + z * 2) * 1.3)
    this.spawned = 0
    this.bossSpawned = false
    this.bossWait = 0
    this.active = this.pending
    this.pending = []
    // Shop boosts bought earlier switch on for this wave
    if (this.inv.damage > 0 && !this.active.includes('damage')) {
      this.inv.damage -= 1
      this.onUse?.(4, 1)
      this.active = [...this.active, 'damage']
    }
    if (this.inv.speed > 0 && !this.active.includes('speed')) {
      this.inv.speed -= 1
      this.onUse?.(5, 1)
      this.active = [...this.active, 'speed']
    }
    this.shootersLeft = Math.min(shooterCount(w), this.toSpawn)
    this.spawnTimer = 0.6
    this.dirs = DIR_SETS[Math.min(w - 1 + z, DIR_SETS.length - 1)]
    this.banner = { title: `Wave ${w}`, sub: `${this.zone.name}: zombies from the ${this.dirs.join(', ')}`, t: 3 }
    sfx.warn()
  }

  /** Joins this weekend's Boss Raid: one giant boss, shared HP, up to four players. Normal waves stay solo. */
  startRaid(name: string, address: string | undefined) {
    if (this.locked) return
    this.raid?.net.stop()
    this.play()
    const net = new RaidNet()
    this.raid = { net, z: null, pending: 0, sendT: 0.4, leaveT: 0, announced: false }
    this.inter = 1e9
    this.toSpawn = 0
    this.banner = { title: 'Boss Raid', sub: 'Connecting to the raid...', t: 30 }
    net.start(name, address)
  }

  leaveRaid() {
    if (!this.raid) return
    this.raid.net.stop()
    this.raid = null
    this.zombies = []
    this.enemyShots = []
    this.bullets = []
    this.resetTitle()
    this.setMode('title')
  }

  private raidKnockedOut() {
    const p = this.p
    p.hp = MAX_HP
    p.x = START.x
    p.y = START.y
    p.invuln = 3
    this.enemyShots = []
    this.banner = { title: 'Knocked out!', sub: 'Back in the fight. No Street safety lost in a raid.', t: 2.5 }
    sfx.breach()
  }

  private updateRaid(dt: number) {
    const r = this.raid
    if (!r) return
    const net = r.net
    if (!r.z && net.status === 'in' && net.snapshot && !net.end) {
      const pt = spawnPoint('east')
      r.z = {
        x: pt.x, y: pt.y, kind: 'boss', step: 0, hurt: 0, hp: net.snapshot.hp, speed: 54,
        hue: 350, mode: 'player', house: 0, stuck: 0, side: 1, sideT: 0,
        boss: { name: 'Raid Boss', maxHp: net.snapshot.maxHp }, shootT: 2.5, raid: true,
      }
      this.zombies.push(r.z)
      this.banner = { title: 'Boss Raid', sub: 'One boss, one shared HP bar. Hit it together!', t: 3.5 }
      this.shake = Math.max(this.shake, 8)
      sfx.warn()
    }
    if (r.z && net.snapshot && !net.end) r.z.hp = Math.max(1, net.snapshot.hp - r.pending)
    r.sendT -= dt
    if (r.sendT <= 0) {
      r.sendT = 0.4
      if (r.pending > 0) {
        net.sendDamage(r.pending)
        r.pending = 0
      }
    }
    if (net.end && !r.announced) {
      r.announced = true
      this.zombies = this.zombies.filter((z) => !z.raid)
      this.enemyShots = []
      this.banner = { title: net.end.won ? 'Boss Raid won!' : 'Boss Raid over', sub: `You dealt ${net.end.damage} damage and ranked ${net.end.rank}.`, t: 6 }
      sfx.coin()
      tracker.onRaidEnd()
      r.leaveT = 7
    } else if ((net.status === 'closed' || net.status === 'full' || net.status === 'offline') && !r.announced && net.message) {
      r.announced = true
      this.banner = { title: 'Boss Raid', sub: net.message, t: 5 }
      r.leaveT = 5
    }
    if (r.announced) {
      r.leaveT -= dt
      if (r.leaveT <= 0) this.leaveRaid()
    }
  }

  /** What the HUD shows during a raid: who is fighting and how much damage each player did. */
  raidHud(): { players: { name: string; damage: number }[] } | null {
    const snap = this.raid?.net.snapshot
    if (!this.raid || !snap) return null
    return { players: [...snap.players].sort((a, b) => b.damage - a.damage).map((q) => ({ name: q.name, damage: q.damage })) }
  }

  private updateWaves(dt: number) {
    if (this.inter > 0) {
      this.inter -= dt
      if (this.inter <= 0) this.startWave()
      return
    }
    if (this.spawned < this.toSpawn) {
      this.spawnTimer -= dt
      if (this.spawnTimer <= 0) {
        this.spawnTimer = Math.max(0.35, 1.3 - (this.wave + this.zoneIdx) * 0.08)
        this.spawnZombie()
      }
    } else if (this.toSpawn > 0 && !this.bossSpawned) {
      // the boss closes every wave, once the regular zombies are nearly cleared
      this.bossWait += dt
      if (this.zombies.length <= 2 || this.bossWait > 20) this.spawnBoss()
    } else if (this.toSpawn > 0 && this.zombies.length === 0) {
      const w = this.wave
      const bonus = this.gain(50 * w * (this.zoneIdx + 1))
      this.cleared[this.zoneIdx] += 1
      this.score += bonus
      if (this.has('bonus')) {
        this.score += BUFF_VALUES.bonus
        this.float(this.p.x, this.p.y - 90, `+${BUFF_VALUES.bonus} dessert bonus`, '#ff9ec8')
      }
      this.active = []
      this.inter = 4
      this.celebrating = true
      this.toSpawn = 0
      this.p.hp = Math.min(MAX_HP, this.p.hp + 10)
      this.safety = Math.min(MAX_SAFETY, this.safety + 1)
      this.banner = { title: `Wave ${w} cleared`, sub: `Boss down! +${bonus} bonus. Go to the Hub to celebrate`, t: 3 }
      sfx.coin()
      this.onProgress([...this.cleared])
      this.onGameEvent?.({ type: 'wave', info: { zone: this.zoneIdx, wave: w, kills: this.waveKills, seconds: Math.round(this.time - this.waveT0), scoreGained: Math.max(0, this.score - this.waveScore0) } })
      if (this.zoneIdx === this.unlocked && this.cleared[this.zoneIdx] >= UNLOCK_WAVES && this.unlocked < ZONE_COUNT - 1) {
        this.unlocked += 1
        this.banner = { title: 'New area open', sub: `Head to the ${hasExit(this.zoneIdx, 'right') ? 'right' : 'left'} to reach ${ZONE_NAMES[this.unlocked]}`, t: 3.5 }
        sfx.zone()
      }
    }
  }

  private spawnBoss() {
    const w = this.wave
    const i = Math.min(w, 3) - 1
    const dir = this.dirs[Math.floor(Math.random() * this.dirs.length)]
    const pt = spawnPoint(dir)
    const hp = BOSS_HP[i]
    this.bossSpawned = true
    this.zombies.push({
      x: pt.x, y: pt.y, kind: 'boss', step: 0, hurt: 0, hp,
      speed: BOSS_SPEED[i] + (w > 3 ? Math.min(26, (w - 3) * 5) : 0),
      hue: 350, mode: 'player', house: 0, stuck: 0, side: 1, sideT: 0,
      boss: { name: `Boss Wave ${w}`, maxHp: hp },
      shootT: 2.5,
    })
    this.banner = { title: `Boss Wave ${w}`, sub: 'A huge zombie is coming. Take it down!', t: 3 }
    this.shake = Math.max(this.shake, 8)
    sfx.warn()
  }

  private spawnZombie() {
    const n = this.wave + this.zoneIdx * 2
    const dir = this.dirs[Math.floor(Math.random() * this.dirs.length)]
    const pt = spawnPoint(dir)
    const roll = Math.random()
    const remaining = this.toSpawn - this.spawned
    const shooter = this.shootersLeft > 0 && Math.random() < this.shootersLeft / Math.max(1, remaining)
    if (shooter) this.shootersLeft -= 1
    const kind: ZombieKind = shooter ? 'shooter' : n >= 3 && roll < Math.min(0.2, 0.05 + n * 0.02) ? 'brute' : n >= 2 && roll > 0.74 ? 'runner' : 'walker'
    const base = 62 + n * 4
    const [h0, h1] = this.zone.theme.zombieHue
    this.spawned += 1
    this.zombies.push({
      x: pt.x, y: pt.y, kind, step: Math.random() * 6, hurt: 0,
      hp: kind === 'brute' ? 4 + Math.floor(n / 4) : kind === 'shooter' ? 2 : 1,
      speed: (kind === 'runner' ? base * 1.65 : kind === 'brute' ? base * 0.7 : kind === 'shooter' ? base * 0.85 : base) * (0.88 + Math.random() * 0.3),
      shootT: kind === 'shooter' ? 1.5 + Math.random() * 1.5 : undefined,
      hue: h0 + Math.floor(Math.random() * (h1 - h0)),
      mode: kind !== 'shooter' && Math.random() < 0.4 ? 'house' : 'player',
      house: Math.floor(Math.random() * this.zone.houses.length),
      stuck: 0, side: Math.random() < 0.5 ? 1 : -1, sideT: 0,
    })
  }

  private updateZombies(dt: number) {
    const p = this.p
    const zone = this.zone
    const nav = zone.nav
    const playerField = nav.playerField(p.x, p.y)
    for (const z of this.zombies) {
      const dP = Math.hypot(p.x - z.x, p.y - z.y)
      const house = zone.houses[z.house]
      const toHouse = z.mode === 'house' && dP > 110
      const tx = toHouse ? house.door.x : p.x
      const ty = toHouse ? house.door.y : p.y
      let goal: [number, number] = [tx, ty]
      // walk straight at the target when nothing is in the way, otherwise follow the street and alley map
      if (!(Math.hypot(tx - z.x, ty - z.y) < 300 && nav.clear(z.x, z.y, tx, ty))) {
        const field = toHouse ? nav.doorField(house.id, house.door.x, house.door.y) : playerField
        const step = field ? nav.next(field, z.x, z.y) : null
        if (step) goal = step
      }
      // shooter zombies keep their distance: they back away when you are close and stand still at range
      let speedMul = 1
      if (z.kind === 'shooter') {
        if (dP < 230) {
          const l = dP || 1
          goal = [z.x + ((z.x - p.x) / l) * 90, z.y + ((z.y - p.y) / l) * 90]
          speedMul = 1.1
        } else if (dP <= 330) speedMul = 0
      }
      let dx = goal[0] - z.x
      let dy = goal[1] - z.y
      const d = Math.hypot(dx, dy) || 1
      dx /= d
      dy /= d
      if (z.sideT > 0) {
        // sidestep around whatever is in the way (parked car, lamp post, crowd)
        z.sideT -= dt
        const px = -dy * z.side
        const py = dx * z.side
        dx = dx * 0.5 + px * 1.2
        dy = dy * 0.5 + py * 1.2
      }
      const n = Math.hypot(dx, dy) || 1
      const ox = z.x
      const oy = z.y
      z.x += (dx / n) * z.speed * speedMul * dt
      z.y += (dy / n) * z.speed * speedMul * dt
      z.step += dt * (z.kind === 'runner' ? 13 : 8)
      z.hurt -= dt
      resolve(zone, z, z.kind === 'boss' ? 18 : z.kind === 'brute' ? 13 : 9)
      clampToWalk(z, 2)
      if (speedMul > 0 && Math.hypot(z.x - ox, z.y - oy) < z.speed * dt * 0.4) z.stuck += dt
      else z.stuck = Math.max(0, z.stuck - dt * 2)
      if (z.kind === 'shooter' || z.boss) {
        // fires only with a clear line to the player, once every 3 seconds (the boss fires two at once)
        const rate = z.boss ? BOSS_SHOOT_EVERY : SHOOT_EVERY
        const seen = dP < 520 && nav.clear(z.x, z.y, p.x, p.y)
        z.shootT = (z.shootT ?? rate) - (seen ? dt : 0)
        z.warn = seen && z.shootT < 0.7
        if (z.shootT <= 0) {
          this.fireAt(z)
          z.shootT = rate
          z.warn = false
        }
      }
      if (z.stuck > 0.3) {
        z.stuck = 0
        z.sideT = 0.9
        z.side = -z.side
      }
    }
    for (let i = 0; i < this.zombies.length; i++) {
      for (let j = i + 1; j < this.zombies.length; j++) {
        const a = this.zombies[i]
        const b = this.zombies[j]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.hypot(dx, dy)
        const rad = (k: ZombieKind) => (k === 'boss' ? 30 : k === 'brute' ? 17 : 12)
        const min = rad(a.kind) + rad(b.kind)
        if (d > 0 && d < min) {
          const push = (min - d) / 2
          a.x -= (dx / d) * push
          a.y -= (dy / d) * push
          b.x += (dx / d) * push
          b.y += (dy / d) * push
        }
      }
    }
    this.zombies = this.zombies.filter((z) => {
      if (z.mode !== 'house') return true
      const h = zone.houses[z.house]
      if (Math.hypot(z.x - h.door.x, z.y - h.door.y) > 20) return true
      this.safety = Math.max(0, this.safety - (z.kind === 'brute' ? 2 : 1))
      h.hit = 0.6
      this.shake = Math.max(this.shake, 6)
      this.burst(h.door.x, h.door.y - 10, '#ff2d55', 14, 180)
      sfx.breach()
      return false
    })
  }

  private updateCombat() {
    const p = this.p
    for (const b of this.bullets) {
      for (const z of this.zombies) {
        const body = z.kind === 'boss' ? 44 : z.kind === 'brute' ? 24 : z.kind === 'runner' ? 14 : 16
        if (b.life > 0 && !b.hits?.includes(z) && Math.hypot(b.x - z.x, b.y - (z.y - (z.kind === 'boss' ? 46 : 22))) < body + 4) {
          if ((b.pierce ?? 0) > 0) {
            b.pierce = (b.pierce ?? 0) - 1
            b.hits?.push(z)
          } else b.life = 0
          // power shots hit twice as hard, and noodles give every shot a one in five chance to hit double
          const crit = this.has('damage') && Math.random() < BUFF_VALUES.critChance
          const dmg = (b.power ? 2 : 1) * (crit ? 2 : 1)
          z.hp -= dmg
          if (z.raid && this.raid) {
            // the raid boss only dies when the server says so: report the damage and keep the bar above zero
            this.raid.pending += dmg
            z.hp = Math.max(1, z.hp)
          }
          z.hurt = 0.1
          if (z.kind !== 'boss') {
            z.x += Math.sign(b.vx) * 3
            z.y += Math.sign(b.vy) * 3
          }
          this.burst(b.x, b.y, crit ? '#ffd23f' : '#ffffff', crit ? 6 : 3, 120)
          if (z.hp <= 0) this.killZombie(z)
          else sfx.hit()
        }
      }
    }
    this.zombies = this.zombies.filter((z) => z.hp > 0)
    if (p.invuln <= 0) {
      for (const z of this.zombies) {
        if (Math.hypot(z.x - p.x, z.y - p.y) < (z.kind === 'boss' ? 46 : z.kind === 'brute' ? 30 : 24)) {
          this.hurtPlayer(BITE_DMG, 1)
          break
        }
      }
    }
  }

  private killZombie(z: Zombie) {
    this.kills += 1
    this.waveKills += 1
    this.onGameEvent?.({ type: 'kill' })
    const base = z.boss ? 100 : (z.kind === 'brute' ? 30 : z.kind === 'shooter' ? 20 : z.kind === 'runner' ? 15 : 10) * (1 + this.zoneIdx * 0.5)
    const earned = this.gain(base)
    this.score += earned
    if (z.boss) this.float(z.x, z.y - 110, `+${earned} Boss down!`, '#ffd23f')
    this.burst(z.x, z.y - 22, z.boss ? '#ffd23f' : z.kind === 'brute' ? '#8b3fd9' : '#7bd96b', z.boss ? 60 : z.kind === 'brute' ? 22 : 14, z.boss ? 340 : 220)
    sfx.defeat()
    if (Math.random() < 0.1) this.hearts.push({ x: z.x, y: z.y, t: 0 })
    if (z.boss) {
      // wave 3 and later bosses scatter three items at once
      const n = this.wave >= 3 ? 3 : 1
      for (let i = 0; i < n; i++) this.spawnDrop(z.x + (i - (n - 1) / 2) * 34, z.y + 10)
    } else if (Math.random() < 0.14) this.spawnDrop(z.x, z.y)
  }

  /** Damage to the player. The shield soaks up hits first; a bite also gives a second of safety. */
  private hurtPlayer(amount: number, safeFor: number) {
    const p = this.p
    if (p.invuln > 0) return
    if (this.shieldHits <= 0 && this.inv.shield > 0) {
      this.inv.shield -= 1
      this.onUse?.(3, 1)
      this.shieldHits = 3
      this.float(p.x, p.y - 80, 'Shield on!', '#7ec0ff')
    }
    if (this.shieldHits > 0) {
      this.shieldHits -= 1
      p.invuln = 0.6
      this.burst(p.x, p.y - 22, '#7ec0ff', 14, 200)
      this.float(p.x, p.y - 80, this.shieldHits > 0 ? `Blocked (${this.shieldHits} left)` : 'Shield broke', '#7ec0ff')
      sfx.hit()
      return
    }
    p.hp = Math.max(0, p.hp - amount)
    p.invuln = safeFor
    p.flash = 0.25
    this.shake = 9
    this.burst(p.x, p.y - 22, this.look.primary, 12, 200)
    sfx.hurt()
  }

  /** A shooter zombie or boss fires at where the player stands right now, so moving fast dodges it. */
  private fireAt(z: Zombie) {
    const p = this.p
    const ox = z.x
    const oy = z.y - (z.boss ? 50 : 22)
    const a = Math.atan2(p.y - 22 - oy, p.x - ox)
    for (const spread of z.boss ? [-0.22, 0.22] : [0]) {
      this.enemyShots.push({ x: ox, y: oy, vx: Math.cos(a + spread) * SHOT_SPEED, vy: Math.sin(a + spread) * SHOT_SPEED, life: 4.5, big: !!z.boss })
    }
    sfx.hit()
  }

  private updateEnemyShots(dt: number) {
    const p = this.p
    for (const s of this.enemyShots) {
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.life -= dt
      if (hitsSolid(this.zone, s.x, s.y)) {
        s.life = 0
        this.burst(s.x, s.y, '#8cff4a', 6, 100)
      } else if (Math.hypot(s.x - p.x, s.y - (p.y - 22)) < (s.big ? 19 : 15)) {
        s.life = 0
        this.hurtPlayer(SHOT_DMG, 0.7)
      }
    }
    this.enemyShots = this.enemyShots.filter((s) => s.life > 0 && s.x > 0 && s.x < WORLD_W && s.y > 0 && s.y < WORLD_H)
  }

  /** HP reached zero: the wave fails. Street safety drops by one, you go back to the start of Blue Street and keep everything you earned. */
  private waveFailed() {
    if (this.raid) return this.raidKnockedOut()
    const p = this.p
    this.safety = Math.max(0, this.safety - 1)
    this.zombies = []
    this.bullets = []
    this.enemyShots = []
    this.drops = []
    this.hearts = []
    this.mouse.down = false
    this.shieldHits = 0
    if (this.safety <= 0) return this.endRun('street')
    this.zoneIdx = 0
    audio.setZone(0)
    p.x = START.x
    p.y = START.y
    p.hp = MAX_HP
    p.invuln = 3
    this.snapCamera()
    this.active = []
    this.toSpawn = 0
    this.spawned = 0
    this.bossSpawned = false
    this.bossWait = 0
    this.celebrating = false
    this.inter = 3
    this.dirs = DIR_SETS[Math.min(this.cleared[0], DIR_SETS.length - 1)]
    this.banner = { title: 'Wave failed — try again', sub: 'Street safety -1. You keep your Score and everything you earned.', t: 3.5 }
    this.shake = 10
    sfx.breach()
  }

  setInventory(inv: Inventory) {
    this.inv = { ...inv }
  }

  private consumed(id: number) {
    this.onUse?.(id, 1)
  }

  /** Key 5, or automatic when HP is low: +50 HP from a Health Pack. */
  useHealth(): boolean {
    const p = this.p
    if (this.mode !== 'playing' || this.inv.health <= 0 || p.hp >= MAX_HP || p.hp <= 0) return false
    this.inv.health -= 1
    this.consumed(0)
    p.hp = Math.min(MAX_HP, p.hp + 50)
    this.float(p.x, p.y - 80, '+50 HP', '#ff7a8c')
    this.burst(p.x, p.y - 22, '#ff5d7a', 14, 160)
    sfx.coin()
    return true
  }

  /** Key 6, or automatic when power bullets run out: loads an Ammo Pack (+50) or a Big Ammo Pack (+150). */
  useAmmo(): boolean {
    if (this.mode !== 'playing') return false
    let add = 0
    if (this.inv.ammo > 0) {
      this.inv.ammo -= 1
      this.consumed(1)
      add = 50
    } else if (this.inv.bigammo > 0) {
      this.inv.bigammo -= 1
      this.consumed(2)
      add = 150
    } else return false
    this.ammo = Math.min(MAX_AMMO, this.ammo + add)
    this.float(this.p.x, this.p.y - 80, `+${add} power bullets`, '#ffd23f')
    sfx.coin()
    return true
  }

  /** The items bought in the Shop, as small chips for the bar at the bottom of the screen. */
  inventoryChips(): Chip[] {
    const i = this.inv
    const out: Chip[] = []
    if (i.health > 0) out.push({ icon: 'health', label: `x${i.health}`, sub: '5' })
    if (i.ammo > 0) out.push({ icon: 'ammo', label: `x${i.ammo}`, sub: '6' })
    if (i.bigammo > 0) out.push({ icon: 'bigammo', label: `x${i.bigammo}`, sub: i.ammo > 0 ? undefined : '6' })
    if (i.shield > 0 || this.shieldHits > 0) out.push({ icon: 'shield', label: this.shieldHits > 0 ? `${this.shieldHits} hits left` : `x${i.shield}` })
    if (i.damage > 0) out.push({ icon: 'damage', label: `x${i.damage}`, sub: 'next wave' })
    if (i.speed > 0) out.push({ icon: 'speed', label: `x${i.speed}`, sub: 'next wave' })
    if (i.doubleshot) out.push({ icon: 'doubleshot', label: 'Double Shot' })
    if (i.fastgun) out.push({ icon: 'fastgun', label: 'Fast Gun' })
    return out
  }

  private spawnDrop(x: number, y: number) {
    const roll = Math.random()
    const kind: DropKind = roll < 0.35 ? 'coin' : roll < 0.65 ? 'ammo' : roll < 0.8 ? 'safety' : 'star'
    this.drops.push({ x, y, kind, t: 0 })
  }

  private pickup(d: Drop) {
    const y = d.y - 30
    if (d.kind === 'ammo') {
      this.ammo = Math.min(MAX_AMMO, this.ammo + 20)
      this.float(d.x, y, '+20 Ammo', '#ffd23f')
    } else if (d.kind === 'coin') {
      const g = this.gain(10)
      this.score += g
      this.float(d.x, y, `+${g} Score`, '#fff0a0')
    } else if (d.kind === 'safety') {
      this.safety = Math.min(MAX_SAFETY, this.safety + 1)
      this.float(d.x, y, '+1 Safety', '#7ec0ff')
    } else {
      this.starT = 15
      this.float(d.x, y, 'Double Score 15s', '#ffd23f')
    }
    this.burst(d.x, d.y - 14, d.kind === 'ammo' ? '#ffd23f' : d.kind === 'safety' ? '#7ec0ff' : '#fff0a0', 10, 150)
    sfx.coin()
  }

  burst(x: number, y: number, color: string, n: number, speed: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const s = speed * (0.3 + Math.random() * 0.7)
      this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 0.35 + Math.random() * 0.3, color, size: 3 + Math.random() * 3 })
    }
  }

  private endRun(reason: 'fell' | 'street') {
    this.mouse.down = false
    this.keys.clear()
    audio.stopMusic()
    sfx.gameOver()
    this.setMode('over', { score: this.score, kills: this.kills, cleared: [...this.cleared], seconds: Math.round(this.time), reason })
  }
}
