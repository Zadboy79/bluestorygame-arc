// The Battle Pass progress bar and its ten rewards. Compact on the Customize screen, full on the Tournament tab.
import { useSyncExternalStore } from 'react'
import { useAccount } from 'wagmi'
import { Check, Gift, Lock } from 'lucide-react'
import { LEVEL_POINTS, PASS_REWARDS, loadSeasonPoints, progressFor, seasonInfo, subscribePass } from './pass'

let tick = 0
subscribePass(() => {
  tick += 1
})

export function useSeasonPoints(): number {
  const { address } = useAccount()
  useSyncExternalStore(subscribePass, () => tick, () => 0)
  return loadSeasonPoints(address)
}

export default function PassBar({ compact = false }: { compact?: boolean }) {
  const points = useSeasonPoints()
  const season = seasonInfo()
  const p = progressFor(points)
  const next = PASS_REWARDS.find((r) => r.level === p.level + 1)
  return (
    <div className="glass-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="label flex items-center gap-1.5">
          <Gift size={14} /> Battle Pass · Season {season.index + 1}
        </p>
        <p className="text-xs" style={{ color: 'var(--muted)' }}>{season.daysLeft} days left</p>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3">
        <p className="display text-lg font-bold">Level {p.level} <span className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>/ 10</span></p>
        <p className="tnum text-sm font-semibold">{points} Season Points</p>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.12)' }} role="progressbar" aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Battle Pass progress">
        <div className="h-full rounded-full" style={{ width: `${Math.max(3, p.pct)}%`, background: 'linear-gradient(90deg,#38bdf8,#a855f7,#ff4fd8)' }} />
      </div>
      <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
        {next ? `${p.to - points} more points to level ${next.level}: ${next.name}` : 'All ten levels unlocked. Nice!'} Season Points come from playing, never from the Shop.
      </p>
      {!compact && (
        <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {PASS_REWARDS.map((r) => {
            const open = p.level >= r.level
            return (
              <li key={r.level} className="glass-inner flex items-center gap-2 px-2.5 py-2" style={{ opacity: open ? 1 : 0.62 }}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold" style={{ background: open ? '#2fd6a0' : 'rgba(255,255,255,0.14)', color: open ? '#06281c' : 'var(--muted)' }}>
                  {open ? <Check size={15} /> : r.level}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold">{r.name}</span>
                  <span className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--muted)' }}>
                    {open ? 'Unlocked' : <><Lock size={10} /> {LEVEL_POINTS[r.level - 1]} pts</>}
                  </span>
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
