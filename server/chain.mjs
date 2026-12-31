// Reads the Tournament contract on Arc Testnet. Nothing here can spend money: the server only reads.
import { createPublicClient, http, parseAbi } from 'viem'
import { arcTestnet } from 'viem/chains'

export const TOURNAMENT = process.env.TOURNAMENT_ADDRESS || ''
export const CHAIN_ID = arcTestnet.id
const RPC_URL = process.env.RPC_URL || arcTestnet.rpcUrls.default.http[0]
// Local tests only (never set on Render): skip the chain and pretend everyone has joined.
export const TEST_MODE = process.env.BS_TEST === '1'

export const abi = parseAbi([
  'function currentWeek() view returns (uint32)',
  'function isJoined(uint32 week, address player) view returns (bool)',
  'function poolOf(uint32 week) view returns (uint256)',
  'function prizeBase(uint32 week) view returns (uint256)',
  'function finalized(uint32 week) view returns (bool)',
  'function playerCount(uint32 week) view returns (uint256)',
  'function playersPage(uint32 week, uint256 offset, uint256 limit) view returns (address[])',
  'function scoreOf(uint32 week, address player) view returns (uint256)',
  'function lastScoreAt(uint32 week, address player) view returns (uint256)',
  'function questMaskOf(address player, uint32 day) view returns (uint8)',
  'function minigamePoints(address player, uint32 day, uint8 game) view returns (uint256)',
  'function minigameDailyPoints(address player, uint32 day) view returns (uint256)',
  'function wavePoints(address player, uint32 day) view returns (uint256)',
  'function raidDamagePoints(address player, uint32 day) view returns (uint256)',
  'function rankBonusClaimed(address player, uint32 day) view returns (bool)',
])

const client = createPublicClient({ chain: arcTestnet, transport: http(RPC_URL, { batch: true, timeout: 15_000, retryCount: 2 }) })
const read = (functionName, args = []) => client.readContract({ address: TOURNAMENT, abi, functionName, args })

const WEEK_OFFSET = 4 * 86400
const weekFromTime = (t) => Math.max(0, Math.floor((t - WEEK_OFFSET) / (7 * 86400)))
export const nowSec = () => Math.floor(Date.now() / 1000)
export const utcDay = (t = nowSec()) => Math.floor(t / 86400)
/** Monday = 0 ... Sunday = 6, same numbering as the contract. */
export const weekday = (day) => (day + 3) % 7
export const isRaidDay = (day) => weekday(day) >= 5 || process.env.FORCE_RAID === '1'

export async function currentWeek() {
  if (TEST_MODE) return weekFromTime(nowSec())
  return Number(await read('currentWeek'))
}

const joinedCache = new Map()
export async function isJoined(week, player) {
  if (TEST_MODE) return true
  const key = `${week}:${player.toLowerCase()}`
  const hit = joinedCache.get(key)
  if (hit && hit > Date.now()) return true
  const ok = await read('isJoined', [week, player])
  if (ok) joinedCache.set(key, Date.now() + 10 * 60_000)
  return ok
}

export const isFinalized = async (week) => (TEST_MODE ? false : await read('finalized', [week]))
export const questMask = async (player, day) => (TEST_MODE ? 0 : Number(await read('questMaskOf', [player, day])))
export const miniUsed = async (player, day, game) => (TEST_MODE ? 0 : Number(await read('minigamePoints', [player, day, game])))
export const miniDayUsed = async (player, day) => (TEST_MODE ? 0 : Number(await read('minigameDailyPoints', [player, day])))

export async function weekSnapshot(week, limit = 1500) {
  if (TEST_MODE) return { pool: 0n, finalized: false, entries: [] }
  const [pool, count, finalized] = await Promise.all([read('poolOf', [week]), read('playerCount', [week]), read('finalized', [week])])
  const n = Math.min(Number(count), limit)
  const players = []
  for (let off = 0; off < n; off += 200) players.push(...(await read('playersPage', [week, off, Math.min(200, n - off)])))
  const rows = await Promise.all(
    players.map(async (player) => {
      const [score, at] = await Promise.all([read('scoreOf', [week, player]), read('lastScoreAt', [week, player])])
      return { player, score: Number(score), at: Number(at) }
    }),
  )
  const base = finalized ? await read('prizeBase', [week]) : pool
  return { pool: base, finalized, players: Number(count), entries: rows }
}
