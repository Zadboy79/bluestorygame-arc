// Outfit Shop catalog. Everything here is cosmetic and unlocked by your best Score in the game.
// There is no payment of any kind: unlocks are remembered in this browser only.
import type { HatId, Look, OutfitId } from '../voxel'

const BEST_KEY = 'bluestory:bestScore'

export function loadBestScore(): number {
  try {
    return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0)
  } catch {
    return 0
  }
}

/** Remembers your highest score so the Outfit Shop can unlock items. Returns the new best. */
export function recordBestScore(score: number): number {
  const best = Math.max(loadBestScore(), Math.round(score))
  try {
    localStorage.setItem(BEST_KEY, String(best))
  } catch {
    // storage unavailable: unlocks just will not persist
  }
  return best
}

export interface ShopItem<T> {
  id: T
  name: string
  /** Best score needed to wear it. */
  unlock: number
}

export const SHIRTS: { name: string; color: string; unlock: number }[] = [
  { name: 'Sky', color: '#2f80ff', unlock: 0 },
  { name: 'Mint', color: '#2fd6a0', unlock: 0 },
  { name: 'Bubblegum', color: '#ff6fb5', unlock: 100 },
  { name: 'Sunset', color: '#ff7a3c', unlock: 200 },
  { name: 'Grape', color: '#8b5cf6', unlock: 350 },
  { name: 'Gold', color: '#f5b301', unlock: 500 },
  { name: 'Neon', color: '#00e5ff', unlock: 800 },
  { name: 'Midnight', color: '#3b2a8f', unlock: 1200 },
]

export const HATS: ShopItem<HatId>[] = [
  { id: 'none', name: 'No hat', unlock: 0 },
  { id: 'beanie', name: 'Beanie', unlock: 50 },
  { id: 'cap', name: 'Cap', unlock: 150 },
  { id: 'party', name: 'Party hat', unlock: 250 },
  { id: 'tophat', name: 'Top hat', unlock: 400 },
  { id: 'crown', name: 'Crown', unlock: 800 },
  { id: 'halo', name: 'Neon halo', unlock: 1200 },
]

export const OUTFITS: ShopItem<OutfitId>[] = [
  { id: 'none', name: 'Plain', unlock: 0 },
  { id: 'vest', name: 'Neon vest', unlock: 300 },
  { id: 'cape', name: 'Hero cape', unlock: 600 },
  { id: 'stars', name: 'Star jacket', unlock: 1000 },
]

export const isUnlocked = (best: number, unlock: number) => best >= unlock

/** A look with a cosmetic change applied. Colors and character stay as they are unless the change says otherwise. */
export function withCosmetic(look: Look, patch: Partial<Pick<Look, 'primary' | 'hat' | 'outfit' | 'bullets' | 'trail'>>): Look {
  const next: Look = { ...look, ...patch }
  if (next.hat === 'none') delete next.hat
  if (next.outfit === 'none') delete next.outfit
  if (!next.bullets) delete next.bullets
  if (!next.trail) delete next.trail
  return next
}
