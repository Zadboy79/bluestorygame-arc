import { Loader2 } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { same, shortAddr, usd } from '@/lib/chain'
import { EmptyState } from '@/components/ui'
import { useWalletGate } from '@/hooks/useWalletGate'
import Avatar from './Avatar'
import { useBlueBoard } from './hooks'
import { useChainCharacters } from './customChain'
import { useBoard, useClock } from './tournament/tHooks'
import { lookName } from './characters'

export default function BlueLeaderboard() {
  const { rows, isLoading, isError } = useBlueBoard()
  const { address } = useWalletGate()
  const { week } = useClock()
  const weekly = useBoard(week).data
  const weekScore = new Map((weekly?.rows ?? []).map((r) => [r.player.toLowerCase(), r.score]))
  const customs = useChainCharacters(rows.slice(0, 30).map((r) => r.address))

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="animate-spin" size={28} />
      </div>
    )
  }
  if (isError) return <EmptyState title="Could not load the leaderboard" body="Check your connection. It retries automatically." />
  if (rows.length === 0) return <EmptyState title="No scores yet" body="Play a run, then post your score to take the first spot." />

  return (
    <div className="space-y-3">
      <div className="px-1">
        <h1 className="display text-2xl font-bold">Leaderboard</h1>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>Best score and USDC earned, stored onchain with each player's colors.</p>
      </div>
      <div className="glass-card p-1">
        <div className="grid grid-cols-[28px_1fr_58px_60px_80px] items-center gap-2 px-3 py-2">
          <span className="label">#</span>
          <span className="label">Player</span>
          <span className="label text-right" title="Tournament Score this week">Week</span>
          <span className="label text-right">Score</span>
          <span className="label text-right">USDC earned</span>
        </div>
        {rows.slice(0, 50).map((r, i) => {
          const mine = same(r.address, address)
          return (
            <div
              key={r.address}
              className="grid grid-cols-[28px_1fr_58px_60px_80px] items-center gap-2 rounded-2xl px-3 py-2"
              style={mine ? { background: 'rgba(133,177,237,0.2)' } : undefined}
            >
              <span className="display tnum text-sm font-bold" style={{ color: i < 3 ? 'var(--ink)' : 'var(--subtle)' }}>{i + 1}</span>
              <span className="flex min-w-0 items-center gap-2">
                <Avatar look={customs.get(r.address.toLowerCase()) ?? r.look} scale={0.8} />
                <span className="mono tnum truncate text-sm">
                  {customs.has(r.address.toLowerCase()) && <span className="mr-1.5 font-bold">{lookName(customs.get(r.address.toLowerCase())!)}</span>}
                  {shortAddr(r.address)}
                  {mine && (
                    <span className="ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: 'var(--accent)', color: '#fff' }}>YOU</span>
                  )}
                </span>
              </span>
              <span className="tnum text-right text-sm font-semibold" style={{ color: 'var(--muted)' }}>{weekScore.get(r.address.toLowerCase()) ?? '-'}</span>
              <span className="display tnum text-right text-lg font-bold">{r.best > 0 ? r.best : '-'}</span>
              <span className="tnum inline-flex items-center justify-end gap-1 text-right text-sm font-semibold">
                <TokenUSDC variant="branded" size={13} /> {usd(r.earned)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
