import { useEffect, useState } from 'react'
import { useAccount } from 'wagmi'
import { Medal, Palette, Crosshair, ShoppingBag, Trophy } from 'lucide-react'
import GameView from './GameView'
import type { Entry } from './Landing'
import Customizer from './Customizer'
import BlueLeaderboard from './BlueLeaderboard'
import UsdcShop from './shop/UsdcShop'
import { useWalletReady } from '@/hooks/useWalletReady'
import { loadLook, saveLookLocal } from './lib'
import TournamentTab from './tournament/TournamentTab'
import { useTournament } from './tournament/tHooks'
import { tracker } from './tournament/tracker'

type Tab = 'play' | 'style' | 'board' | 'shop' | 'tournament'

const TABS: { id: Tab; label: string; icon: typeof Crosshair }[] = [
  { id: 'play', label: 'Play', icon: Crosshair },
  { id: 'shop', label: 'Shop', icon: ShoppingBag },
  { id: 'tournament', label: 'Tournament', icon: Trophy },
  { id: 'style', label: 'Customize', icon: Palette },
  { id: 'board', label: 'Leaderboard', icon: Medal },
]

export default function BlueStory({ entry }: { entry: Entry }) {
  const wallet = useWalletReady()
  const [tab, setTab] = useState<Tab>('play')
  const [look, setLook] = useState(loadLook)
  const [raidPending, setRaidPending] = useState(false)
  const { address } = useAccount()
  const tournament = useTournament()
  // the game counts quests and signs points for this wallet while you play, whichever tab is open
  useEffect(() => {
    tracker.setWallet(address, tournament.joined)
  }, [address, tournament.joined])

  return (
    <div>
      <nav className="pill mx-auto mb-2.5 grid max-w-2xl grid-cols-5 p-1" aria-label="Blue Story sections">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id
          return (
            <button
              key={id}
              onClick={() => {
                if ((id === 'shop' || id === 'tournament') && !wallet.ready) {
                  if (wallet.state === 'wrong-network') wallet.switchNetwork()
                  else wallet.openConnect()
                  return
                }
                setTab(id)
              }}
              aria-current={active ? 'page' : undefined}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors"
              style={active ? { background: 'var(--accent)', color: '#fff' } : { color: 'var(--muted)' }}
            >
              <Icon size={15} /> {label}
            </button>
          )
        })}
      </nav>
      {tab === 'play' && (
        <GameView
          look={look}
          entry={entry}
          raidPending={raidPending}
          onRaidStarted={() => setRaidPending(false)}
          onOpenBoard={() => {
            setTab('tournament')
            setTimeout(() => document.getElementById('tournament-board')?.scrollIntoView({ behavior: 'smooth' }), 150)
          }}
          onLook={(next) => {
            saveLookLocal(next)
            setLook(next)
          }}
        />
      )}
      {tab === 'shop' && (
        <div className="mx-auto max-w-3xl">
          <UsdcShop />
        </div>
      )}
      {tab === 'tournament' && <TournamentTab
          onStartRaid={() => {
            setRaidPending(true)
            setTab('play')
          }}
        />}
      {tab === 'style' && <Customizer look={look} onSave={setLook} />}
      {tab === 'board' && <BlueLeaderboard />}
      <footer className="mt-4 text-center text-xs text-pretty" style={{ color: 'var(--subtle)' }}>
        <p>Playing is free. Posting a new personal best costs 0.05 USDC. Scores are reported by the game in your browser, so the leaderboard is for fun.</p>
      </footer>
    </div>
  )
}
