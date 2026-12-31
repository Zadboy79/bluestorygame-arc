import { VIEW_H, VIEW_W } from '../layout'
import { resolve } from '../zones'
import { audio, sfx } from '../audio'
import { tracker } from '../tournament/tracker'
import { MiniGame, type MiniKind, type MiniResult } from './minigames'
import type { Look } from '../voxel'
import { buildHubGround } from './hubGround'
import { ARCADE_CAB, CINEMA_SPOT, DANCE_SPOT, DISCO_ZONE, DJ_SPOT, HUB_H, HUB_W, START, areaAt, buildHubWorld, nearCinemaDoor, nearStall, type Area, type StallSpot } from './hubMap'
import { inCinema, inHub, makeNpcs, updateNpcs } from './hubNpcs'
import { renderHub } from './hubRender'
import type { HubNet } from './multiplayer'
import { AUDIENCE_SEATS, EXIT_SPOT, POPCORN_SPOT, ROOM_BOUNDS, ROOM_START, SEATS, nearExit, nearPopcorn, renderCinema, roomRects, seatCircles, seatNear } from './cinemaRoom'

export type Emote = 'hi' | 'wave' | 'dance' | 'cheer' | 'drink'
export interface EmoteState { kind: Emote; t: number; dur: number }
export interface HubSpark { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; kind: 'note' | 'star' | 'bubble' }
export type PromptId = 'enter' | 'sit' | 'watch' | 'popcorn' | 'exit' | 'dj' | 'dance' | 'arcade'
/** Something the player can do right now with E. x and y are where the key hint floats (room coordinates inside the cinema). */
export interface Prompt { id: PromptId; label: string; x: number; y: number }
export interface HubInfo { area: string; kind: Area['kind'] | null; stall: { id: string; name: string } | null; prompt: { id: PromptId; label: string } | null }
export interface HubHooks { onInfo: (info: HubInfo) => void; onShop: () => void; onStall: (id: string) => void; onWatch: (open: boolean) => void; onDj: (on: boolean) => void; onMini: (r: MiniResult) => void }

const NEAR = 1
const FAR = 0.62
const SPEED = 150
const DURATION: Record<Emote, number> = { hi: 2.2, wave: 2.4, dance: Infinity, cheer: 2, drink: 3.2 }

/** The walkable Blue Night Hub. There is no combat here: no blaster, no zombies, no timer. */
export class HubEngine {
  ctx: CanvasRenderingContext2D
  world = buildHubWorld()
  ground = buildHubGround()
  npcs = makeNpcs()
  look: Look
  p = { x: START.x, y: START.y, step: 0 }
  emote: EmoteState | null = null
  stall: StallSpot | null = null
  /** Which place the player is in: the open-air Hub or the cinema room (a separate single screen). */
  scene: 'hub' | 'cinema' = 'hub'
  seat: number | null = null
  /** True while the player sits in a seat: the camera moves in on the big screen and the video plays on it. */
  watching = false
  /** 0 = whole room, 1 = close-up of the screen. Eases toward `watching`. */
  watchK = 0
  prompt: Prompt | null = null
  cam = { x: 0, y: 0 }
  zoom = NEAR
  zoomTarget = NEAR
  night = true
  clock = 0
  sparks: HubSpark[] = []
  floorBoost = 0
  /** DJ Mode: on or off, how far the lights and dancers have ramped up (0 to 1), and the clock the disco runs on. */
  dj = false
  /** The Disco Dance or Arcade Shooting game being played, if any, and where the pointer is (for aiming). */
  mini: MiniGame | null = null
  pointer = { x: 480, y: 300 }
  djBoost = 0
  discoClock = 0
  area: Area | null = null
  stick: { id: number; ox: number; oy: number; dx: number; dy: number } | null = null

  private keys = new Set<string>()
  private solids = { solidRects: this.world.rects, solidCircles: this.world.circles }
  private roomSolids = { solidRects: roomRects, solidCircles: seatCircles(AUDIENCE_SEATS) }
  private taken = new Set(AUDIENCE_SEATS)
  private promptKey = ''
  private raf = 0
  private last = 0
  private running = false
  private sparkTimer = 0
  private areaName = ''

