// The shared Hub: who is in it, where they stand, what they are doing, and one clock for the ARC CINEMA screening.
import { WebSocketServer } from 'ws'

export const hubWss = new WebSocketServer({ noServer: true, maxPayload: 8192 })

const MAX_PLAYERS = 60
const VIDEO_SECONDS = 1159 // 19:19
const players = new Map() // ws -> player
let nextId = 1
let show = { startedAt: null, lastViewerAt: 0 }

const HEX = /^#[0-9a-fA-F]{6}$/
const CHARACTERS = ['hero', 'sam', 'bobbilee', 'silence', 'custom']
const HATS = ['none', 'beanie', 'cap', 'party', 'tophat', 'crown', 'halo']
const OUTFITS = ['none', 'vest', 'cape', 'stars']
const HAIR = ['short', 'long', 'curly', 'spiky', 'bald', 'ponytail']
const SUIT = ['jacket', 'hoodie', 'suit']
const ACC = ['none', 'cap', 'glasses']
const EMOTES = ['hi', 'wave', 'dance', 'cheer', 'drink']
const hex = (v, d) => (typeof v === 'string' && HEX.test(v) ? v : d)
const pick = (v, list, d) => (list.includes(v) ? v : d)
const cleanName = (v) => String(v ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 12)

/** Only known fields with valid values get through, so nobody can push odd data into other people's game. */
export function cleanLook(look) {
  const l = typeof look === 'object' && look ? look : {}
  const out = { primary: hex(l.primary, '#2f80ff'), secondary: hex(l.secondary, '#1b3b8f'), accent: hex(l.accent, '#ffd23f'), character: pick(l.character, CHARACTERS, 'hero') }
  if (HATS.includes(l.hat) && l.hat !== 'none') out.hat = l.hat
  if (OUTFITS.includes(l.outfit) && l.outfit !== 'none') out.outfit = l.outfit
  if (out.character === 'custom') {
    const c = typeof l.custom === 'object' && l.custom ? l.custom : {}
    const spec = {
      name: cleanName(c.name) || 'Me',
      skin: hex(c.skin, '#f5cfa8'),
      hairStyle: pick(c.hairStyle, HAIR, 'short'),
      hairColor: hex(c.hairColor, '#5a3a22'),
      outfit: pick(c.outfit, SUIT, 'hoodie'),
      accessory: pick(c.accessory, ACC, 'none'),
    }
    if (typeof c.face === 'string' && c.face.length === 1024 && /^[A-Za-z0-9+/]+=*$/.test(c.face)) spec.face = c.face
    out.custom = spec
    out.skin = spec.skin
  }
  return out
}

const send = (ws, obj) => ws.readyState === 1 && ws.send(JSON.stringify(obj))
const broadcast = (obj, except) => {
  const text = JSON.stringify(obj)
  for (const [ws] of players) if (ws !== except && ws.readyState === 1) ws.send(text)
}
const publicPlayer = (p) => ({ id: p.id, name: p.name, address: p.address, look: p.look, x: p.x, y: p.y, s: p.s, seat: p.seat, e: p.e, w: p.w })

export const hubCount = () => players.size
export const hubList = () => [...players.values()].filter((p) => p.joined).map(publicPlayer)

hubWss.on('connection', (ws) => {
  if (players.size >= MAX_PLAYERS) {
    send(ws, { type: 'full', message: 'The Hub is full right now.' })
    return ws.close()
  }
  const p = { id: nextId++, joined: false, name: '', address: null, look: cleanLook(null), x: 540, y: 600, s: 'hub', seat: null, e: null, w: false, dirty: false, posAt: 0, posBudget: 12 }
  players.set(ws, p)
  ws.isAlive = true
  ws.on('pong', () => (ws.isAlive = true))
  ws.on('message', (data) => {
    let msg
    try {
      msg = JSON.parse(data.toString())
    } catch {
      return
    }
    if (!msg || typeof msg.type !== 'string') return
    if (msg.type === 'join') {
      p.name = cleanName(msg.name) || 'Player'
      p.address = typeof msg.address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(msg.address) ? msg.address.toLowerCase() : null
      p.look = cleanLook(msg.look)
      const first = !p.joined
      p.joined = true
      send(ws, { type: 'welcome', you: p.id, now: Date.now(), players: hubList(), show })
      broadcast({ type: first ? 'join' : 'profile', player: publicPlayer(p) }, ws)
    } else if (msg.type === 'pos' && p.joined) {
      const now = Date.now()
      p.posBudget = Math.min(15, p.posBudget + ((now - p.posAt) / 1000) * 12)
      p.posAt = now
      if (p.posBudget < 1) return
      p.posBudget -= 1
      const scene = msg.s === 'cinema' ? 'cinema' : 'hub'
      const maxX = scene === 'cinema' ? 960 : 2000
      const maxY = scene === 'cinema' ? 600 : 1200
      const x = Number(msg.x)
      const y = Number(msg.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) return
      p.x = Math.max(0, Math.min(maxX, Math.round(x)))
      p.y = Math.max(0, Math.min(maxY, Math.round(y)))
      p.s = scene
      p.seat = scene === 'cinema' && Number.isInteger(msg.seat) && msg.seat >= 0 && msg.seat < 24 ? msg.seat : null
      p.e = EMOTES.includes(msg.e) ? msg.e : null
      p.w = scene === 'cinema' && p.seat !== null && msg.w === true
      p.dirty = true
    } else if (msg.type === 'ping') {
      send(ws, { type: 'pong', t: msg.t ?? null, now: Date.now() })
    }
  })
  ws.on('close', () => {
    players.delete(ws)
    if (p.joined) broadcast({ type: 'leave', id: p.id })
  })
})

// 10 times a second: send everyone the positions that changed
setInterval(() => {
  const moved = []
  for (const p of players.values()) {
    if (p.dirty) {
      moved.push([p.id, p.x, p.y, p.s, p.seat, p.e, p.w ? 1 : 0])
      p.dirty = false
    }
  }
  if (moved.length) broadcast({ type: 'state', u: moved })
}, 100).unref()

// one screening clock: it starts when the first viewer sits down and runs until the video is over
setInterval(() => {
  const now = Date.now()
  const viewers = [...players.values()].some((p) => p.w)
  const before = show.startedAt
  if (viewers) {
    show.lastViewerAt = now
    if (show.startedAt === null || now - show.startedAt > (VIDEO_SECONDS + 20) * 1000) show.startedAt = now
  } else if (show.startedAt !== null && now - show.lastViewerAt > 60_000) show.startedAt = null
  if (show.startedAt !== before) broadcast({ type: 'show', show, now })
}, 1000).unref()

// drop connections that stopped answering
setInterval(() => {
  for (const [ws] of players) {
    if (!ws.isAlive) {
      ws.terminate()
      continue
    }
    ws.isAlive = false
    ws.ping()
  }
}, 30_000).unref()
