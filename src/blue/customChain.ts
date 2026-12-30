// Saving a custom character onchain (gas only) and reading other wallets' characters for the leaderboard.
import { useCallback, useMemo, useState } from 'react'
import { useAccount, usePublicClient, useReadContract, useReadContracts, useSwitchChain, useWriteContract } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { bytesToHex, hexToBytes, parseAbi, type Address, type Hex } from 'viem'
import { toast } from 'sonner'
import { CHAIN_ID } from '@/lib/chain'
import { parseTxError } from '@/lib/errors'
import { decodeCustom, encodeCustom } from './customChar'
import type { Look } from './voxel'

export const CHARACTERS_ADDRESS = import.meta.env.VITE_ARC_CHARACTERS_ADDRESS as Address

const abi = parseAbi([
  'function save(bytes data)',
  'function clear()',
  'function get(address player) view returns (bytes)',
  'function hasCharacter(address player) view returns (bool)',
  'error EmptyData()',
  'error DataTooLarge(uint256 size)',
  'error NothingSaved()',
])

const toLook = (hex: Hex | undefined): Look | null => {
  if (!hex || hex === '0x') return null
  return decodeCustom(hexToBytes(hex))
}

/** The custom character this wallet saved onchain, or null. */
export function useMyChainCharacter() {
  const { address } = useAccount()
  const q = useReadContract({
    address: CHARACTERS_ADDRESS,
    abi,
    functionName: 'get',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address, refetchInterval: 20_000 },
  })
  return useMemo(() => ({ look: toLook(q.data), loading: q.isLoading }), [q.data, q.isLoading])
}

/** Custom characters of several wallets (leaderboard rows). Keys are lowercase addresses. */
export function useChainCharacters(addresses: string[]): Map<string, Look> {
  const list = useMemo(() => [...new Set(addresses.map((a) => a.toLowerCase()))].slice(0, 30), [addresses])
  const q = useReadContracts({
    contracts: list.map((a) => ({ address: CHARACTERS_ADDRESS, abi, functionName: 'get' as const, args: [a as Address], chainId: CHAIN_ID })),
    query: { enabled: list.length > 0, staleTime: 60_000 },
  })
  return useMemo(() => {
    const out = new Map<string, Look>()
    q.data?.forEach((r, i) => {
      if (r.status !== 'success') return
      const look = toLook(r.result)
      if (look) out.set(list[i], look)
    })
    return out
  }, [q.data, list])
}

export function useSaveCharacter() {
  const { address, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)

  const save = useCallback(
    async (look: Look): Promise<boolean> => {
      const bytes = encodeCustom(look)
      if (!address || !publicClient || !bytes) return false
      setBusy(true)
      try {
        if (chainId !== CHAIN_ID) await switchChainAsync({ chainId: CHAIN_ID })
        const hash = await writeContractAsync({ address: CHARACTERS_ADDRESS, abi, functionName: 'save', args: [bytesToHex(bytes)], chainId: CHAIN_ID })
        const receipt = await publicClient.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') throw new Error('reverted')
        await queryClient.invalidateQueries()
        toast.success('Character saved onchain for this wallet.')
        return true
      } catch (error) {
        const message = parseTxError(error)
        if (message) toast.error(message)
        return false
      } finally {
        setBusy(false)
      }
    },
    [address, chainId, publicClient, queryClient, switchChainAsync, writeContractAsync],
  )
  return { save, busy }
}
