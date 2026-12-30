import { Loader2, Wallet } from 'lucide-react'
import type { WalletState } from '@/hooks/useWalletReady'

/**
 * Sits on top of the game map until a wallet is connected on Arc Testnet.
 * The map underneath is greyed out and paused; nothing can be moved, shot or opened through it.
 */
export default function WalletGate({
  state,
  wasPlaying,
  switching,
  onConnect,
  onSwitch,
}: {
  state: WalletState
  wasPlaying: boolean
  switching: boolean
  onConnect: () => void
  onSwitch: () => void
}) {
  if (state === 'ready') return null
  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center p-3"
      style={{ background: 'rgba(8,12,28,0.62)', backdropFilter: 'grayscale(1) blur(1.5px)', WebkitBackdropFilter: 'grayscale(1) blur(1.5px)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Wallet required"
    >
      <div className="glass-card w-full max-w-sm p-5 text-center">
        {state === 'checking' && (
          <p className="flex items-center justify-center gap-2 text-sm font-semibold">
            <Loader2 size={16} className="animate-spin" /> Checking your wallet...
          </p>
        )}
        {state === 'disconnected' && (
          <>
            {wasPlaying && <p className="mb-3 text-sm font-semibold text-pretty">Wallet disconnected — Connect Wallet to continue</p>}
            <button type="button" className="btn btn-primary w-full text-lg" onClick={onConnect}>
              <Wallet size={20} /> {wasPlaying ? 'Connect Wallet' : 'Connect Wallet to Play'}
            </button>
            <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>You need a wallet on Arc Testnet to play. Testnet only, test USDC has no real value.</p>
          </>
        )}
        {state === 'wrong-network' && (
          <>
            <p className="mb-3 text-sm font-semibold text-pretty">Wrong network — Switch to Arc Testnet</p>
            <button type="button" className="btn btn-primary w-full text-lg" disabled={switching} onClick={onSwitch}>
              {switching ? <Loader2 size={20} className="animate-spin" /> : null} Switch Network
            </button>
          </>
        )}
      </div>
    </div>
  )
}