  constructor(public canvas: HTMLCanvasElement, look: Look, private hooks: HubHooks, public net: HubNet | null = null) {
    this.look = look
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = VIEW_W * dpr
    canvas.height = VIEW_H * dpr
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not supported in this browser')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.ctx = ctx
    this.snapCamera()
  }

  setLook(look: Look) {
    this.look = look
  }

  /** Seats nobody can take right now: the audience's, and the ones real players are sitting in. */
  takenNow(): Set<number> {
    const taken = new Set(this.taken)
    if (this.net) for (const r of this.net.remotes.values()) if (r.scene === 'cinema' && r.seat !== null) taken.add(r.seat)
    return taken
  }
  setFar(far: boolean) {
    this.zoomTarget = far ? FAR : NEAR
  }
  setNight(night: boolean) {
    this.night = night
  }
  get isMoving() {
    return this.moveVector().len > 0.05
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
    audio.setDj(false)
  }

  startMini(kind: MiniKind) {
    if (this.mini || this.scene !== 'hub') return
    this.emote = null
    this.mini = new MiniGame(kind)
    sfx.coin()
  }

  private finishMini() {
    const game = this.mini
    if (!game) return
    this.mini = null
    const r = game.result()
    sfx.wave()
    if (r.hits > 0) tracker.onMinigame(r.kind === 'dance' ? 0 : 1, r.hits, r.seconds)
    this.hooks.onMini(r)
  }

  /** Turns DJ Mode on or off. Louder, stronger bass and a faster beat, faster lights and dancers. */
  setDj(on: boolean) {
    if (this.dj === on) return
    this.dj = on
    audio.setDj(on)
    this.hooks.onDj(on)
  }

  toggleDj() {
    this.setDj(!this.dj)
  }

  /** Starts an emote. Dance toggles. Drink only works at the Night Market. Returns false if it could not start. */
  doEmote(kind: Emote): boolean {
    if (kind === 'drink' && this.area?.kind !== 'market' && !this.stall && this.prompt?.id !== 'popcorn') return false
    if (kind === 'dance' && this.emote?.kind === 'dance') {
      this.emote = null
      return true
    }
    this.emote = { kind, t: 0, dur: DURATION[kind] }
    if (kind === 'hi' || kind === 'wave') {
      let best: (typeof this.npcs)[number] | null = null
      let bd = 140
      for (const n of this.here()) {
        const d = Math.hypot(n.x - this.p.x, n.y - this.p.y)
        if (d < bd) { bd = d; best = n }
      }
      if (best) { best.react = 2.2; best.reactKind = kind }
    } else if (kind === 'cheer') {
      for (const n of this.here()) if (Math.hypot(n.x - this.p.x, n.y - this.p.y) < 240) { n.react = 1.8; n.reactKind = 'cheer' }
      sfx.wave()
      for (let i = 0; i < 18; i++) this.spark('star', 0)
    } else if (kind === 'drink') {
      sfx.coin()
    }
    return true
  }

  /** People in the place the player is in right now. */
  private here() {
    return this.npcs.filter(this.scene === 'cinema' ? inCinema : inHub)
  }

  enterCinema() {
    this.setDj(false)
    this.scene = 'cinema'
    this.seat = null
    this.emote = null
    this.sparks = []
    this.p.x = ROOM_START.x
    this.p.y = ROOM_START.y
    this.promptKey = ''
    this.areaName = ''
    sfx.coin()
  }

  exitCinema() {
    if (this.scene !== 'cinema') return
    if (this.watching) {
      this.watching = false
      this.hooks.onWatch(false)
    }
    this.scene = 'hub'
    this.seat = null
    this.watchK = 0
    this.emote = null
    this.sparks = []
    this.p.x = CINEMA_SPOT.x
    this.p.y = CINEMA_SPOT.y
    this.snapCamera()
    this.promptKey = ''
    this.areaName = ''
  }

  private standUp() {
    if (this.seat === null) return
    this.seat = null
    if (this.watching) {
      this.watching = false
      this.hooks.onWatch(false)
    }
  }

