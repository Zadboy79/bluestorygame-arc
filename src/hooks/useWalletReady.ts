import { useAccount, useSwitchChain } from 'wagmi'
import { useModal } from 'connectkit'
import { CHAIN_ID } from '@/lib/chain'

export type WalletState = 'checking' | 'disconnected' | 'wrong-network' | 'ready'

/** Playing needs a connected wallet on Arc Testnet. This is the one place that decides it. */
export function useWalletReady() {
  const { address, isConnected, chainId, status } = useAccount()
  const { switchChain, isPending } = useSwitchChain()
  const { setOpen } = useModal()
  const checking = status === 'connecting' || status === 'reconnecting'
  const state: WalletState = checking ? 'checking' : !isConnected ? 'disconnected' : chainId !== CHAIN_ID ? 'wrong-network' : 'ready'
  return {
    state,
    ready: state === 'ready',
    address,
    openConnect: () => setOpen(true),
    switchNetwork: () => switchChain({ chainId: CHAIN_ID }),
    switching: isPending,
  }
}
