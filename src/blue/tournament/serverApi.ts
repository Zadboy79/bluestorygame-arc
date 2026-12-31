// Talking to the Blue Story game server on Render. The free plan sleeps, so the first call can take about a minute.
export const GAME_SERVER = ((import.meta.env.VITE_GAME_SERVER_URL as string | undefined) ?? '').replace(/\/$/, '')
export const GAME_SERVER_WS = GAME_SERVER.replace(/^http/, 'ws')
export const serverConfigured = GAME_SERVER.length > 0

async function call<T>(path: string, init?: RequestInit, timeoutMs = 20_000): Promise<{ status: number; body: T }> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const res = await fetch(`${GAME_SERVER}${path}`, { ...init, signal: ctl.signal })
    return { status: res.status, body: (await res.json()) as T }
  } finally {
    clearTimeout(timer)
  }
}

export interface SignedScore {
  score: { player: `0x${string}`; week: number; kind: number; id: number; points: number; day: number; nonce: string; expires: string }
  signature: `0x${string}`
}

export type AttestBody =
  | { kind: 'wave'; zone: number; wave: number; kills: number; seconds: number; scoreGained: number }
  | { kind: 'quest'; qid: number; progress: number }
  | { kind: 'minigame'; game: 0 | 1; hits: number; seconds: number }
  | { kind: 'raid' }
  | { kind: 'raidrank' }

export async function requestAttestation(player: string, body: AttestBody): Promise<{ ok: true; signed: SignedScore } | { ok: false; error: string }> {
  if (!serverConfigured) return { ok: false, error: 'no-server' }
  try {
    const res = await call<{ ok: boolean; error?: string; score?: SignedScore['score']; signature?: `0x${string}` }>('/api/attest', { method: 'POST', body: JSON.stringify({ player, ...body }) }, 45_000)
    if (res.body.ok && res.body.score && res.body.signature) return { ok: true, signed: { score: res.body.score, signature: res.body.signature } }
    return { ok: false, error: res.body.error ?? `http-${res.status}` }
  } catch {
    return { ok: false, error: 'unreachable' }
  }
}

export interface BoardRow {
  rank: number
  player: `0x${string}`
  score: number
  sharePct: number
}
export interface Board {
  week: number
  currentWeek: number
  ended: boolean
  finalized: boolean
  pool: string
  players: number
  rows: BoardRow[]
}

export async function fetchBoard(week: number): Promise<Board | null> {
  if (!serverConfigured) return null
  try {
    const res = await call<Board & { ok: boolean }>(`/api/leaderboard?week=${week}`, undefined, 25_000)
    return res.body.ok ? res.body : null
  } catch {
    return null
  }
}

export interface WeekResult {
  ok: boolean
  finalized?: boolean
  error?: string
  week?: number
  winners?: `0x${string}`[]
  signature?: `0x${string}`
}

export async function fetchResult(week: number): Promise<WeekResult> {
  if (!serverConfigured) return { ok: false, error: 'no-server' }
  try {
    return (await call<WeekResult>(`/api/result?week=${week}`, undefined, 30_000)).body
  } catch {
    return { ok: false, error: 'unreachable' }
  }
}
