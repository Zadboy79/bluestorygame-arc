// The Hub and ARC CINEMA unlock once a wallet has cleared Wave 1 on Blue Street.
// The unlock belongs to the wallet: it is saved in this browser under the wallet's address right away (with a cookie
// as a backup), and the same wallet's onchain record (see progress.ts) brings it back in any other browser.

const PREFIX = 'bluestory:hub:'

/** If the browser refuses to store anything, the unlock still lasts for this visit. */
const memory = new Set<string>()

const norm = (address: string) => address.toLowerCase()

export function isHubUnlockedLocal(address?: string): boolean {
  if (!address) return false
  const a = norm(address)
  if (memory.has(a)) return true
  try {
    if (localStorage.getItem(PREFIX + a) === 'true') return true
  } catch {
    /* storage blocked: try the cookie */
  }
  try {
    return document.cookie.split('; ').some((c) => c === `bs_hub_${a}=1`)
  } catch {
    return false
  }
}

/** Saves hubUnlocked = true and cinemaUnlocked = true for this wallet. */
export function unlockHubLocal(address: string) {
  const a = norm(address)
  memory.add(a)
  try {
    localStorage.setItem(PREFIX + a, 'true')
    localStorage.setItem(`bluestory:cinema:${a}`, 'true')
  } catch {
    /* storage blocked: the cookie below still keeps it */
  }
  try {
    document.cookie = `bs_hub_${a}=1; max-age=31536000; path=/; SameSite=Lax`
  } catch {
    /* no cookies either */
  }
}

/** Call whenever the waves cleared change. Returns true only the first time Wave 1 unlocks the Hub for this wallet. */
export function unlockFromProgress(address: string | undefined, cleared: number[]): boolean {
  if (!address || !(cleared[0] >= 1)) return false
  const already = isHubUnlockedLocal(address)
  unlockHubLocal(address)
  return !already
}
