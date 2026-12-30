import { useEffect, useState } from 'react'
import { ChevronRight, Lock } from 'lucide-react'
import { ZONE_ACCENTS, ZONE_NAMES } from './zones'
import { MAX_SAFETY, type Mode, type Snapshot } from './engine'

interface Info {
  mode: Mode
  zone: number
  wave: number
  dirs: string[]
  safety: number
  zombies: number
  unlocked: number
  cleared: number[]
}

/** Zone route (which neighborhood you are in and what is unlocked) and a live status line. The round radar is drawn inside the game view. */
export default function Minimap({ getSnapshot }: { getSnapshot: () => Snapshot | null }) {
  const [info, setInfo] = useState<Info | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => {
      const s = getSnapshot()
      if (s) setInfo({ mode: s.mode, zone: s.zone, wave: s.wave, dirs: s.dirs, safety: s.safety, zombies: s.zombies.length, unlocked: s.unlocked, cleared: s.cleared })
    }, 300)
    return () => window.clearInterval(timer)
  }, [getSnapshot])

  const zone = info?.zone ?? 0
  const playing = info?.mode === 'playing'

  return (
    <div className="glass-card flex flex-col gap-2 p-2.5 md:flex-row md:items-center md:gap-4">
      <div className="flex items-center justify-between gap-1 md:w-[58%] md:shrink-0" aria-label="Zone map">
        {ZONE_NAMES.map((name, i) => {
          const here = i === zone
          const locked = playing ? i > (info?.unlocked ?? 0) : i > 0
          return (
            <div key={name} className="flex min-w-0 flex-1 items-center gap-1">
              <div
                className="min-w-0 flex-1 rounded-xl px-2 py-1.5 text-center"
                style={{
                  background: here ? ZONE_ACCENTS[i] : 'rgba(255,255,255,0.5)',
                  color: here ? '#fff' : 'var(--ink)',
                  border: `2px solid ${here ? ZONE_ACCENTS[i] : 'rgba(18,45,69,0.1)'}`,
                  opacity: locked ? 0.55 : 1,
                }}
              >
                <p className="flex items-center justify-center gap-1 truncate text-xs font-bold">
                  {locked && <Lock size={11} />} {name}
                </p>
                <p className="text-[10px] font-semibold opacity-80">{here ? 'You are here' : locked ? 'Locked' : `${info?.cleared[i] ?? 0} cleared`}</p>
              </div>
              {i < ZONE_NAMES.length - 1 && <ChevronRight size={14} style={{ color: 'var(--subtle)' }} className="shrink-0" />}
            </div>
          )
        })}
      </div>
      <p className="min-w-0 flex-1 text-xs leading-snug text-pretty" style={{ color: 'var(--muted)' }}>
        {playing
          ? `${ZONE_NAMES[zone]} · Wave ${info?.wave} · ${info?.zombies} zombies · incoming from the ${info?.dirs.join(', ')} · street safety ${info?.safety}/${MAX_SAFETY}`
          : 'The round map in the corner shows the whole neighborhood (you are blue, zombies red). Clear 2 waves, then walk to the east end of the main street for the next zone.'}
      </p>
    </div>
  )
}
