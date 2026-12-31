// Server-signed Tournament points that have not been sent to the contract yet. They are kept per wallet in this browser.
// Every score is only valid on the UTC day it was earned, so the Tournament tab asks you to sync them.
import type { SignedScore } from './serverApi'

const key = (address: string) => `bluestory:pending:${address.toLowerCase()}`
const listeners = new Set<() => void>()
export const subscribePending = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
const notify = () => listeners.forEach((fn) => fn())

export function loadPending(address: string | undefined): SignedScore[] {
  if (!address) return []
  try {
    const raw = JSON.parse(localStorage.getItem(key(address)) ?? '[]') as SignedScore[]
    const now = Math.floor(Date.now() / 1000)
    return raw.filter((s) => s?.score && Number(s.score.expires) > now)
  } catch {
    return []
  }
}

function save(address: string, list: SignedScore[]) {
  try {
    localStorage.setItem(key(address), JSON.stringify(list))
  } catch {
    // storage unavailable: the points are lost when the page closes
  }
  notify()
}

export function addPending(address: string, signed: SignedScore) {
  const list = loadPending(address)
  if (!list.some((s) => s.score.nonce === signed.score.nonce)) list.push(signed)
  save(address, list)
}

export function removePending(address: string, nonces: string[]) {
  save(address, loadPending(address).filter((s) => !nonces.includes(s.score.nonce)))
}

export const pendingPoints = (list: SignedScore[]) => list.reduce((sum, s) => sum + s.score.points, 0)
