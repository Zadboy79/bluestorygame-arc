import type { Address } from 'viem'
import { arcTestnet } from 'viem/chains'
import { getUsdc } from '@/onchain-facts'
import { Amount, usdcDecimalsFor } from '@/onchain-money'

export const CHAIN_ID = arcTestnet.id

const usdcFact = getUsdc(CHAIN_ID)
if (!usdcFact) throw new Error('USDC is not available on this chain')
export const USDC_ADDRESS = usdcFact.address as Address

export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase()

export const shortAddr = (a?: string) => (a ? `${a.slice(0, 6)}...${a.slice(-4)}` : '')

export function usd(raw: bigint, digits = 2): string {
  return Amount.fromRaw(raw, usdcDecimalsFor(CHAIN_ID)).toFixed(digits)
}
