// React hooks for the Tournament tab: live contract state, joining, syncing signed points, claiming prizes, the leaderboard.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useAccount, usePublicClient, useReadContracts, useSwitchChain, useWriteContract } from 'wagmi'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { erc20Abi } from 'viem'
import { toast } from 'sonner'
import { CHAIN_ID, USDC_ADDRESS, usd } from '@/lib/chain'
import { parseTxError } from '@/lib/errors'
import { ENTRY_FEE, TOURNAMENT_ADDRESS, claimDeadlineSec, dayOf, nowSec, prizeShare, tournamentAbi, weekEndSec, weekOf, weekStartSec } from './tLib'
import { fetchBoard, fetchResult, serverConfigured, type Board, type BoardRow } from './serverApi'
import { loadPending, pendingPoints, removePending, subscribePending } from './pending'
import type { SignedScore } from './serverApi'

/** The current time, refreshed every 30 seconds, so countdowns and the week stay right. */
export function useClock() {
  const [now, setNow] = useState(nowSec)
  useEffect(() => {
    const id = setInterval(() => setNow(nowSec()), 30_000)
    return () => clearInterval(id)
  }, [])
  return { now, week: weekOf(now), day: dayOf(now) }
}

export interface PastWeek {
  week: number
  joined: boolean
  finalized: boolean
  rolled: boolean
  rank: number
  claimed: boolean
  prize: bigint
  deadline: number
  open: boolean
}

export interface TournamentState {
  week: number
  startSec: number
  endSec: number
  pool: bigint
  players: number
  joined: boolean
  score: number
  questMask: number
  streak: number
  lastFullDay: number
  past: PastWeek[]
  loading: boolean
  refetch: () => void
}

const c = (functionName: string, args: readonly unknown[]) => ({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName, args, chainId: CHAIN_ID }) as never

export function useTournament(): TournamentState {
  const { address } = useAccount()
  const { now, week, day } = useClock()
  const me = (address ?? '0x0000000000000000000000000000000000000000')
  const pastWeeks = useMemo(() => [week - 1, week - 2, week - 3].filter((w) => w >= 0), [week])

  const contracts = useMemo(
    () => [
      c('poolOf', [week]),
      c('playerCount', [week]),
      c('isJoined', [week, me]),
      c('scoreOf', [week, me]),
      c('questMaskOf', [me, day]),
      c('streakOf', [me]),
      c('lastFullDayOf', [me]),
      ...pastWeeks.flatMap((w) => [c('finalized', [w]), c('rankOf', [w, me]), c('claimed', [w, me]), c('prizeBase', [w]), c('poolOf', [w]), c('rolled', [w]), c('isJoined', [w, me])]),
    ],
    [week, day, me, pastWeeks],
  )
  const q = useReadContracts({ contracts, query: { enabled: !!TOURNAMENT_ADDRESS, refetchInterval: 15_000 } })
  const r = q.data ?? []
  const val = (i: number) => (r[i]?.status === 'success' ? r[i].result : undefined)

  const past: PastWeek[] = pastWeeks.map((w, k) => {
    const o = 7 + k * 7
    const finalized = Boolean(val(o))
    const rank = Number(val(o + 1) ?? 0)
    const base = (finalized ? val(o + 3) : val(o + 4)) as bigint | undefined
    const deadline = claimDeadlineSec(w)
    return {
      week: w,
      joined: Boolean(val(o + 6)),
      finalized,
      rolled: Boolean(val(o + 5)),
      rank,
      claimed: Boolean(val(o + 2)),
      prize: rank > 0 ? prizeShare(base ?? 0n, rank) : 0n,
      deadline,
      open: now <= deadline,
    }
  })

  return {
    week,
    startSec: weekStartSec(week),
    endSec: weekEndSec(week),
    pool: (val(0) as bigint | undefined) ?? 0n,
    players: Number((val(1) as bigint | undefined) ?? 0n),
    joined: Boolean(val(2)),
    score: Number((val(3) as bigint | undefined) ?? 0n),
    questMask: Number(val(4) ?? 0),
    streak: Number((val(5) as bigint | undefined) ?? 0n),
    lastFullDay: Number(val(6) ?? 0),
    past,
    loading: q.isLoading,
    refetch: () => void q.refetch(),
  }
}