  interact() {
    if (this.scene === 'cinema') {
      const id = this.prompt?.id
      if (id === 'watch') this.standUp()
      else if (id === 'sit') {
        const i = seatNear(this.p.x, this.p.y, this.takenNow())
        if (i === null) return
        this.seat = i
        this.emote = null
        this.p.x = SEATS[i].x
        this.p.y = SEATS[i].y - 6
        this.watching = true
        this.hooks.onWatch(true)
      } else if (id === 'popcorn') this.doEmote('drink')
      else if (id === 'exit') this.exitCinema()
      return
    }
    if (this.prompt?.id === 'dance') this.startMini('dance')
    else if (this.prompt?.id === 'arcade') this.startMini('arcade')
    else if (this.prompt?.id === 'dj') this.toggleDj()
    else if (this.prompt?.id === 'enter') this.enterCinema()
    else if (this.stall) this.hooks.onStall(this.stall.id)
    else if (this.area?.kind === 'shop') this.hooks.onShop()
    else if (this.area?.kind === 'market') this.doEmote('drink')
  }

  // ---------- input ----------
  private moveVector() {
    const k = this.keys
    let ax = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0)
    let ay = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0)
    if (this.stick) {
      ax += this.stick.dx
      ay += this.stick.dy
    }
    return { ax, ay, len: Math.hypot(ax, ay) }
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
    if (e.repeat) return
    this.keys.add(e.code)
    if (this.mini) {
      if (e.code === 'Escape') this.mini = null
      else this.mini.press(e.code)
      return
    }
    if (e.code === 'Escape') this.exitCinema()
    else if (e.code === 'KeyE') this.interact()
    else if (e.code === 'Digit1') this.doEmote('hi')
    else if (e.code === 'Digit2') this.doEmote('wave')
    else if (e.code === 'Digit3') this.doEmote('dance')
    else if (e.code === 'Digit4') this.doEmote('cheer')
  }
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code)
  private onBlur = () => this.keys.clear()
  private toCanvas(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * VIEW_W, y: ((e.clientY - r.top) / r.height) * VIEW_H }
  }
  private onPointerDown = (e: PointerEvent) => {
    const c = this.toCanvas(e)
    this.pointer = c
    if (this.mini) {
      this.mini.click(c.x, c.y)
      return
    }
    // clicking the DJ turns DJ Mode on or off (the player has to be close to the booth)
    if (this.scene === 'hub' && e.pointerType !== 'touch') {
      const wx = this.cam.x + c.x / this.zoom
      const wy = this.cam.y + c.y / this.zoom
      if (Math.abs(wx - DJ_SPOT.x) < 60 && wy > DJ_SPOT.y - 90 && wy < DJ_SPOT.y + 8 && Math.hypot(this.p.x - DJ_SPOT.x, this.p.y - DJ_SPOT.y) < 300) {
        this.toggleDj()
        return
      }
    }
    if (e.pointerType === 'touch' && !this.stick) {
      this.canvas.setPointerCapture(e.pointerId)
      this.stick = { id: e.pointerId, ox: c.x, oy: c.y, dx: 0, dy: 0 }
    }
  }
  private onPointerMove = (e: PointerEvent) => {
    this.pointer = this.toCanvas(e)
    if (!this.stick || e.pointerId !== this.stick.id) return
    const c = this.toCanvas(e)
    const dx = c.x - this.stick.ox
    const dy = c.y - this.stick.oy
    const len = Math.hypot(dx, dy)
    const k = len > 50 ? 50 / len : 1
    this.stick.dx = (dx * k) / 50
    this.stick.dy = (dy * k) / 50
  }
  private onPointerUp = (e: PointerEvent) => {
    if (this.stick && e.pointerId === this.stick.id) this.stick = null
  }
  private attach() {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('pointermove', this.onPointerMove)
    this.canvas.addEventListener('pointerup', this.onPointerUp)
    this.canvas.addEventListener('pointercancel', this.onPointerUp)
  }
  private detach() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointercancel', this.onPointerUp)
  }

  // ---------- loop ----------
  private loop = (now: number) => {
    if (!this.running) return
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.update(dt)
    if (this.scene === 'cinema') renderCinema(this)
    else renderHub(this)
    this.raf = requestAnimationFrame(this.loop)
  }

  private spark(kind: HubSpark['kind'], spread = 14) {
    if (this.sparks.length > 140) return
    const colors = ['#ff4fd8', '#7ef1ff', '#ffe27a', '#a855f7', '#38bdf8']
    const a = Math.random() * Math.PI * 2
    const max = kind === 'star' ? 1.1 : kind === 'note' ? 1.4 : 1
    this.sparks.push({
      x: this.p.x + (Math.random() - 0.5) * spread, y: this.p.y - 50,
      vx: kind === 'star' ? Math.cos(a) * 90 : (Math.random() - 0.5) * 24,
      vy: kind === 'star' ? Math.sin(a) * 90 - 60 : -34 - Math.random() * 18,
      life: max, max, color: colors[Math.floor(Math.random() * colors.length)], kind,
    })
  }

  private update(dt: number) {
    this.clock += dt
    this.watchK += ((this.scene === 'cinema' && this.watching ? 1 : 0) - this.watchK) * Math.min(1, dt * 6)
    const p = this.p
    const mv = this.mini ? { ax: 0, ay: 0, len: 0 } : this.moveVector()
    if (this.mini) {
      this.mini.update()
      if (this.mini.done) this.finishMini()
    }
    const cheering = this.emote?.kind === 'cheer'
    if (mv.len > 0.05 && !cheering) {
      if (this.seat !== null) this.standUp()
      if (this.emote) this.emote = null
      const k = Math.min(1, mv.len) / mv.len
      p.x += mv.ax * k * SPEED * dt
      p.y += mv.ay * k * SPEED * dt
      p.step += dt * 11
      if (this.scene === 'cinema') {
        resolve(this.roomSolids, p, 10)
        p.x = Math.max(ROOM_BOUNDS.x0, Math.min(ROOM_BOUNDS.x1, p.x))
        p.y = Math.max(ROOM_BOUNDS.y0, Math.min(ROOM_BOUNDS.y1, p.y))
      } else {
        resolve(this.solids, p, 10)
        p.x = Math.max(16, Math.min(HUB_W - 16, p.x))
        p.y = Math.max(40, Math.min(HUB_H - 16, p.y))
      }
    }
    if (this.emote) {
      this.emote.t += dt
      if (this.emote.t >= this.emote.dur) this.emote = null
    }
    const kind = this.emote?.kind
    this.sparkTimer -= dt
    if (this.sparkTimer <= 0 && kind) {
      if (kind === 'dance') { this.spark('note'); this.sparkTimer = 0.28 }
      else if (kind === 'cheer') { this.spark('star'); this.sparkTimer = 0.08 }
      else if (kind === 'drink') { this.spark('bubble'); this.sparkTimer = 0.2 }
    }
    for (const s of this.sparks) {
      s.x += s.vx * dt
      s.y += s.vy * dt
      if (s.kind === 'star') s.vy += 160 * dt
      s.life -= dt
    }
    this.sparks = this.sparks.filter((s) => s.life > 0)
    updateNpcs(this.npcs, dt)
    if (this.net) {
      this.net.step(dt)
      this.net.send(Math.round(this.p.x), Math.round(this.p.y), this.scene, this.seat, this.emote?.kind ?? null, this.watching)
    }

    const inDisco = this.scene === 'hub' && p.x > DISCO_ZONE.x && p.x < DISCO_ZONE.x + DISCO_ZONE.w && p.y > DISCO_ZONE.y && p.y < DISCO_ZONE.y + DISCO_ZONE.h
    // DJ Mode belongs to Architects Disco: walking out of it switches it off
    if (this.dj && !inDisco) this.setDj(false)
    this.djBoost += ((this.dj ? 1 : 0) - this.djBoost) * Math.min(1, dt * 4)
    this.discoClock += dt * (1 + this.djBoost * 1.3)
    const onFloor = p.x > 650 && p.x < 990 && p.y > 440 && p.y < 690
    const target = kind === 'dance' && onFloor ? 1 : 0
    this.floorBoost += (target - this.floorBoost) * Math.min(1, dt * 3)

    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 5)
    const t = this.cameraTarget()
    const k = Math.min(1, dt * 8)
    this.cam.x += (t.x - this.cam.x) * k
    this.cam.y += (t.y - this.cam.y) * k

    if (this.scene === 'cinema') {
      this.prompt = this.cinemaPrompt()
      const key = `cinema|${this.prompt?.id ?? ''}|${this.prompt?.label ?? ''}`
      if (key !== this.promptKey) {
        this.promptKey = key
        this.areaName = 'ARC CINEMA'
        this.area = null
        this.stall = null
        this.hooks.onInfo({ area: 'ARC CINEMA', kind: 'cinema', stall: null, prompt: this.prompt ? { id: this.prompt.id, label: this.prompt.label } : null })
      }
      return
    }
    const area = areaAt(p.x, p.y)
    const stall = nearStall(p.x, p.y)
    const name = area?.name ?? 'Blue Night Hub'
    const door = nearCinemaDoor(p.x, p.y)
    const nearDj = Math.hypot(p.x - DJ_SPOT.x, p.y - DJ_SPOT.y) < 130
    const onDance = Math.hypot(p.x - DANCE_SPOT.x, p.y - DANCE_SPOT.y) < DANCE_SPOT.r
    const nearArcade = Math.hypot(p.x - ARCADE_CAB.x, p.y - ARCADE_CAB.y) < 64
    this.prompt = this.mini
      ? null
      : door
        ? { id: 'enter', label: 'Enter ARC CINEMA (E)', x: CINEMA_SPOT.x, y: CINEMA_SPOT.y }
        : nearDj
          ? { id: 'dj', label: this.dj ? 'Turn DJ Mode off (E)' : 'Turn the music up (E)', x: DJ_SPOT.x, y: DJ_SPOT.y }
          : onDance
            ? { id: 'dance', label: 'Play Disco Dance (E)', x: DANCE_SPOT.x, y: DANCE_SPOT.y }
            : nearArcade
              ? { id: 'arcade', label: 'Play Arcade Shooting (E)', x: ARCADE_CAB.x, y: ARCADE_CAB.y }
              : null
    const key = `${name}|${stall?.id ?? ''}|${door ? 'enter' : ''}|${nearDj ? (this.dj ? 'dj-on' : 'dj') : ''}|${this.prompt?.id ?? ''}`
    if (key !== this.promptKey) {
      this.promptKey = key
      this.areaName = name
      this.area = area
      this.stall = stall
      this.hooks.onInfo({
        area: name, kind: area?.kind ?? null, stall: stall ? { id: stall.id, name: stall.name } : null,
        prompt: this.prompt ? { id: this.prompt.id, label: this.prompt.label } : null,
      })
    }
  }

  private cinemaPrompt(): Prompt | null {
    const p = this.p
    if (this.seat !== null) {
      const st = SEATS[this.seat]
      return { id: 'watch', label: 'Stand up (E)', x: st.x, y: st.y - 62 }
    }
    const free = seatNear(p.x, p.y, this.takenNow())
    if (free !== null) return { id: 'sit', label: 'Watch the video (E)', x: SEATS[free].x, y: SEATS[free].y - 62 }
    if (nearPopcorn(p.x, p.y)) return { id: 'popcorn', label: 'Popcorn (E)', x: POPCORN_SPOT.x, y: POPCORN_SPOT.y - 40 }
    if (nearExit(p.x, p.y)) return { id: 'exit', label: 'Leave to the Hub (E)', x: EXIT_SPOT.x, y: EXIT_SPOT.y - 40 }
    return null
  }

  private cameraTarget() {
    const vw = VIEW_W / this.zoom
    const vh = VIEW_H / this.zoom
    return {
      x: Math.max(0, Math.min(HUB_W - vw, this.p.x - vw / 2)),
      y: Math.max(0, Math.min(HUB_H - vh, this.p.y - vh / 2 - 20)),
    }
  }

  private snapCamera() {
    const t = this.cameraTarget()
    this.cam.x = t.x
    this.cam.y = t.y
  }
}
