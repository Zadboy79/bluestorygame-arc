// The weekly Tournament: contract address, ABI and the week and prize math (the same as the contract's).
import { parseAbi, type Address } from 'viem'

export const TOURNAMENT_ADDRESS = import.meta.env.VITE_ARC_TOURNAMENT_ADDRESS as Address
export const ENTRY_FEE = 100_000n

export const tournamentAbi = parseAbi([
  'function join()',
  'function submitMany((address player, uint32 week, uint8 kind, uint8 id, uint16 points, uint32 day, uint256 nonce, uint64 expires)[] list, bytes[] sigs)',
  'function finalize(uint32 week, address[] winners, bytes sig)',
  'function claim(uint32 week)',
  'function rollover(uint32 week)',
  'function poolOf(uint32 week) view returns (uint256)',
  'function playerCount(uint32 week) view returns (uint256)',
  'function playersPage(uint32 week, uint256 offset, uint256 limit) view returns (address[])',
  'function isJoined(uint32 week, address player) view returns (bool)',
  'function scoreOf(uint32 week, address player) view returns (uint256)',
  'function questMaskOf(address player, uint32 day) view returns (uint8)',
  'function streakOf(address player) view returns (uint256)',
  'function lastFullDayOf(address player) view returns (uint32)',
  'function finalized(uint32 week) view returns (bool)',
  'function rankOf(uint32 week, address player) view returns (uint256)',
  'function claimed(uint32 week, address player) view returns (bool)',
  'function prizeBase(uint32 week) view returns (uint256)',
  'function rolled(uint32 week) view returns (bool)',
  'error AlreadyJoined()',
  'error NotJoined()',
  'error InvalidWeek()',
  'error SignatureExpired()',
  'error NonceAlreadyUsed()',
  'error InvalidSignature()',
  'error InvalidDay()',
  'error DailyCapExceeded()',
  'error QuestAlreadyDone()',
  'error NotRaidDay()',
  'error RankBonusAlreadyClaimed()',
  'error WeekNotEnded()',
  'error AlreadyFinalized()',
  'error InvalidOrdering()',
  'error NotFinalized()',
  'error NotWinner()',
  'error AlreadyClaimed()',
  'error ClaimWindowClosed()',
  'error AlreadyRolled()',
])

const WEEK_OFFSET = 4 * 86_400
const WEEK = 7 * 86_400
const CLAIM_WINDOW = 21 * 86_400

export const nowSec = () => Math.floor(Date.now() / 1000)
export const weekOf = (t = nowSec()) => Math.max(0, Math.floor((t - WEEK_OFFSET) / WEEK))
export const weekStartSec = (week: number) => WEEK_OFFSET + week * WEEK
export const weekEndSec = (week: number) => WEEK_OFFSET + (week + 1) * WEEK
export const claimDeadlineSec = (week: number) => weekEndSec(week) + CLAIM_WINDOW
export const dayOf = (t = nowSec()) => Math.floor(t / 86_400)
/** Saturday and Sunday (UTC) are Boss Raid days. */
export const isRaidDay = (day = dayOf()) => ((day % 7) + 3) % 7 >= 5

/** Prize shares: 40, 25 and 15 percent, then 20 percent shared by ranks 4 to 10. */
export function prizeShare(base: bigint, rank: number): bigint {
  if (rank === 1) return (base * 4000n) / 10000n
  if (rank === 2) return (base * 2500n) / 10000n
  if (rank === 3) return (base * 1500n) / 10000n
  if (rank >= 4 && rank <= 10) return (base * 2000n) / 70000n
  return 0n
}

export const SHARE_TABLE = [
  { rank: '1st', pct: '40%' },
  { rank: '2nd', pct: '25%' },
  { rank: '3rd', pct: '15%' },
  { rank: '4th to 10th', pct: '20% shared equally' },
]

export function countdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const d = Math.floor(s / 86_400)
  const h = Math.floor((s % 86_400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`
}
