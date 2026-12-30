// The Blue Story shop: eight items paid in TEST USDC. Every payment goes into the reward pool, and purchases are saved onchain.
import { useCallback, useMemo, useState } from 'react'
import { useAccount, usePublicClient, useReadContract, useSwitchChain, useWriteContract } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi, parseAbi, type Address } from 'viem'
import { toast } from 'sonner'
import { CHAIN_ID, USDC_ADDRESS, usd } from '@/lib/chain'
import { parseTxError } from '@/lib/errors'
import { sfx } from '../audio'
import { EMPTY_INVENTORY, type Inventory } from './inventory'

export { EMPTY_INVENTORY, type Inventory }

export const SHOP_ADDRESS = import.meta.env.VITE_ARC_SHOP_ADDRESS as Address

export const shopAbi = parseAbi([
  'function buy(uint8 item, uint32 qty)',
  'function balances(address player) view returns (uint32[8])',
  'function priceOf(uint8 item) pure returns (uint256)',
  'error InvalidItem()',
  'error InvalidQuantity()',
  'error AlreadyUnlocked(uint8 item)',
  'error ZeroAddress()',
  'event Purchased(address indexed player, uint8 indexed item, uint32 qty, uint256 cost)',
])

export interface ShopItem {
  /** Item id used by the contract. */
  id: number
  /** Icon id in foodIcons. */
  key: string
  name: string
  desc: string
  /** Six-decimal USDC. */
  price: bigint
  /** Guns are one-time unlocks that stay forever. */
  gun?: boolean
}

export const SHOP_ITEMS: ShopItem[] = [
  { id: 0, key: 'health', name: 'Health Pack', desc: '+50 HP. Used when you are low, or press 5.', price: 20_000n },
  { id: 1, key: 'ammo', name: 'Ammo Pack', desc: '+50 power bullets. Used when you run out, or press 6.', price: 10_000n },
  { id: 2, key: 'bigammo', name: 'Big Ammo Pack', desc: '+150 power bullets. Used when you run out, or press 6.', price: 30_000n },
  { id: 3, key: 'shield', name: 'Shield', desc: 'Blocks the next 3 hits.', price: 50_000n },
  { id: 4, key: 'damage', name: 'Damage Boost', desc: '+20% damage for 1 Wave.', price: 50_000n },
  { id: 5, key: 'speed', name: 'Speed Boost', desc: '+15% speed for 1 Wave.', price: 30_000n },
  { id: 6, key: 'doubleshot', name: 'Double Shot', desc: 'New gun: shoots 2 bullets at once. One-time unlock, yours forever.', price: 100_000n, gun: true },
  { id: 7, key: 'fastgun', name: 'Fast Gun', desc: 'New gun: shoots 30% faster. One-time unlock, yours forever.', price: 100_000n, gun: true },
]

/** Ids of the consumables, in the order the contract and the usage counters use. */
export const CONSUMABLE_KEYS = ['health', 'ammo', 'bigammo', 'shield', 'damage', 'speed'] as const
export type ConsumableKey = (typeof CONSUMABLE_KEYS)[number]

const usedKey = (address: string) => `bluestory:shopUsed:${address.toLowerCase()}`

function loadUsed(address: string | undefined): number[] {
  const empty = [0, 0, 0, 0, 0, 0, 0, 0]
  if (!address) return empty
  try {
    const raw = JSON.parse(localStorage.getItem(usedKey(address)) ?? 'null') as unknown
    if (Array.isArray(raw) && raw.length === 8) return raw.map((n) => (typeof n === 'number' && n >= 0 ? Math.floor(n) : 0))
  } catch {
    /* fall through to the empty counters */
  }
  return empty
}

function addUsed(address: string, id: number, n: number) {
  const used = loadUsed(address)
  used[id] += n
  try {
    localStorage.setItem(usedKey(address), JSON.stringify(used))
  } catch {
    /* storage can be full or blocked */
  }
}

/** The connected wallet's inventory, and a way to record that an item was used. */
export function useShopInventory() {
  const { address } = useAccount()
  const query = useReadContract({
    address: SHOP_ADDRESS,
    abi: shopAbi,
    functionName: 'balances',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address, refetchInterval: 8000 },
  })
  const [version, setVersion] = useState(0)
  const bought = query.data
  const inventory = useMemo<Inventory>(() => {
    if (!address || !bought) return EMPTY_INVENTORY
    const used = loadUsed(address)
    const left = (id: number) => Math.max(0, bought[id] - used[id])
    return { health: left(0), ammo: left(1), bigammo: left(2), shield: left(3), damage: left(4), speed: left(5), doubleshot: bought[6] > 0, fastgun: bought[7] > 0 }
    // `version` changes whenever an item is used, so the counters are read again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, bought, version])
  const markUsed = useCallback(
    (id: number, n: number) => {
      if (!address) return
      addUsed(address, id, n)
      setVersion((v) => v + 1)
    },
    [address],
  )
  return { inventory, markUsed }
}

/** Buying: checks the balance, approves exactly the price, then buys one item. The balance can never go negative. */
export function useShopBuy() {
  const { address, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState<number | null>(null)

  const buy = useCallback(
    async (item: ShopItem): Promise<boolean> => {
      if (!address || !publicClient) return false
      setBusy(item.id)
      try {
        const balance = await publicClient.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [address] })
        if (balance < item.price) {
          toast.error('Not enough USDC')
          return false
        }
        if (chainId !== CHAIN_ID) await switchChainAsync({ chainId: CHAIN_ID })
        const allowance = await publicClient.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'allowance', args: [address, SHOP_ADDRESS] })
        if (allowance < item.price) {
          const approval = await writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: [SHOP_ADDRESS, item.price], chainId: CHAIN_ID })
          const r = await publicClient.waitForTransactionReceipt({ hash: approval })
          if (r.status !== 'success') throw new Error('approval reverted')
        }
        const hash = await writeContractAsync({ address: SHOP_ADDRESS, abi: shopAbi, functionName: 'buy', args: [item.id, 1], chainId: CHAIN_ID })
        const receipt = await publicClient.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') throw new Error('reverted')
        await queryClient.invalidateQueries()
        sfx.coin()
        toast.success(`${item.name} bought for ${usd(item.price, 2)} USDC`)
        return true
      } catch (error) {
        const message = parseTxError(error)
        if (message) toast.error(message)
        return false
      } finally {
        setBusy(null)
      }
    },
    [address, chainId, publicClient, queryClient, switchChainAsync, writeContractAsync],
  )

  return { buy, busy }
}
