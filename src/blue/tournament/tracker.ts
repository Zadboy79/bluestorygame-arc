// Counts what you do in the game (zombies shot, waves cleared, Hub visits, mini-games), keeps the three daily quests,
// and asks the game server to sign the points. The server checks the numbers; the contract checks them again.
import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { addPending } from './pending'
import { addSeasonPoints } from './pass'
import { requestAttestation, type AttestBody } from './serverApi'

export const QUESTS = [
  { id: 0, label: 'Shoot 50 zombies', need: 50 },
  { id: 1, label: 'Clear 1 Wave', need: 1 },
  { id: 2, label: 'Visit the Hub 1 time', need: 1 },
] as const

export interface QuestState {
  day: number
  kills: number
  waves: number
  hub: boolean
  /** Finished today. */
  done: boolean[]
  /** The server already signed the points for this quest. */
  asked: boolean[]
}

const today = () => Math.floor(Date.now() / 86_400_000)
const fresh = (): QuestState => ({ day: today(), kills: 0, waves: 0, hub: false, done: [false, false, false], asked: [false, false, false] })
const storeKey = (address: string) => `bluestory:quests:${address.toLowerCase()}`

const ctx: { address?: string; joined: boolean } = { joined: false }
let state: QuestState = fresh()
let version = 0
const listeners = new Set<() => void>()
const emit = () => {
  version += 1
  state = { ...state, done: [...state.done], asked: [...state.asked] }
  listeners.forEach((fn) => fn())
}

function load(address: string | undefined): QuestState {
  if (!address) return fresh()
  try {
    const v = JSON.parse(localStorage.getItem(storeKey(address)) ?? 'null') as QuestState | null
    if (v && v.day === today() && Array.isArray(v.done) && Array.isArray(v.asked)) return v
  } catch {
    // a broken record starts the day again
  }
  return fresh()
}

function persist() {
  if (!ctx.address) return
  try {
    localStorage.setItem(storeKey(ctx.address), JSON.stringify(state))
  } catch {
    // storage unavailable
  }
}

const progressOf = (id: number) => (id === 0 ? state.kills : id === 1 ? state.waves : state.hub ? 1 : 0)

let lastToast = 0
const toastReady = (points: number) => {
  if (Date.now() - lastToast < 45_000) return
  lastToast = Date.now()
  toast.success(`+${points} Tournament points are ready. Open the Tournament tab and press Sync before midnight UTC.`)
}

const inflight = new Set<string>()
async function ask(body: AttestBody, label: string, onOk?: (points: number) => void): Promise<'ok' | 'final' | 'retry'> {
  const address = ctx.address
  if (!address || !ctx.joined) return 'final'
  const key = `${label}:${state.day}`
  if (inflight.has(key)) return 'retry'
  inflight.add(key)
  try {
    const res = await requestAttestation(address, body)
    if (res.ok) {
      addPending(address, res.signed)
      onOk?.(res.signed.score.points)
      toastReady(res.signed.score.points)
      return 'ok'
    }
    return ['unreachable', 'slow-down', 'chain-unavailable', 'no-server'].includes(res.error) ? 'retry' : 'final'
  } finally {
    inflight.delete(key)
  }
}

async function askQuest(id: number) {
  if (state.asked[id]) return
  const day = state.day
  const out = await ask({ kind: 'quest', qid: id, progress: progressOf(id) }, `quest${id}`)
  if (state.day !== day) return
  if (out === 'ok' || out === 'final') {
    state.asked[id] = out === 'ok' || state.asked[id]
    persist()
    emit()
  }
}

function check() {
  let changed = false
  for (const q of QUESTS) {
    if (!state.done[q.id] && progressOf(q.id) >= q.need) {
      state.done[q.id] = true
      changed = true
      addSeasonPoints(ctx.address, 10 + (state.done.every(Boolean) ? 50 : 0))
      toast.success(`Daily quest done: ${q.label}`)
    }
    if (state.done[q.id] && !state.asked[q.id] && ctx.joined) void askQuest(q.id)
  }
  if (changed) {
    persist()
    emit()
  }
}

function newDayCheck() {
  if (state.day !== today()) {
    state = load(ctx.address)
    if (state.day !== today()) state = fresh()
    emit()
  }
}

export interface WaveInfo {
  zone: number
  wave: number
  kills: number
  seconds: number
  scoreGained: number
}

export const tracker = {
  /** Which wallet is playing and whether it joined this week's Tournament. */
  setWallet(address: string | undefined, joined: boolean) {
    const changed = ctx.address !== address
    ctx.address = address
    ctx.joined = joined
    if (changed) {
      state = load(address)
      emit()
    }
    newDayCheck()
    if (address && joined) check()
  },
  onKill() {
    newDayCheck()
    state.kills += 1
    if (state.kills % 5 === 0 || state.kills === QUESTS[0].need) persist()
    check()
    if (state.kills % 5 === 0) emit()
  },
  onHub() {
    newDayCheck()
    if (state.hub) return
    state.hub = true
    persist()
    check()
  },
  onWave(info: WaveInfo) {
    newDayCheck()
    state.waves += 1
    persist()
    const points = Math.max(1, Math.min(500, Math.round(info.scoreGained * 0.6)))
    addSeasonPoints(ctx.address, points)
    check()
    void ask({ kind: 'wave', ...info }, 'wave')
  },
  onMinigame(game: 0 | 1, hits: number, seconds: number) {
    addSeasonPoints(ctx.address, Math.min(20, hits))
    void ask({ kind: 'minigame', game, hits, seconds }, `mini${game}`)
  },
  /** After a Boss Raid: damage points and the rank bonus, both counted by the server. */
  onRaidEnd() {
    void ask({ kind: 'raid' }, 'raid', (p) => addSeasonPoints(ctx.address, p))
    void ask({ kind: 'raidrank' }, 'raidrank', (p) => addSeasonPoints(ctx.address, p))
  },
  state: () => state,
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => void listeners.delete(fn)
  },
}

export function useQuests(): QuestState {
  return useSyncExternalStore((fn) => tracker.subscribe(fn), () => state)
}
export const questsVersion = () => version
