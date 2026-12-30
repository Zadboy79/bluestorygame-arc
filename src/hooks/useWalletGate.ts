import { useAccount } from 'wagmi'
import { useModal } from 'connectkit'

/** Shared "connect first" behaviour for every primary action. */
export function useWalletGate() {
  const { address, isConnected } = useAccount()
  const { setOpen } = useModal()
  return { address, isConnected, openConnect: () => setOpen(true) }
}
