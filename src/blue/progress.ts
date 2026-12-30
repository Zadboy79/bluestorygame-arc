// The Hub unlock, tied to the wallet. The record lives onchain (ArcProgress), so it is there in any browser.
import { useCallback, useEffect, useState } from 'react'
import { useAccount, usePublicClient, useReadContract, useSwitchChain, useWriteContract } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { parseAbi, type Address } from 'viem'
import { toast } from 'sonner'
import { CHAIN_ID } from '@/lib/chain'
import { parseTxError } from '@/lib/errors'
import { useRewardState } from './hooks'
import { isHubUnlockedLocal, unlockHubLocal } from './unlock'

export const PROGRESS_ADDRESS = import.meta.env.VITE_ARC_PROGRESS_ADDRESS as Address

export const progressAbi = parseAbi([
  'function unlockHub()',
  'function isHubUnlocked(address player) view returns (bool)',
  'error AlreadyUnlocked()',
])

/**
 * Is the Hub (and ARC CINEMA) unlocked for the connected wallet?
 * Yes when this browser saved the unlock for the wallet, when the wallet's onchain record says so,
 * or when the wallet already claimed Blue Street rewards today (that needs a Wave 1 clear).
 */
export function useHubUnlock() {
  const { address } = useAccount()
  const [version, setVersion] = useState(0)
  const onchain = useReadContract({
    address: PROGRESS_ADDRESS,
    abi: progressAbi,
    functionName: 'isHubUnlocked',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address, refetchInterval: 15000 },
  })
  const { zonesMask } = useRewardState()
  const savedOnchain = onchain.data === true
  const claimedToday = (zonesMask & 1) !== 0
  const localSaved = isHubUnlockedLocal(address) || version < 0
  const unlocked = !!address && (localSaved || savedOnchain || claimedToday)

  // an unlock found onchain is also kept in this browser, so the Hub opens straight away next time
  useEffect(() => {
    if (address && (savedOnchain || claimedToday) && !isHubUnlockedLocal(address)) unlockHubLocal(address)
  }, [address, savedOnchain, claimedToday])

  const markLocal = useCallback(() => {
    if (address) unlockHubLocal(address)
    setVersion((v) => v + 1)
  }, [address])

  return { unlocked, savedOnchain, markLocal }
}

/** Writes the unlock to the wallet's onchain record (gas only, no payment). */
export function useSaveUnlock() {
  const { address, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)

  const save = useCallback(async (): Promise<boolean> => {
    if (!address || !publicClient || busy) return false
    setBusy(true)
    try {
      if (chainId !== CHAIN_ID) await switchChainAsync({ chainId: CHAIN_ID })
      const done = await publicClient.readContract({ address: PROGRESS_ADDRESS, abi: progressAbi, functionName: 'isHubUnlocked', args: [address] })
      if (!done) {
        const hash = await writeContractAsync({ address: PROGRESS_ADDRESS, abi: progressAbi, functionName: 'unlockHub', chainId: CHAIN_ID })
        const receipt = await publicClient.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') throw new Error('reverted')
      }
      await queryClient.invalidateQueries()
      toast.success('Unlock saved to your wallet.')
      return true
    } catch (error) {
      const message = parseTxError(error)
      if (message) toast.error(message)
      return false
    } finally {
      setBusy(false)
    }
  }, [address, busy, chainId, publicClient, queryClient, switchChainAsync, writeContractAsync])

  return { save, busy }
}
