// Checks what the game reports and, when it looks plausible, signs the points. The browser is never trusted on its own:
// every award is capped here and again in the contract, and quests, minigames and raids are limited per day.
import { KINDS, signScore } from './sign.mjs'
import { currentWeek, isJoined, miniDayUsed, miniUsed, questMask, utcDay, isRaidDay } from './chain.mjs'
import { claimRaidDamage, claimRaidRank } from './raid.mjs'

const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const buckets = new Map()
/** True when `key` made more than `max` requests in the last `windowMs`. */
export function limited(key, max, windowMs) {
  const now = Date.now()
  const list = (buckets.get(key) ?? []).filter((t) => now - t < windowMs)
  list.push(now)
  buckets.set(key, list)
  return list.length > max
}
setInterval(() => {
  const now = Date.now()
  for (const [k, v] of buckets) if (!v.some((t) => now - t < 600_000)) buckets.delete(k)
}, 120_000).unref()

const lastWaveAt = new Map()
const lastMiniAt = new Map()
const questsToday = new Map()
const int = (v, lo, hi) => (Number.isFinite(v) && Number.isInteger(v) && v >= lo && v <= hi ? v : null)
const fail = (status, error) => ({ status, body: { ok: false, error } })

export async function handleAttest(body, ip) {
  if (typeof body !== 'object' || body === null) return fail(400, 'bad-request')
  const player = typeof body.player === 'string' && ADDRESS.test(body.player) ? body.player : null
  if (!player) return fail(400, 'bad-player')
  if (limited(`ip:${ip}`, 150, 600_000) || limited(`p:${player.toLowerCase()}`, 45, 600_000)) return fail(429, 'slow-down')
  const kind = body.kind
  if (!(kind in KINDS)) return fail(400, 'bad-kind')

  let week
  try {
    week = await currentWeek()
    if (!(await isJoined(week, player))) return fail(403, 'not-joined')
  } catch {
    return fail(503, 'chain-unavailable')
  }
  const day = utcDay()
  const pk = player.toLowerCase()
  let id = 0
  let points = 0

  try {
    if (kind === 'wave') {
      const wave = int(body.wave, 1, 99)
      const zone = int(body.zone, 0, 2)
      const kills = int(body.kills, 0, 400)
      const seconds = int(body.seconds, 0, 3600)
      const gained = int(body.scoreGained, 0, 20000)
      if (wave === null || zone === null || kills === null || seconds === null || gained === null) return fail(400, 'bad-wave')
      if (seconds < 15 || kills < 3) return fail(422, 'too-quick')
      if (kills > seconds * 5 + 12) return fail(422, 'implausible-kills')
      if (gained > kills * 70 + 180 * wave + 250) return fail(422, 'implausible-score')
      const last = lastWaveAt.get(pk) ?? 0
      if (Date.now() - last < 12_000) return fail(429, 'slow-down')
      lastWaveAt.set(pk, Date.now())
      points = Math.max(1, Math.min(500, Math.round(gained * 0.6)))
    } else if (kind === 'quest') {
      id = int(body.qid, 0, 2) ?? -1
      if (id < 0) return fail(400, 'bad-quest')
      const progress = int(body.progress, 0, 100000) ?? 0
      const need = [50, 1, 1][id]
      if (progress < need) return fail(422, 'not-finished')
      if ((await questMask(player, day)) & (1 << id)) return fail(409, 'already-done')
      const key = `${pk}:${day}`
      const used = questsToday.get(key) ?? 0
      if (used >= 6) return fail(429, 'slow-down')
      questsToday.set(key, used + 1)
      points = 10
    } else if (kind === 'minigame') {
      id = int(body.game, 0, 1) ?? -1
      const hits = int(body.hits, 0, 1000)
      const seconds = int(body.seconds, 0, 120)
      if (id < 0 || hits === null || seconds === null) return fail(400, 'bad-minigame')
      if (seconds < 24 || seconds > 45) return fail(422, 'implausible-time')
      if (hits > (id === 0 ? Math.floor(seconds * 2.2) : 30)) return fail(422, 'implausible-hits')
      if (Date.now() - (lastMiniAt.get(pk) ?? 0) < 20_000) return fail(429, 'slow-down')
      const [gameUsed, dayUsed] = await Promise.all([miniUsed(player, day, id), miniDayUsed(player, day)])
      points = Math.min(hits, 20, 20 - gameUsed, 40 - dayUsed)
      if (points <= 0) return fail(409, 'cap-reached')
      lastMiniAt.set(pk, Date.now())
    } else if (kind === 'raid') {
      if (!isRaidDay(day)) return fail(409, 'no-raid-today')
      points = claimRaidDamage(pk)
      if (points <= 0) return fail(409, 'no-damage')
    } else {
      if (!isRaidDay(day)) return fail(409, 'no-raid-today')
      points = claimRaidRank(pk)
      if (points <= 0) return fail(409, 'no-rank-bonus')
    }
  } catch {
    return fail(503, 'chain-unavailable')
  }

  const signed = await signScore({ player, week, kind: KINDS[kind], id, points, day })
  return { status: 200, body: { ok: true, week, ...signed } }
}
