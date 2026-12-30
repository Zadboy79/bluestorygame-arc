import { useAccount, useSwitchChain } from 'wagmi'
import { ConnectKitButton } from 'connectkit'
import { TokenUSDC } from '@web3icons/react'
import { CHAIN_ID, shortAddr, usd } from '@/lib/chain'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import Avatar from '@/blue/Avatar'
import { DEFAULT_LOOK } from '@/blue/voxel'

export default function Header({ onHome }: { onHome?: () => void }) {
  const { isConnected, chainId } = useAccount()
  const { switchChain, isPending } = useSwitchChain()
  const balance = useUsdcBalance()
  const wrongChain = isConnected && chainId !== CHAIN_ID

  return (
    <header className="mb-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="flex min-h-11 items-center gap-2" onClick={onHome} aria-label="Back to the start page">
          <Avatar look={DEFAULT_LOOK} scale={0.6} />
          <span className="display text-xl font-bold">Blue Story</span>
        </button>
        <div className="flex items-center gap-2">
          {isConnected && balance !== undefined && !wrongChain && (
            <span className="pill tnum inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-semibold">
              <TokenUSDC variant="branded" size={18} /> {usd(balance)}
            </span>
          )}
          <ConnectKitButton.Custom>
            {({ isConnected: connected, show, address }) => (
              <button type="button" className="btn btn-primary btn-sm" onClick={show}>
                {connected ? shortAddr(address) : 'Connect'}
              </button>
            )}
          </ConnectKitButton.Custom>
        </div>
      </div>
      {wrongChain && (
        <div className="glass-card flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm">Switch to Arc Testnet to post scores.</span>
          <button className="btn btn-primary btn-sm" disabled={isPending} onClick={() => switchChain({ chainId: CHAIN_ID })}>
            Switch network
          </button>
        </div>
      )}
    </header>
  )
}
