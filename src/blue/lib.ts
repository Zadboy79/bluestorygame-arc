import { customLook, sanitizeCustom } from './customChar'
import { parseAbi, type Address } from 'viem'
import { CHARACTER_IDS } from './characters'
import { HATS, OUTFITS } from './hub/cosmetics'
import { DEFAULT_LOOK, type CharacterId, type Look } from './voxel'

export const BLUE_ADDRESS = import.meta.env.VITE_BLUE_STORY_ADDRESS as Address
export const SUBMIT_FEE = 50_000n
export const REWARD_PER_WAVE = 50_000n
export const DAILY_CAP = 300_000n
export const MAX_WAVES_PER_CLAIM = 6

export const blueAbi = parseAbi([
  'struct PlayerInfo { uint32 best; uint32 plays; uint24 primary; uint24 secondary; uint24 accent; bool hasLook; uint128 earned; }',
  'function playerInfo(address player) view returns (PlayerInfo)',
  'function playerCount() view returns (uint256)',
  'function poolBalance() view returns (uint256)',
  'function dailyStatus(address player) view returns (uint32 day, uint8 zonesMask, uint32 earnedToday, uint32 remainingToday)',
  'function getLeaderboard(uint256 offset, uint256 limit) view returns (address[] addrs, PlayerInfo[] infos)',
  'function submitScore(uint32 score)',
  'function saveLook(uint24 primary, uint24 secondary, uint24 accent)',
  'function claimReward(uint8 zone, uint8 waves)',
  'function fundPool(uint256 amount)',
  'error ZeroAddress()',
  'error ZeroAmount()',
  'error InvalidScore()',
  'error NotHighScore(uint32 best)',
  'error InvalidZone()',
  'error InvalidWaves()',
  'error ZoneAlreadyClaimed(uint8 zone)',
  'error DailyCapReached()',
  'error PoolEmpty(uint256 available, uint256 needed)',
])

export const hexToInt = (hex: string) => parseInt(hex.slice(1), 16)
export const intToHex = (n: number) => `#${n.toString(16).padStart(6, '0')}`

export function lookFromChain(info: { primary: number; secondary: number; accent: number; hasLook: boolean }): Look {
  if (!info.hasLook) return DEFAULT_LOOK
  return { primary: intToHex(info.primary), secondary: intToHex(info.secondary), accent: intToHex(info.accent) }
}

/** Same three colors. Only colors are stored onchain, so onchain comparisons use this. */
export const sameColors = (a: Look, b: Look) =>
  a.primary.toLowerCase() === b.primary.toLowerCase() &&
  a.secondary.toLowerCase() === b.secondary.toLowerCase() &&
  a.accent.toLowerCase() === b.accent.toLowerCase()

/** Same colors and same character. */
export const sameLook = (a: Look, b: Look) =>
  sameColors(a, b) && (a.character ?? 'hero') === (b.character ?? 'hero') && JSON.stringify(a.custom ?? null) === JSON.stringify(b.custom ?? null)

const LOOK_KEY = 'bluestory:look'
const HEX = /^#[0-9a-fA-F]{6}$/

export function loadLook(): Look {
  try {
    const raw = localStorage.getItem(LOOK_KEY)
    if (!raw) return DEFAULT_LOOK
    const v = JSON.parse(raw) as Partial<Look>
    if (v.primary && v.secondary && v.accent && HEX.test(v.primary) && HEX.test(v.secondary) && HEX.test(v.accent)) {
      const character = CHARACTER_IDS.includes(v.character as CharacterId) && v.character !== 'hero' ? v.character : undefined
      const look: Look = { primary: v.primary, secondary: v.secondary, accent: v.accent }
      if (character === 'custom') {
        const custom = sanitizeCustom(v.custom)
        if (custom) Object.assign(look, customLook(custom, look))
      } else if (character) look.character = character
      if (HATS.some((h) => h.id === v.hat) && v.hat !== 'none') look.hat = v.hat
      if (OUTFITS.some((o) => o.id === v.outfit) && v.outfit !== 'none') look.outfit = v.outfit
      if (v.bullets === 'neon') look.bullets = 'neon'
      if (v.trail === 'sparkle') look.trail = 'sparkle'
      return look
    }
  } catch {
    // fall through to the default look
  }
  return DEFAULT_LOOK
}

export function saveLookLocal(look: Look) {
  localStorage.setItem(LOOK_KEY, JSON.stringify(look))
  if (look.character === 'custom') saveCustomLook(look)
}

// The player's own character is remembered separately, so it stays in the picker after you try another one.
const CUSTOM_KEY = 'bluestory:customLook'

export function loadCustomLook(): Look | null {
  try {
    const raw = localStorage.getItem(CUSTOM_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<Look>
    const custom = sanitizeCustom(v.custom)
    if (!custom || !v.primary || !v.secondary || !v.accent || !HEX.test(v.primary) || !HEX.test(v.secondary) || !HEX.test(v.accent)) return null
    return customLook(custom, { primary: v.primary, secondary: v.secondary, accent: v.accent })
  } catch {
    return null
  }
}

export function saveCustomLook(look: Look) {
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(look))
}

// Waves survived per zone today (UTC). The contract enforces the real limits; this only remembers
// what you have earned so far so you can claim it.
const WAVES_KEY = 'bluestory:waves'
const utcDay = () => Math.floor(Date.now() / 86_400_000)

export function loadWaves(): number[] {
  try {
    const raw = localStorage.getItem(WAVES_KEY)
    if (raw) {
      const v = JSON.parse(raw) as { day?: number; waves?: number[] }
      if (v.day === utcDay() && Array.isArray(v.waves) && v.waves.length === 3) return v.waves.map((n) => Math.max(0, Math.min(MAX_WAVES_PER_CLAIM, Number(n) || 0)))
    }
  } catch {
    // ignore a corrupt record
  }
  return [0, 0, 0]
}

export function recordWaves(cleared: number[]): number[] {
  const cur = loadWaves()
  const next = cur.map((v, i) => Math.min(MAX_WAVES_PER_CLAIM, Math.max(v, cleared[i] ?? 0)))
  localStorage.setItem(WAVES_KEY, JSON.stringify({ day: utcDay(), waves: next }))
  return next
}

export const PRESETS: { name: string; look: Look }[] = [
  { name: 'Blue', look: DEFAULT_LOOK },
  { name: 'Bubblegum', look: { primary: '#ff6fb5', secondary: '#7a2e8f', accent: '#7ef1b3' } },
  { name: 'Sunset', look: { primary: '#ff7a3c', secondary: '#7a1f3d', accent: '#ffd23f' } },
  { name: 'Mint', look: { primary: '#2fd6a0', secondary: '#0e5c4a', accent: '#ff6b6b' } },
  { name: 'Grape', look: { primary: '#8b5cf6', secondary: '#2e1a6b', accent: '#5fe3ff' } },
  { name: 'Gold', look: { primary: '#f5b301', secondary: '#5a3a00', accent: '#2f80ff' } },
]