/** Runs one wallet transaction with the chain switch, the receipt wait and a friendly error. */
function useTx() {
  const { address, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const queryClient = useQueryClient()
  return { address, chainId, switchChainAsync, writeContractAsync, publicClient, queryClient }
}

export function useJoin() {
  const t = useTx()
  const [busy, setBusy] = useState(false)
  const join = useCallback(async (): Promise<boolean> => {
    const { address, publicClient } = t
    if (!address || !publicClient) return false
    setBusy(true)
    try {
      const balance = await publicClient.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [address] })
      if (balance < ENTRY_FEE) {
        toast.error('Not enough USDC')
        return false
      }
      if (t.chainId !== CHAIN_ID) await t.switchChainAsync({ chainId: CHAIN_ID })
      const allowance = await publicClient.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'allowance', args: [address, TOURNAMENT_ADDRESS] })
      if (allowance < ENTRY_FEE) {
        const hash = await t.writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: [TOURNAMENT_ADDRESS, ENTRY_FEE], chainId: CHAIN_ID })
        const rc = await publicClient.waitForTransactionReceipt({ hash })
        if (rc.status !== 'success') throw new Error('approval reverted')
      }
      const hash = await t.writeContractAsync({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'join', chainId: CHAIN_ID })
      const rc = await publicClient.waitForTransactionReceipt({ hash })
      if (rc.status !== 'success') throw new Error('reverted')
      await t.queryClient.invalidateQueries()
      toast.success(`You joined this week's Tournament for ${usd(ENTRY_FEE, 2)} test USDC.`)
      return true
    } catch (error) {
      const message = parseTxError(error)
      if (message) toast.error(message)
      return false
    } finally {
      setBusy(false)
    }
  }, [t])
  return { join, busy }
}

/** Server-signed points waiting to be sent to the contract. */
export function usePending() {
  const { address } = useAccount()
  const list = useSyncExternalStore(subscribePending, () => version, () => 0)
  const items = useMemo<SignedScore[]>(() => (list >= 0 ? loadPending(address) : []), [address, list])
  return { items, points: pendingPoints(items) }
}
let version = 0
subscribePending(() => {
  version += 1
})

const toTuple = (s: SignedScore['score']) => ({ player: s.player, week: s.week, kind: s.kind, id: s.id, points: s.points, day: s.day, nonce: BigInt(s.nonce), expires: BigInt(s.expires) })

export function useSync() {
  const t = useTx()
  const [busy, setBusy] = useState(false)
  const sync = useCallback(
    async (items: SignedScore[]): Promise<boolean> => {
      const { address, publicClient } = t
      if (!address || !publicClient || items.length === 0) return false
      setBusy(true)
      try {
        if (t.chainId !== CHAIN_ID) await t.switchChainAsync({ chainId: CHAIN_ID })
        const batches: SignedScore[][] = []
        for (let i = 0; i < items.length; i += 20) batches.push(items.slice(i, i + 20))
        let sent = 0
        for (const batch of batches) {
          const args = [batch.map((s) => toTuple(s.score)), batch.map((s) => s.signature)] as const
          try {
            await publicClient.simulateContract({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'submitMany', args, account: address })
            const hash = await t.writeContractAsync({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'submitMany', args, chainId: CHAIN_ID })
            const rc = await publicClient.waitForTransactionReceipt({ hash })
            if (rc.status !== 'success') throw new Error('reverted')
            removePending(address, batch.map((s) => s.score.nonce))
            sent += batch.reduce((n, s) => n + s.score.points, 0)
          } catch (batchError) {
            if (parseTxError(batchError) === null) return false // you closed the wallet window
            // one bad entry makes the whole batch fail: send them one at a time and drop the ones the contract refuses
            for (const s of batch) {
              const one = [toTuple(s.score), s.signature] as const
              try {
                const args1 = [[one[0]], [one[1]]] as const
                await publicClient.simulateContract({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'submitMany', args: args1, account: address })
                const hash = await t.writeContractAsync({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'submitMany', args: args1, chainId: CHAIN_ID })
                const rc = await publicClient.waitForTransactionReceipt({ hash })
                if (rc.status === 'success') sent += s.score.points
                removePending(address, [s.score.nonce])
              } catch (oneError) {
                if (parseTxError(oneError) === null) return false
                removePending(address, [s.score.nonce]) // already counted, expired or over a daily cap
              }
            }
          }
        }
        await t.queryClient.invalidateQueries()
        if (sent > 0) toast.success(`+${sent} Tournament points saved onchain.`)
        else toast.info('Those points were already counted or have expired.')
        return sent > 0
      } finally {
        setBusy(false)
      }
    },
    [t],
  )
  return { sync, busy }
}

