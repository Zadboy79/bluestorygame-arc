import { useAccount, useReadContract } from 'wagmi'
import { erc20Abi } from 'viem'
import { CHAIN_ID, USDC_ADDRESS } from '@/lib/chain'

/** Connected wallet's USDC balance (ERC-20 view, 6 decimals). */
export function useUsdcBalance() {
  const { address } = useAccount()
  const query = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address, refetchInterval: 6000 },
  })
  return query.data
}
