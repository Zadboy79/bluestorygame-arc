import { useCallback, useMemo, useState } from 'react'
import { useAccount, usePublicClient, useReadContract, useSwitchChain, useWriteContract } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi, type Address, type Hash } from 'viem'
import { toast } from 'sonner'
import { CHAIN_ID, USDC_ADDRESS, usd } from '@/lib/chain'
import { parseTxError } from '@/lib/errors'
import { BLUE_ADDRESS, SUBMIT_FEE, blueAbi, hexToInt, lookFromChain } from './lib'
import { sfx } from './audio'
import type { Look } from './voxel'

export interface BoardRow {
  address: Address
  best: number
  plays: number
  earned: bigint
  look: Look
}

export function useBlueBoard() {
  const query = useReadContract({
    address: BLUE_ADDRESS,
    abi: blueAbi,
    functionName: 'getLeaderboard',
    args: [0n, 500n],
    chainId: CHAIN_ID,
    query: { refetchInterval: 8000 },
  })
  const rows = useMemo<BoardRow[]>(() => {
    if (!query.data) return []
    const [addrs, infos] = query.data
    return addrs
      .map((address, i) => ({ address, best: infos[i].best, plays: infos[i].plays, earned: infos[i].earned, look: lookFromChain(infos[i]) }))
      .filter((r) => r.best > 0 || r.earned > 0n)
      .sort((a, b) => (b.best !== a.best ? b.best - a.best : a.earned > b.earned ? -1 : 1))
  }, [query.data])
  return { rows, isLoading: query.isLoading, isError: query.isError }
}

export function useMyInfo() {
  const { address } = useAccount()
  const query = useReadContract({
    address: BLUE_ADDRESS,
    abi: blueAbi,
    functionName: 'playerInfo',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address, refetchInterval: 8000 },
  })
  const info = query.data
  return {
    best: info?.best ?? 0,
    earned: info?.earned ?? 0n,
    chainLook: info?.hasLook ? lookFromChain(info) : null,
  }
}

/** Reward pool balance and today's claim state for the connected wallet. */
export function useRewardState() {
  const { address } = useAccount()
  const daily = useReadContract({
    address: BLUE_ADDRESS,
    abi: blueAbi,
    functionName: 'dailyStatus',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address, refetchInterval: 8000 },
  })
  const pool = useReadContract({
    address: BLUE_ADDRESS,
    abi: blueAbi,
    functionName: 'poolBalance',
    chainId: CHAIN_ID,
    query: { refetchInterval: 10000 },
  })
  return {
    zonesMask: daily.data?.[1] ?? 0,
    earnedToday: BigInt(daily.data?.[2] ?? 0),
    remainingToday: daily.data ? BigInt(daily.data[3]) : null,
    pool: pool.data ?? null,
  }
}

export function useBlueActions() {
  const { address, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState<string | null>(null)

  const exec = useCallback(
    async (label: string, submit: () => Promise<Hash>): Promise<boolean> => {
      if (!address || !publicClient) return false
      setBusy(label)
      try {
        if (chainId !== CHAIN_ID) await switchChainAsync({ chainId: CHAIN_ID })
        const receipt = await publicClient.waitForTransactionReceipt({ hash: await submit() })
        if (receipt.status !== 'success') throw new Error('reverted')
        await queryClient.invalidateQueries()
        return true
      } catch (error) {
        const message = parseTxError(error)
        if (message) toast.error(message)
        return false
      } finally {
        setBusy(null)
      }
    },
    [address, chainId, publicClient, queryClient, switchChainAsync],
  )

  /** Approves exactly the amount needed when the current allowance is too low. */
  const ensureAllowance = useCallback(
    async (amount: bigint): Promise<boolean> => {
      if (!address || !publicClient) return false
      const allowance = await publicClient.readContract({
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [address, BLUE_ADDRESS],
      })
      if (allowance >= amount) return true
      return exec(`Approve ${usd(amount, 2)} USDC`, () =>
        writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: [BLUE_ADDRESS, amount], chainId: CHAIN_ID }),
      )
    },
    [address, exec, publicClient, writeContractAsync],
  )

  const submitScore = useCallback(
    async (score: number): Promise<boolean> => {
      if (!(await ensureAllowance(SUBMIT_FEE))) return false
      const ok = await exec('Posting score', () =>
        writeContractAsync({ address: BLUE_ADDRESS, abi: blueAbi, functionName: 'submitScore', args: [score], chainId: CHAIN_ID }),
      )
      if (ok) toast.success('Score posted to the onchain leaderboard.')
      return ok
    },
    [ensureAllowance, exec, writeContractAsync],
  )

  const saveLookOnchain = useCallback(
    async (look: Look): Promise<boolean> => {
      const ok = await exec('Saving look', () =>
        writeContractAsync({
          address: BLUE_ADDRESS,
          abi: blueAbi,
          functionName: 'saveLook',
          args: [hexToInt(look.primary), hexToInt(look.secondary), hexToInt(look.accent)],
          chainId: CHAIN_ID,
        }),
      )
      if (ok) toast.success('Look saved onchain.')
      return ok
    },
    [exec, writeContractAsync],
  )

  const claimReward = useCallback(
    async (zone: number, waves: number): Promise<boolean> => {
      const ok = await exec('Claiming reward', () =>
        writeContractAsync({ address: BLUE_ADDRESS, abi: blueAbi, functionName: 'claimReward', args: [zone, waves], chainId: CHAIN_ID }),
      )
      if (ok) {
        sfx.coin()
        toast.success('Reward claimed.')
      }
      return ok
    },
    [exec, writeContractAsync],
  )

  const fundPool = useCallback(
    async (amount: bigint): Promise<boolean> => {
      if (!(await ensureAllowance(amount))) return false
      const ok = await exec('Funding pool', () =>
        writeContractAsync({ address: BLUE_ADDRESS, abi: blueAbi, functionName: 'fundPool', args: [amount], chainId: CHAIN_ID }),
      )
      if (ok) toast.success('Added to the reward pool.')
      return ok
    },
    [ensureAllowance, exec, writeContractAsync],
  )

  return { busy, submitScore, saveLookOnchain, claimReward, fundPool }
}
