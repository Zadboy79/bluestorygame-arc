// Battle Pass: 30-day seasons, 10 levels. Season Points come from playing (waves, daily quests, boss raids, Hub mini-games).
// Buying things in the Shop never gives Season Points. Progress is kept in this browser, per wallet.
export const SEASON_DAYS = 30
// Season 0 started on Monday 28 December 2026, 00:00 UTC.
const EPOCH = Date.UTC(2026, 11, 28)
const DAY = 86_400_000

export function seasonInfo(now = Date.now()) {
  const index = Math.max(0, Math.floor((now - EPOCH) / (SEASON_DAYS * DAY)))
  const start = EPOCH + index * SEASON_DAYS * DAY
  const end = start + SEASON_DAYS * DAY
  return { index, start, end, daysLeft: Math.max(0, Math.ceil((end - now) / DAY)) }
}

/** Season Points needed to reach levels 1 to 10. Level 1 is free for everyone. */
export const LEVEL_POINTS = [0, 60, 150, 280, 450, 650, 900, 1200, 1550, 2000]

export type PassKind = 'hat' | 'outfit' | 'bullets' | 'trail'
export interface PassReward {
  level: number
  name: string
  kind: PassKind
  id: string
}

/** What each level unlocks. Hats and outfits fit Sam, Bobbilee, Tim and the others; bullets and trail are gun and effect skins. */
export const PASS_REWARDS: PassReward[] = [
  { level: 1, name: 'Beanie', kind: 'hat', id: 'beanie' },
  { level: 2, name: 'Cap', kind: 'hat', id: 'cap' },
  { level: 3, name: 'Neon vest', kind: 'outfit', id: 'vest' },
  { level: 4, name: 'Party hat', kind: 'hat', id: 'party' },
  { level: 5, name: 'Neon bullets', kind: 'bullets', id: 'neon' },
  { level: 6, name: 'Hero cape', kind: 'outfit', id: 'cape' },
  { level: 7, name: 'Top hat', kind: 'hat', id: 'tophat' },
  { level: 8, name: 'Star jacket', kind: 'outfit', id: 'stars' },
  { level: 9, name: 'Sparkle trail', kind: 'trail', id: 'sparkle' },
  { level: 10, name: 'Crown', kind: 'hat', id: 'crown' },
]

export function levelFor(points: number): number {
  let level = 1
  LEVEL_POINTS.forEach((need, i) => {
    if (points >= need) level = i + 1
  })
  return level
}

export function progressFor(points: number) {
  const level = levelFor(points)
  const from = LEVEL_POINTS[level - 1]
  const to = LEVEL_POINTS[level] ?? from
  return { level, points, from, to, pct: level >= 10 ? 100 : Math.round(((points - from) / (to - from)) * 100) }
}

/** The pass level that unlocks a cosmetic, or 0 when the pass does not offer it. */
export const passLevelOf = (kind: PassKind, id: string): number => PASS_REWARDS.find((r) => r.kind === kind && r.id === id)?.level ?? 0

const key = (address: string) => `bluestory:season:${seasonInfo().index}:${address.toLowerCase()}`
const listeners = new Set<() => void>()
export const subscribePass = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

export function loadSeasonPoints(address: string | undefined): number {
  if (!address) return 0
  try {
    return Math.max(0, Number(localStorage.getItem(key(address))) || 0)
  } catch {
    return 0
  }
}

export function addSeasonPoints(address: string | undefined, points: number) {
  if (!address || points <= 0) return
  try {
    localStorage.setItem(key(address), String(loadSeasonPoints(address) + Math.round(points)))
  } catch {
    // storage unavailable: the bar just will not move
  }
  listeners.forEach((fn) => fn())
}
