// Weekend Boss Raid: one big boss with a shared HP bar for up to four players. The server keeps the HP and every
// player's damage, so the Tournament points for the raid come from numbers the server counted itself.
import { WebSocketServer } from 'ws'
import { isRaidDay, utcDay } from './chain.mjs'

const MAX_PLAYERS = 4
const BOSS_HP = Number(process.env.RAID_HP) || 1000 // 50 times the HP of the Wave 1 boss (20)
const DURATION_MS = 10 * 60_000
const MAX_DPS = 45
const RANK_POINTS = [100, 60, 40, 20]

export const raidWss = new WebSocketServer({ noServer: true, maxPayload: 1024 })

let room = null
let nextId = 1
const finished = [] // { id, day, won, results: Map(pk -> { damage, rank }), rankPaid: Set }
const damagePaid = new Map() // `${day}:${pk}` -> points already signed

const cleanName = (v) => String(v ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 12) || 'Player'
const cleanAddress = (v) => (typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v) ? v.toLowerCase() : null)
const send = (ws, obj) => ws.readyState === 1 && ws.send(JSON.stringify(obj))

function snapshot() {
  if (!room) return { type: 'raid', state: 'idle', hp: BOSS_HP, maxHp: BOSS_HP, players: [] }
  return {
    type: 'raid',
    state: 'active',
    id: room.id,
    hp: Math.max(0, Math.round(room.hp)),
    maxHp: room.maxHp,
    endsAt: room.endsAt,
    now: Date.now(),
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, damage: Math.round(p.damage) })),
  }
}

function finish(won) {
  if (!room) return
  const ranked = [...room.players.values()].sort((a, b) => b.damage - a.damage)
  const results = new Map()
  ranked.forEach((p, i) => {
    if (p.pk) results.set(p.pk, { damage: Math.round(p.damage), rank: i + 1 })
  })
  finished.push({ id: room.id, day: utcDay(), won, results, rankPaid: new Set() })
  if (finished.length > 30) finished.shift()
  ranked.forEach((p, i) => send(p.ws, { type: 'end', won, rank: i + 1, damage: Math.round(p.damage), players: ranked.map((q) => ({ name: q.name, damage: Math.round(q.damage) })) }))
  room = null
}

setInterval(() => {
  if (!room) return
  if (room.hp <= 0) return finish(true)
  if (Date.now() > room.endsAt) return finish(false)
  const snap = snapshot()
  for (const p of room.players.values()) send(p.ws, snap)
}, 500).unref()

raidWss.on('connection', (ws) => {
  if (!isRaidDay(utcDay())) {
    send(ws, { type: 'closed', message: 'Boss Raids are open on Saturday and Sunday (UTC).' })
    return ws.close()
  }
  let me = null
  ws.on('message', (data) => {
    let msg
    try {
      msg = JSON.parse(data.toString())
    } catch {
      return
    }
    if (msg?.type === 'join' && !me) {
      if (!room) room = { id: nextId++, hp: BOSS_HP, maxHp: BOSS_HP, startedAt: Date.now(), endsAt: Date.now() + DURATION_MS, players: new Map() }
      if (room.players.size >= MAX_PLAYERS) return send(ws, { type: 'full', message: 'This raid already has 4 players. Try again in a moment.' })
      me = { id: room.players.size + 1 + Math.floor(Math.random() * 1000) * 10, ws, name: cleanName(msg.name), pk: cleanAddress(msg.address), damage: 0, allowed: 20, lastAt: Date.now() }
      room.players.set(ws, me)
      send(ws, { ...snapshot(), type: 'joined', you: me.id })
    } else if (msg?.type === 'dmg' && me && room?.players.has(ws)) {
      const n = Number(msg.n)
      if (!Number.isFinite(n) || n <= 0) return
      const now = Date.now()
      me.allowed = Math.min(60, me.allowed + ((now - me.lastAt) / 1000) * MAX_DPS)
      me.lastAt = now
      const take = Math.min(n, me.allowed, 120)
      me.allowed -= take
      me.damage += take
      room.hp -= take
    }
  })
  ws.on('close', () => {
    if (!room || !me) return
    room.players.delete(ws)
    if (room.players.size === 0) {
      // everyone left: keep the damage for the points, and open a fresh raid for the next player
      finished.push({ id: room.id, day: utcDay(), won: false, results: new Map(me.pk ? [[me.pk, { damage: Math.round(me.damage), rank: 1 }]] : []), rankPaid: new Set() })
      room = null
    }
  })
})

/** Tournament points from raid damage (one point per 4 damage), signed in pieces of at most 300. */
export function claimRaidDamage(pk) {
  const day = utcDay()
  let total = 0
  for (const r of finished) if (r.day === day) total += r.results.get(pk)?.damage ?? 0
  if (room) for (const p of room.players.values()) if (p.pk === pk) total += p.damage
  const owed = Math.floor(total / 4) - (damagePaid.get(`${day}:${pk}`) ?? 0)
  const points = Math.max(0, Math.min(300, owed))
  if (points > 0) damagePaid.set(`${day}:${pk}`, (damagePaid.get(`${day}:${pk}`) ?? 0) + points)
  return points
}

/** +100, +60, +40, +20 for the four biggest damage dealers of a raid that was won. */
export function claimRaidRank(pk) {
  const day = utcDay()
  for (let i = finished.length - 1; i >= 0; i--) {
    const r = finished[i]
    if (r.day !== day || !r.won || r.rankPaid.has(pk)) continue
    const mine = r.results.get(pk)
    if (mine && mine.rank <= 4) {
      r.rankPaid.add(pk)
      return RANK_POINTS[mine.rank - 1]
    }
  }
  return 0
}

export const raidInfo = () => ({ open: isRaidDay(utcDay()), players: room ? room.players.size : 0, hp: room ? Math.round(room.hp) : BOSS_HP, maxHp: BOSS_HP })
