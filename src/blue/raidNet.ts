// The weekend Boss Raid, client side: one shared Boss HP bar kept by the game server for up to four players.
// The server counts each player's damage itself, which is what the Tournament points for the raid come from.
import { GAME_SERVER, GAME_SERVER_WS, serverConfigured } from './tournament/serverApi'

export interface RaidSnapshot {
  hp: number
  maxHp: number
  endsAt: number
  players: { id: number; name: string; damage: number }[]
}
export interface RaidEnd {
  won: boolean
  rank: number
  damage: number
}
export type RaidStatus = 'connecting' | 'in' | 'full' | 'closed' | 'offline'

export class RaidNet {
  status: RaidStatus = serverConfigured ? 'connecting' : 'offline'
  snapshot: RaidSnapshot | null = null
  end: RaidEnd | null = null
  message = ''
  you = 0
  private ws: WebSocket | null = null
  private closed = false

  start(name: string, address: string | undefined) {
    if (!serverConfigured) {
      this.message = 'The game server is not set up for this build.'
      return
    }
    void this.connect(name, address)
  }

  private async connect(name: string, address: string | undefined) {
    try {
      // a sleeping free server wakes up on the first plain request
      await fetch(`${GAME_SERVER}/health`, { signal: AbortSignal.timeout(70_000) })
    } catch {
      this.status = 'offline'
      this.message = 'The game server did not answer. Try again in a minute.'
      return
    }
    if (this.closed) return
    const ws = new WebSocket(`${GAME_SERVER_WS}/raid`)
    this.ws = ws
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', name, address }))
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as Record<string, unknown> & { message?: string }
      if (m.type === 'joined') {
        this.status = 'in'
        this.you = m.you as number
        this.snapshot = m as unknown as RaidSnapshot
      } else if (m.type === 'raid' && this.status === 'in') this.snapshot = m as unknown as RaidSnapshot
      else if (m.type === 'end') this.end = { won: Boolean(m.won), rank: Number(m.rank), damage: Number(m.damage) }
      else if (m.type === 'full') {
        this.status = 'full'
        this.message = m.message ?? 'This raid is full.'
      } else if (m.type === 'closed') {
        this.status = 'closed'
        this.message = m.message ?? 'Boss Raids are open on Saturday and Sunday (UTC).'
      }
    }
    ws.onclose = () => {
      if (!this.closed && this.status === 'in' && !this.end) {
        this.status = 'offline'
        this.message = 'The connection to the raid was lost.'
      }
    }
  }

  sendDamage(n: number) {
    if (this.ws?.readyState === 1 && n > 0) this.ws.send(JSON.stringify({ type: 'dmg', n }))
  }

  stop() {
    this.closed = true
    this.ws?.close()
  }
}
