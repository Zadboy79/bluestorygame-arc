// Two Hub mini-games, free to play. Each hit is +1 Tournament Score: up to +20 a day per game and +40 a day in all.
// Disco Dance: press the arrow keys on the beat of the Hub music. Arcade Shooting: hit the targets for 30 seconds.
import { audio } from '../audio'

type Ctx = CanvasRenderingContext2D

export type MiniKind = 'dance' | 'arcade'
export interface MiniResult {
  kind: MiniKind
  hits: number
  seconds: number
}

const DIRS = ['left', 'down', 'up', 'right'] as const
const KEY_TO_DIR: Record<string, number> = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3, KeyA: 0, KeyS: 1, KeyW: 2, KeyD: 3 }
const COLORS = ['#ff4fd8', '#38bdf8', '#ffe27a', '#a855f7']
const W = 960
const H = 600
const SECONDS = 30
const HIT_WINDOW = 0.3 // beats on either side of a note

interface Note {
  beat: number
  dir: number
  state: 'pending' | 'hit' | 'miss'
}
interface Target {
  x: number
  y: number
  born: number
  hit: boolean
}
interface Pop {
  x: number
  y: number
  t: number
  text: string
  color: string
}

export class MiniGame {
  hits = 0
  misses = 0
  done = false
  private t0 = performance.now()
  private notes: Note[] = []
  private targets: Target[] = []
  private pops: Pop[] = []
  private nextSpawn = 0.8
  private startBeat = 0
  private fallbackBpm = 122

  constructor(
    public kind: MiniKind,
    seed = Date.now(),
  ) {
    if (kind === 'dance') {
      const bpm = audio.bpmNow()
      this.fallbackBpm = bpm
      const now = this.beat()
      this.startBeat = Math.ceil(now + 4)
      let s = seed % 2147483647 || 7
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
      const count = Math.ceil((SECONDS * bpm) / 60)
      let last = -1
      for (let i = 0; i < count; i++) {
        let d = Math.floor(rnd() * 4)
        if (d === last && rnd() < 0.6) d = (d + 1 + Math.floor(rnd() * 3)) % 4
        last = d
        this.notes.push({ beat: this.startBeat + i, dir: d, state: 'pending' })
      }
    }
  }

  /** Seconds since the game began. */
  get elapsed() {
    return (performance.now() - this.t0) / 1000
  }

  /** The music's beat, or a steady clock at the same tempo when the music cannot be followed. */
  private beat(): number {
    return audio.beatNow() ?? (this.elapsed * this.fallbackBpm) / 60
  }

  result(): MiniResult {
    return { kind: this.kind, hits: this.kind === 'arcade' ? Math.min(30, this.hits) : this.hits, seconds: Math.max(24, Math.min(45, Math.round(this.elapsed))) }
  }

  update() {
    if (this.done) return
    if (this.kind === 'dance') {
      const b = this.beat()
      for (const n of this.notes) if (n.state === 'pending' && b > n.beat + HIT_WINDOW) {
        n.state = 'miss'
        this.misses += 1
      }
      if (b > this.notes[this.notes.length - 1].beat + 1) this.done = true
    } else {
      const t = this.elapsed
      if (t >= this.nextSpawn && t < SECONDS - 1.2) {
        this.targets.push({ x: 190 + Math.random() * 580, y: 150 + Math.random() * 280, born: t, hit: false })
        this.nextSpawn = t + 0.95 + Math.random() * 0.25
      }
      this.targets = this.targets.filter((g) => g.hit || t - g.born < 1.7)
      if (t >= SECONDS) this.done = true
    }
    this.pops = this.pops.filter((p) => performance.now() / 1000 - p.t < 0.6)
  }

  press(code: string) {
    if (this.kind !== 'dance' || this.done) return
    const dir = KEY_TO_DIR[code]
    if (dir === undefined) return
    const b = this.beat()
    let best: Note | null = null
    for (const n of this.notes) if (n.state === 'pending' && n.dir === dir && Math.abs(n.beat - b) <= HIT_WINDOW && (!best || Math.abs(n.beat - b) < Math.abs(best.beat - b))) best = n
    const x = 480 + (dir - 1.5) * 96
    if (best) {
      best.state = 'hit'
      this.hits += 1
      this.pops.push({ x, y: 440, t: performance.now() / 1000, text: Math.abs(best.beat - b) < 0.12 ? 'Perfect +1' : 'Good +1', color: '#7ef1b3' })
    } else this.pops.push({ x, y: 440, t: performance.now() / 1000, text: 'Off beat', color: '#ff7a8a' })
  }

  click(x: number, y: number) {
    if (this.kind !== 'arcade' || this.done) return
    const t = this.elapsed
    const target = this.targets.find((g) => !g.hit && Math.hypot(g.x - x, g.y - y) < 32)
    if (target) {
      target.hit = true
      this.hits += 1
      this.pops.push({ x: target.x, y: target.y, t: performance.now() / 1000, text: '+1', color: '#ffe27a' })
      setTimeout(() => (this.targets = this.targets.filter((g) => g !== target)), 180)
    } else if (t > 0.5) this.misses += 1
  }

