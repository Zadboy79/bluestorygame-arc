// Weekly Tournament: join with 0.10 test USDC, one prize pool, server-checked points, daily quests, Boss Raid, Battle Pass, prizes.
import { useEffect, useMemo, useState } from 'react'
import { useAccount } from 'wagmi'
import { Award, Check, Flame, Gamepad2, Loader2, Skull, Swords, Trophy, Users } from 'lucide-react'
import { usd, shortAddr, same } from '@/lib/chain'
import { useWalletReady } from '@/hooks/useWalletReady'
import PassBar from './PassBar'
import { ENTRY_FEE, SHARE_TABLE, countdown, isRaidDay, prizeShare } from './tLib'
import { QUESTS, useQuests } from './tracker'
import { useBoard, useClaim, useClock, useJoin, usePending, useSync, useTournament } from './tHooks'
import { GAME_SERVER, serverConfigured } from './serverApi'

const CARD = 'glass-card p-4'

interface Props {
  onStartRaid: () => void
}

interface RaidStatus {
  open: boolean
  players: number
  hp: number
  maxHp: number
}

function useRaidStatus(): { raid: RaidStatus | null; awake: boolean } {
  const [raid, setRaid] = useState<RaidStatus | null>(null)
  const [awake, setAwake] = useState(false)
  useEffect(() => {
    if (!serverConfigured) return
    let stop = false
    const poll = async () => {
      try {
        const res = await fetch(`${GAME_SERVER}/health`)
        const body = (await res.json()) as { raid?: RaidStatus }
        if (!stop) {
          setRaid(body.raid ?? null)
          setAwake(true)
        }
      } catch {
        if (!stop) setAwake(false)
      }
    }
    void poll()
    const id = setInterval(() => void poll(), 15_000)
    return () => {
      stop = true
      clearInterval(id)
    }
  }, [])
  return { raid, awake }
}