/** Finalizes an ended week with the server's signed top 10 (if nobody did yet), then claims the prize. */
export function useClaim() {
  const t = useTx()
  const [busy, setBusy] = useState<number | null>(null)
  const run = useCallback(
    async (week: number, finalized: boolean, canClaim: boolean): Promise<boolean> => {
      const { address, publicClient } = t
      if (!address || !publicClient) return false
      setBusy(week)
      try {
        if (t.chainId !== CHAIN_ID) await t.switchChainAsync({ chainId: CHAIN_ID })
        if (!finalized) {
          const res = await fetchResult(week)
          if (!res.ok || !res.winners || !res.signature) {
            toast.error(res.error === 'unreachable' ? 'The game server is waking up. Try again in a minute.' : 'The results for this week are not ready yet.')
            return false
          }
          if (!res.finalized) {
            const hash = await t.writeContractAsync({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'finalize', args: [week, res.winners, res.signature], chainId: CHAIN_ID })
            const rc = await publicClient.waitForTransactionReceipt({ hash })
            if (rc.status !== 'success') throw new Error('reverted')
            toast.success('The weekly results are saved onchain.')
          }
        }
        if (canClaim) {
          const hash = await t.writeContractAsync({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'claim', args: [week], chainId: CHAIN_ID })
          const rc = await publicClient.waitForTransactionReceipt({ hash })
          if (rc.status !== 'success') throw new Error('reverted')
          toast.success('Prize claimed. It is in your wallet.')
        }
        await t.queryClient.invalidateQueries()
        return true
      } catch (error) {
        const message = parseTxError(error)
        if (message) toast.error(message)
        return false
      } finally {
        setBusy(null)
      }
    },
    [t],
  )
  return { run, busy }
}

/** The weekly leaderboard: from the game server, or read straight from the contract when the server is asleep. */
export function useBoard(week: number) {
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  return useQuery<Board | null>({
    queryKey: ['tournament-board', week],
    enabled: !!TOURNAMENT_ADDRESS && (serverConfigured || !!publicClient),
    refetchInterval: 30_000,
    staleTime: 15_000,
    queryFn: async () => {
      const fromServer = await fetchBoard(week)
      if (fromServer || !publicClient) return fromServer
      const [pool, count, finalized] = await Promise.all([
        publicClient.readContract({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'poolOf', args: [week] }),
        publicClient.readContract({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'playerCount', args: [week] }),
        publicClient.readContract({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'finalized', args: [week] }),
      ])
      const players = await publicClient.readContract({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'playersPage', args: [week, 0n, 100n] })
      const scores = await Promise.all(players.map((p) => publicClient.readContract({ address: TOURNAMENT_ADDRESS, abi: tournamentAbi, functionName: 'scoreOf', args: [week, p] })))
      const rows: BoardRow[] = players
        .map((player, i) => ({ player, score: Number(scores[i]) }))
        .filter((e) => e.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 100)
        .map((e, i) => ({ rank: i + 1, ...e, sharePct: i < 3 ? [40, 25, 15][i] : i < 10 ? 2.86 : 0 }))
      const cur = weekOf()
      return { week, currentWeek: cur, ended: week < cur, finalized, pool: pool.toString(), players: Number(count), rows }
    },
  })
}
