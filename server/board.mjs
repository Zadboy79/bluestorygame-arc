// Weekly leaderboard and the end-of-week result. Both are computed from the contract, so this server keeps no data.
import { currentWeek, isFinalized, weekSnapshot, TEST_MODE } from './chain.mjs'
import { signResult } from './sign.mjs'

const cache = new Map()
const settled = new Map() // week -> signed result. Once a week is over its scores can never change.

const SHARE = [40, 25, 15, ...Array(7).fill(20 / 7)]
const sortRows = (entries) =>
  entries
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score || a.at - b.at || a.player.toLowerCase().localeCompare(b.player.toLowerCase()))

export async function leaderboard(week) {
  const hit = cache.get(week)
  if (hit && hit.until > Date.now()) return hit.body
  const [now, snap] = await Promise.all([currentWeek(), weekSnapshot(week)])
  const rows = sortRows(snap.entries)
    .slice(0, 100)
    .map((e, i) => ({ rank: i + 1, player: e.player, score: e.score, sharePct: i < 10 ? Number(SHARE[i].toFixed(2)) : 0 }))
  const body = { ok: true, week, currentWeek: now, ended: week < now, finalized: snap.finalized, pool: snap.pool.toString(), players: snap.players ?? 0, rows }
  cache.set(week, { until: Date.now() + 20_000, body })
  return body
}

/** The top 10 of a finished week, worked out once here and signed for the contract to pay. */
export async function weekResult(week) {
  const now = await currentWeek()
  if (week >= now) return { ok: false, error: 'week-not-ended' }
  if (await isFinalized(week)) return { ok: true, finalized: true, week }
  if (settled.has(week)) return settled.get(week)
  const snap = await weekSnapshot(week)
  if (snap.finalized) return { ok: true, finalized: true, week }
  const top = sortRows(snap.entries).slice(0, 10)
  if (top.length === 0) return { ok: false, error: 'no-winners' }
  const signed = await signResult(week, top.map((e) => e.player))
  const body = { ok: true, finalized: false, ...signed, scores: top.map((e) => e.score) }
  if (!TEST_MODE) settled.set(week, body)
  return body
}