export default function TournamentTab({ onStartRaid }: Props) {
  const { address } = useAccount()
  const wallet = useWalletReady()
  const t = useTournament()
  const { now, day } = useClock()
  const quests = useQuests()
  const pending = usePending()
  const join = useJoin()
  const sync = useSync()
  const claim = useClaim()
  const { raid, awake } = useRaidStatus()
  const [boardWeek, setBoardWeek] = useState<'this' | 'last'>('this')
  const board = useBoard(boardWeek === 'this' ? t.week : t.week - 1)

  const raidToday = isRaidDay(day)
  const mine = useMemo(() => board.data?.rows.find((r) => same(r.player, address)), [board.data, address])
  const myRank = mine?.rank
  const effectiveStreak = t.streak > 0 && t.lastFullDay >= day - 1 ? t.streak : 0
  const poolText = usd(t.pool, 2)

  if (!wallet.ready) {
    return (
      <div className={`${CARD} mx-auto max-w-xl text-center`}>
        <Trophy className="mx-auto" size={28} />
        <p className="display mt-2 text-lg font-bold">Weekly Tournament</p>
        <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>Connect your wallet on Arc Testnet to see the prize pool and join.</p>
        <button type="button" className="btn btn-primary mt-3" onClick={() => (wallet.state === 'wrong-network' ? wallet.switchNetwork() : wallet.openConnect())}>
          {wallet.state === 'wrong-network' ? 'Switch Network' : 'Connect Wallet'}
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <section className={CARD} style={{ borderColor: 'rgba(255,226,122,0.4)' }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="label flex items-center gap-1.5"><Trophy size={14} /> Weekly Tournament · Week {t.week}</p>
            <p className="display mt-1 text-2xl font-extrabold sm:text-3xl">Prize Pool: {poolText} TEST USDC</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm" style={{ color: 'var(--muted)' }}>
              <Users size={14} /> {t.players} {t.players === 1 ? 'player' : 'players'} joined · ends in {countdown(t.endSec - now)} (Sunday 23:59 UTC)
            </p>
          </div>
          <div className="w-full sm:w-auto">
            {t.joined ? (
              <div className="glass-inner px-4 py-2 text-center">
                <p className="flex items-center justify-center gap-1.5 text-xs font-semibold" style={{ color: '#2fd6a0' }}><Check size={14} /> You joined this week</p>
                <p className="display tnum text-2xl font-extrabold">{t.score}</p>
                <p className="text-[11px]" style={{ color: 'var(--muted)' }}>Your Tournament Score{myRank ? ` · rank ${myRank}` : ''}</p>
              </div>
            ) : (
              <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={join.busy} onClick={() => void join.join()}>
                {join.busy ? <Loader2 size={18} className="animate-spin" /> : <Trophy size={18} />} Join for {usd(ENTRY_FEE, 2)} TEST USDC
              </button>
            )}
          </div>
        </div>
        {!t.joined && (
          <p className="mt-2 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
            Not joined? You can still play for free, but your Score does not count for the Tournament and you cannot win the Pool.
          </p>
        )}
        {pending.items.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2" style={{ background: 'rgba(47,214,160,0.14)', border: '1px solid rgba(47,214,160,0.45)' }}>
            <p className="text-sm font-semibold">+{pending.points} Tournament points are ready ({pending.items.length} checked by the game server). Save them before 00:00 UTC.</p>
            <button type="button" className="btn btn-primary btn-sm" disabled={sync.busy} onClick={() => void sync.sync(pending.items)}>
              {sync.busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Sync points (gas only)
            </button>
          </div>
        )}
        <p className="mt-3 text-xs font-semibold" style={{ color: '#ffd23f' }}>Testnet only — test USDC has no real value. Entry fee is test USDC only.</p>
        <p className="text-xs" style={{ color: 'var(--subtle)' }}>Testnet Tournament — scores are checked onchain where possible: the game server checks every award and signs it, and the contract caps it per day.</p>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <div className={CARD}>
          <p className="label flex items-center gap-1.5"><Flame size={14} /> Daily Quests</p>
          <ul className="mt-2 space-y-2">
            {QUESTS.map((q) => {
              const progress = q.id === 0 ? quests.kills : q.id === 1 ? quests.waves : quests.hub ? 1 : 0
              const done = quests.done[q.id]
              const saved = ((t.questMask >> q.id) & 1) === 1
              return (
                <li key={q.id} className="glass-inner px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                    <span>{q.label}</span>
                    <span className="tnum text-xs" style={{ color: done ? '#2fd6a0' : 'var(--muted)' }}>
                      {saved ? 'Saved +10' : done ? (t.joined ? 'Done: sync to save' : 'Done (join to count)') : `${Math.min(progress, q.need)} / ${q.need}`}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.12)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (progress / q.need) * 100)}%`, background: done ? '#2fd6a0' : '#38bdf8' }} />
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
            +10 Tournament Score per quest, +50 more for all three in a day. Streak: <b>{effectiveStreak}</b> {effectiveStreak === 1 ? 'day' : 'days'} in a row. All three quests for 3 days in a row gives +100 Tournament Score.
          </p>
        </div>

        <div className={CARD}>
          <p className="label flex items-center gap-1.5"><Skull size={14} /> Boss Raid — weekend co-op</p>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
            Saturday and Sunday (UTC): one giant Boss with 50x HP, up to 4 players share the same HP bar. Free to join, no entry fee. Only Tournament players earn Tournament Score. Biggest damage +100, then +60, +40, +20.
          </p>
          {raidToday ? (
            <>
              <div className="mt-2 h-3 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.12)' }}>
                <div className="h-full rounded-full" style={{ width: `${raid ? Math.round((raid.hp / raid.maxHp) * 100) : 100}%`, background: 'linear-gradient(90deg,#ff2d55,#ff7a3c)' }} />
              </div>
              <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                {awake ? `${raid?.players ?? 0} of 4 players in the raid now · Boss HP ${raid?.hp ?? 1000} / ${raid?.maxHp ?? 1000}` : 'The game server is waking up (about a minute)...'}
              </p>
              <button type="button" className="btn btn-primary mt-3 w-full" onClick={onStartRaid}>
                <Swords size={18} /> Join the Boss Raid
              </button>
            </>
          ) : (
            <p className="mt-3 rounded-2xl px-3 py-2 text-sm font-semibold" style={{ background: 'rgba(255,255,255,0.08)' }}>Closed today. The Boss Raid opens on Saturday and Sunday (UTC).</p>
          )}
        </div>
      </section>

      <PassBar />

      <section className={CARD}>
        <p className="label flex items-center gap-1.5"><Gamepad2 size={14} /> Hub mini-games</p>
        <p className="mt-1 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
          In Blue Night Hub: Disco Dance (arrow keys in rhythm, +1 per correct press, up to +20 a day) and Arcade Shooting (30 seconds of targets, +1 per hit, up to +20 a day). Mini-game points are capped at +40 a day, with no extra entry fee.
        </p>
      </section>

      {t.past.some((p) => p.joined) && (
        <section className={CARD}>
          <p className="label flex items-center gap-1.5"><Award size={14} /> Your prizes</p>
          <ul className="mt-2 space-y-2">
            {t.past
              .filter((p) => p.joined)
              .map((p) => (
                <li key={p.week} className="glass-inner flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="font-semibold">Week {p.week}</span>
                  {!p.finalized ? (
                    <button type="button" className="btn btn-ghost btn-sm" disabled={claim.busy === p.week} onClick={() => void claim.run(p.week, false, false)}>
                      {claim.busy === p.week ? <Loader2 size={16} className="animate-spin" /> : null} Save the week's results
                    </button>
                  ) : p.rank === 0 ? (
                    <span style={{ color: 'var(--muted)' }}>No prize this week</span>
                  ) : p.claimed ? (
                    <span style={{ color: '#2fd6a0' }}>Rank {p.rank}: claimed {usd(p.prize, 2)} USDC</span>
                  ) : p.open ? (
                    <button type="button" className="btn btn-primary btn-sm" disabled={claim.busy === p.week} onClick={() => void claim.run(p.week, true, true)}>
                      {claim.busy === p.week ? <Loader2 size={16} className="animate-spin" /> : <Trophy size={16} />} Claim prize · rank {p.rank} · {usd(p.prize, 2)} USDC
                    </button>
                  ) : (
                    <span style={{ color: 'var(--muted)' }}>Claim window closed; it went back to the Pool</span>
                  )}
                </li>
              ))}
          </ul>
        </section>
      )}

      <section className={CARD}>
        <p className="label">How the Prize Pool is split</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SHARE_TABLE.map((r) => (
            <div key={r.rank} className="glass-inner px-3 py-2 text-center">
              <p className="text-xs" style={{ color: 'var(--muted)' }}>{r.rank}</p>
              <p className="display text-base font-extrabold">{r.pct}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          The contract pays automatically, with no owner. The top 10 is worked out once at the end of the week by the game server and the contract only pays that list. Winners press Claim prize. Unclaimed prizes and empty places stay in the Pool for the next week.
        </p>
      </section>

      <section id="tournament-board" className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="label flex items-center gap-1.5"><Trophy size={14} /> Full leaderboard · top 100</p>
          <div className="pill flex p-0.5 text-xs font-semibold">
            {(['this', 'last'] as const).map((v) => (
              <button key={v} type="button" className="min-h-9 rounded-full px-3" style={boardWeek === v ? { background: 'var(--accent)', color: '#fff' } : { color: 'var(--muted)' }} onClick={() => setBoardWeek(v)}>
                {v === 'this' ? 'This week' : 'Last week'}
              </button>
            ))}
          </div>
        </div>
        {board.isLoading ? (
          <p className="mt-3 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}><Loader2 size={16} className="animate-spin" /> Loading the scores (the game server may be waking up)...</p>
        ) : !board.data || board.data.rows.length === 0 ? (
          <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>No Tournament scores yet this week. Join, play a Wave and sync your points to take the first spot.</p>
        ) : (
          <>
            <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
              {board.data.ended ? 'Final prize shares' : 'Prize share if the week ended now'} of {usd(BigInt(board.data.pool), 2)} USDC.
            </p>
            <div className="mt-2 max-h-96 overflow-y-auto rounded-2xl">
              {board.data.rows.map((r) => {
                const prize = r.rank <= 10 ? prizeShare(BigInt(board.data!.pool), r.rank) : 0n
                const you = same(r.player, address)
                return (
                  <div key={r.player} className="grid grid-cols-[32px_1fr_64px_92px] items-center gap-2 px-3 py-1.5 text-sm" style={you ? { background: 'rgba(133,177,237,0.22)', borderRadius: 12 } : undefined}>
                    <span className="tnum font-bold" style={{ color: r.rank <= 3 ? '#ffe27a' : 'var(--subtle)' }}>{r.rank}</span>
                    <span className="mono truncate">{shortAddr(r.player)}{you ? ' (you)' : ''}</span>
                    <span className="tnum text-right font-semibold">{r.score}</span>
                    <span className="tnum text-right text-xs" style={{ color: prize > 0n ? '#2fd6a0' : 'var(--subtle)' }}>{prize > 0n ? `${usd(prize, 2)} USDC` : '—'}</span>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </section>
    </div>
  )
}

