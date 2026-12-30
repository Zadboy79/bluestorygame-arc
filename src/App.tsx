import { useState } from 'react'
import Header from '@/components/Header'
import BlueStory from '@/blue/BlueStory'
import Landing, { type Entry } from '@/blue/Landing'

/** The landing page comes first; the game only starts when the player presses PLAY (or Hub). */
export default function App() {
  const [entry, setEntry] = useState<Entry | null>(null)

  return (
    <div className="night relative min-h-dvh overflow-hidden" style={{ background: 'var(--bg-gradient)' }}>
      <div className="night-stars pointer-events-none fixed inset-0" />
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div style={{ position: 'absolute', top: '8%', left: '5%', width: 280, height: 280, borderRadius: '50%', background: 'radial-gradient(circle, rgba(168,85,247,0.30) 0%, transparent 70%)', filter: 'blur(60px)' }} />
        <div style={{ position: 'absolute', bottom: '8%', right: '8%', width: 260, height: 260, borderRadius: '50%', background: 'radial-gradient(circle, rgba(47,128,255,0.26) 0%, transparent 70%)', filter: 'blur(58px)' }} />
      </div>
      {entry === null ? (
        <Landing onStart={setEntry} />
      ) : (
        <div className="relative z-10 mx-auto max-w-5xl px-3 pb-16 pt-3 sm:px-4">
          <Header onHome={() => setEntry(null)} />
          <BlueStory entry={entry} />
        </div>
      )}
    </div>
  )
}
