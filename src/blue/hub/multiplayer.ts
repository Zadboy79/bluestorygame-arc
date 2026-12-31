// The shared Hub, client side: connects to the game server, sends where you are and what you do (10 times a second),
// and keeps the other players. If the server is asleep or unreachable the Hub simply stays as it is, with the townsfolk only.
import { GAME_SERVER, GAME_SERVER_WS, serverConfigured } from '../tournament/serverApi'
import type { Look } from '../voxel'

export interface Remote {
  id: number
  name: string
  address: string | null
  look: Look
  /** Where the player is now (smoothed) and where the server last said they are. */
  x: number
  y: number
  tx: number
  ty: number
  scene: 'hub' | 'cinema'
  seat: number | null
  emote: string | null
  watching: boolean
  /** Seconds since this player last moved, to pick a walking or standing pose. */
  idle: number
}

export type NetStatus = 'off' | 'waking' | 'connecting' | 'online'
export interface Show {
  startedAt: number | null
}

interface WirePlayer {
  id: number
  name: string
  address: string | null
  look: Look
  x: number
  y: number
  s: 'hub' | 'cinema'
  seat: number | null
  e: string | null
  w: boolean
}

export class HubNet {
  status: NetStatus = serverConfigured ? 'waking' : 'off'
  remotes = new Map<number, Remote>()
  show: Show = { startedAt: null }
  you = 0
  /** Fires when players come, go or the connection changes. */
  onChange: () => void = () => {}
  private ws: WebSocket | null = null
  private closed = false
  private retry = 0
  private offset = 0
  private lastSend = 0
  private timers: number[] = []
  private profile: { name: string; address: string | null; look: Look } | null = null

  /** Estimated server time in milliseconds. */
  serverNow() {
    return Date.now() + this.offset
  }

  /** Where the shared screening is right now, in seconds into the video (0 when nobody has started it). */
  showSeconds(): number {
    if (this.show.startedAt === null) return 0
    return Math.max(0, (this.serverNow() - this.show.startedAt) / 1000)
  }

  get count() {
    return this.remotes.size + (this.status === 'online' ? 1 : 0)
  }

  start(profile: { name: string; address: string | null; look: Look }) {
    this.profile = profile
    if (!serverConfigured) return
    void this.connect()
  }

  stop() {
    this.closed = true
    this.timers.forEach((t) => clearInterval(t))
    this.ws?.close()
    this.remotes.clear()
    this.status = 'off'
  }

  /** You changed your look or name. */
  updateProfile(profile: { name: string; address: string | null; look: Look }) {
    this.profile = profile
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type: 'join', ...profile }))
  }

  private async connect() {
    if (this.closed) return
    this.status = 'waking'
    this.onChange()
    // a free Render server sleeps: a plain request wakes it up, then the live connection follows
    try {
      await fetch(`${GAME_SERVER}/health`, { signal: AbortSignal.timeout(70_000) })
    } catch {
      return this.again()
    }
    if (this.closed) return
    this.status = 'connecting'
    this.onChange()
    const ws = new WebSocket(`${GAME_SERVER_WS}/hub`)
    this.ws = ws
    ws.onopen = () => {
      this.retry = 0
      if (this.profile) ws.send(JSON.stringify({ type: 'join', ...this.profile }))
      const t0 = Date.now()
      ws.send(JSON.stringify({ type: 'ping', t: t0 }))
      this.timers.push(window.setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ type: 'ping', t: Date.now() })), 10_000))
    }
    ws.onmessage = (e) => this.handle(JSON.parse(String(e.data)) as Record<string, unknown>)
    ws.onclose = () => {
      this.timers.forEach((t) => clearInterval(t))
      this.timers = []
      this.remotes.clear()
      this.status = 'waking'
      this.onChange()
      this.again()
    }
    ws.onerror = () => ws.close()
  }

  private again() {
    if (this.closed) return
    this.retry += 1
    window.setTimeout(() => void this.connect(), Math.min(20_000, 2000 * this.retry))
  }

  private add(p: WirePlayer) {
    if (p.id === this.you) return
    const old = this.remotes.get(p.id)
    this.remotes.set(p.id, {
      id: p.id,
      name: p.name,
      address: p.address,
      look: p.look,
      x: old?.x ?? p.x,
      y: old?.y ?? p.y,
      tx: p.x,
      ty: p.y,
      scene: p.s,
      seat: p.seat,
      emote: p.e,
      watching: p.w,
      idle: old?.idle ?? 9,
    })
  }

  private handle(m: Record<string, unknown>) {
    switch (m.type) {
      case 'welcome': {
        this.you = m.you as number
        this.offset = (m.now as number) - Date.now()
        this.remotes.clear()
        for (const p of m.players as WirePlayer[]) this.add(p)
        this.show = (m.show as Show) ?? { startedAt: null }
        this.status = 'online'
        break
      }
      case 'join':
      case 'profile':
        this.add(m.player as WirePlayer)
        break
      case 'leave':
        this.remotes.delete(m.id as number)
        break
      case 'state': {
        for (const u of m.u as [number, number, number, 'hub' | 'cinema', number | null, string | null, number][]) {
          const r = this.remotes.get(u[0])
          if (!r) continue
          if (r.tx !== u[1] || r.ty !== u[2]) r.idle = 0
          r.tx = u[1]
          r.ty = u[2]
          if (r.scene !== u[3]) {
            r.scene = u[3]
            r.x = u[1]
            r.y = u[2]
          }
          r.seat = u[4]
          r.emote = u[5]
          r.watching = u[6] === 1
        }
        return
      }
      case 'show':
        this.show = m.show as Show
        this.offset = (m.now as number) - Date.now()
        break
      case 'pong':
        // half the round trip is the delay of the server's clock reading
        this.offset = (m.now as number) + (Date.now() - (m.t as number)) / 2 - Date.now()
        return
      case 'full':
        this.status = 'off'
        break
    }
    this.onChange()
  }

  /** Called every frame; sends at most 10 updates a second. */
  send(x: number, y: number, scene: 'hub' | 'cinema', seat: number | null, emote: string | null, watching: boolean) {
    const now = performance.now()
    if (this.ws?.readyState !== 1 || this.status !== 'online' || now - this.lastSend < 100) return
    this.lastSend = now
    this.ws.send(JSON.stringify({ type: 'pos', x, y, s: scene, seat, e: emote, w: watching }))
  }

  /** Smooths the other players toward where the server says they are. */
  step(dt: number) {
    const k = Math.min(1, dt * 10)
    for (const r of this.remotes.values()) {
      r.x += (r.tx - r.x) * k
      r.y += (r.ty - r.y) * k
      r.idle += dt
    }
  }
}