  draw(ctx: Ctx, pointer: { x: number; y: number }) {
    ctx.save()
    ctx.fillStyle = 'rgba(8,4,28,0.72)'
    ctx.fillRect(0, 0, W, H)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const left = Math.max(0, SECONDS - (this.kind === 'arcade' ? this.elapsed : Math.max(0, this.elapsed - 3)))
    ctx.fillStyle = '#ffffff'
    ctx.font = '800 22px "Space Grotesk", sans-serif'
    ctx.fillText(this.kind === 'dance' ? 'DISCO DANCE' : 'ARCADE SHOOTING', W / 2, 48)
    ctx.font = '700 15px "DM Sans", sans-serif'
    ctx.fillStyle = '#7ef1ff'
    ctx.fillText(`${this.hits} ${this.hits === 1 ? 'hit' : 'hits'} · ${Math.ceil(left)}s · Esc to stop`, W / 2, 76)
    if (this.kind === 'dance') this.drawDance(ctx)
    else this.drawArcade(ctx, pointer)
    for (const p of this.pops) {
      const age = performance.now() / 1000 - p.t
      ctx.globalAlpha = Math.max(0, 1 - age / 0.6)
      ctx.fillStyle = p.color
      ctx.font = '800 17px "DM Sans", sans-serif'
      ctx.fillText(p.text, p.x, p.y - age * 40)
    }
    ctx.restore()
  }

  private drawDance(ctx: Ctx) {
    const b = this.beat()
    const lineY = 470
    const per = 96
    ctx.fillStyle = 'rgba(255,255,255,0.07)'
    ctx.fillRect(480 - 2 * per, 110, 4 * per, 400)
    for (let d = 0; d < 4; d++) {
      const x = 480 + (d - 1.5) * per
      ctx.strokeStyle = COLORS[d]
      ctx.lineWidth = 3
      ctx.globalAlpha = 0.9
      arrow(ctx, x, lineY, DIRS[d], 30, false)
      ctx.globalAlpha = 1
    }
    for (const n of this.notes) {
      const dy = (n.beat - b) * 80
      if (dy > 380 || dy < -80 || n.state === 'miss') continue
      const x = 480 + (n.dir - 1.5) * per
      ctx.fillStyle = n.state === 'hit' ? '#7ef1b3' : COLORS[n.dir]
      ctx.globalAlpha = n.state === 'hit' ? 0.4 : 1
      arrow(ctx, x, lineY - dy, DIRS[n.dir], 26, true)
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = '#ffffff'
    ctx.font = '600 13px "DM Sans", sans-serif'
    ctx.fillText('Press the arrow keys (or W A S D) when an arrow reaches the circle, in time with the music', W / 2, 540)
  }

  private drawArcade(ctx: Ctx, pointer: { x: number; y: number }) {
    ctx.strokeStyle = '#ff4fd8'
    ctx.lineWidth = 4
    ctx.strokeRect(150, 110, 660, 350)
    ctx.fillStyle = 'rgba(20,12,60,0.85)'
    ctx.fillRect(150, 110, 660, 350)
    const t = this.elapsed
    for (const g of this.targets) {
      const life = Math.min(1, (t - g.born) / 1.7)
      const r = 30 - life * 6
      ctx.globalAlpha = g.hit ? 0.35 : 1
      for (const [k, col] of [[1, '#ff4fd8'], [0.66, '#ffffff'], [0.33, '#ffe27a']] as const) {
        ctx.fillStyle = col
        ctx.beginPath()
        ctx.arc(g.x, g.y, r * k, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    ctx.strokeStyle = '#7ef1ff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(pointer.x, pointer.y, 14, 0, Math.PI * 2)
    ctx.moveTo(pointer.x - 22, pointer.y)
    ctx.lineTo(pointer.x + 22, pointer.y)
    ctx.moveTo(pointer.x, pointer.y - 22)
    ctx.lineTo(pointer.x, pointer.y + 22)
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.font = '600 13px "DM Sans", sans-serif'
    ctx.fillText('Click or tap the targets before they fade. No gun in the Hub: it is a light-up arcade game.', W / 2, 500)
  }
}

function arrow(ctx: Ctx, x: number, y: number, dir: (typeof DIRS)[number], size: number, fill: boolean) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate({ left: Math.PI, down: Math.PI / 2, up: -Math.PI / 2, right: 0 }[dir])
  ctx.beginPath()
  ctx.moveTo(size, 0)
  ctx.lineTo(-size * 0.2, -size)
  ctx.lineTo(-size * 0.2, -size * 0.45)
  ctx.lineTo(-size, -size * 0.45)
  ctx.lineTo(-size, size * 0.45)
  ctx.lineTo(-size * 0.2, size * 0.45)
  ctx.lineTo(-size * 0.2, size)
  ctx.closePath()
  if (fill) ctx.fill()
  else ctx.stroke()
  ctx.restore()
}
