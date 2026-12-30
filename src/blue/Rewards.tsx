import { useState } from 'react'
import { Coins, PlusCircle } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { toast } from 'sonner'
import { parseUsdc } from '@/onchain-money'
import { useWalletGate } from '@/hooks/useWalletGate'
import { usd } from '@/lib/chain'
import { ZONE_ACCENTS, ZONE_NAMES } from './zones'
import { DAILY_CAP, MAX_WAVES_PER_CLAIM, REWARD_PER_WAVE } from './lib'
import { useBlueActions, useMyInfo, useRewardState } from './hooks'

export default function Rewards({ waves }: { waves: number[] }) {
  const { isConnected, openConnect } = useWalletGate()
  const actions = useBlueActions()
  const { zonesMask, earnedToday, remainingToday, pool } = useRewardState()
  const { earned } = useMyInfo()
  const [fund, setFund] = useState('1')
  const [showFund, setShowFund] = useState(false)
  const busy = actions.busy !== null
  const remaining = remainingToday ?? DAILY_CAP

  const addToPool = async () => {
    if (!isConnected) return openConnect()
    let amount = 0n
    try {
      amount = parseUsdc(fund)
    } catch {
      toast.error('Enter a USDC amount like 1 or 0.5.')
      return
    }
    if (amount <= 0n) {
      toast.error('Enter an amount above zero.')
      return
    }
    await actions.fundPool(amount)
  }

  return (
    <section className="glass-card p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <p className="label flex items-center gap-1.5">
          <Coins size={13} /> Rewards
        </p>
        <p className="display tnum text-xl font-bold leading-none">
          {usd(earnedToday)} <span className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>/ {usd(DAILY_CAP)} USDC today</span>
        </p>
        <div className="h-2 min-w-24 flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(18,45,69,0.12)' }}>
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, Number((earnedToday * 100n) / DAILY_CAP))}%`, background: 'var(--spectral)' }} />
        </div>
        <p className="pill tnum inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold">
          Pool <TokenUSDC variant="branded" size={14} /> {pool === null ? '...' : usd(pool)}
        </p>
        <p className="tnum text-xs font-semibold" style={{ color: 'var(--muted)' }}>Lifetime {usd(earned)}</p>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {ZONE_NAMES.map((name, i) => {
          const w = waves[i] ?? 0
          const claimed = ((zonesMask >> i) & 1) === 1
          const raw = BigInt(w) * REWARD_PER_WAVE
          const potential = raw > remaining ? remaining : raw
          const low = pool !== null && pool < potential
          const canClaim = w > 0 && !claimed && potential > 0n
          return (
            <div key={name} className="glass-inner flex items-center gap-2.5 py-1.5 pl-2.5 pr-1.5">
              <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: ZONE_ACCENTS[i] }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-tight">{name}</p>
                <p className="truncate text-xs leading-tight" style={{ color: 'var(--muted)' }}>
                  {w} {w === 1 ? 'wave' : 'waves'} today{low ? ' · pool low' : ''}
                </p>
              </div>
              {claimed ? (
                <span className="pill px-3 py-2.5 text-xs font-semibold" style={{ color: 'var(--success)' }}>Claimed</span>
              ) : (
                <button
                  className="btn btn-primary btn-sm shrink-0 px-3"
                  disabled={busy || (isConnected && !canClaim)}
                  onClick={() => (isConnected ? void actions.claimReward(i, w) : openConnect())}
                >
                  {isConnected ? (actions.busy ?? (canClaim ? `Claim ${usd(potential)}` : 'Play to earn')) : 'Connect'}
                </button>
              )}
            </div>
          )
        })}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          {usd(REWARD_PER_WAVE)} USDC per wave survived (up to {MAX_WAVES_PER_CLAIM}), once per zone a day, {usd(DAILY_CAP)} USDC daily cap.
        </p>
        <button type="button" className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--accent-hover)' }} onClick={() => setShowFund((v) => !v)}>
          <PlusCircle size={14} /> Add USDC to the reward pool
        </button>
      </div>
      {showFund && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <input
            inputMode="decimal"
            value={fund}
            onChange={(e) => setFund(e.target.value)}
            aria-label="USDC amount to add to the pool"
            className="glass-inner tnum h-11 w-28 px-3 text-sm outline-none"
          />
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void addToPool()}>
            {actions.busy ?? 'Add to pool'}
          </button>
          <p className="text-xs text-pretty" style={{ color: 'var(--subtle)' }}>Pool funds can only leave as player rewards and cannot be withdrawn.</p>
        </div>
      )}
    </section>
  )
}
