// Sound settings: the Hub music and the game music each have their own volume.
import { useState } from 'react'
import { Settings, X } from 'lucide-react'
import { audio } from './audio'

interface Props {
  /** Classes that place the whole control (button and panel). */
  className?: string
  /** Classes that place the panel next to the button. */
  panelClass?: string
}

export default function AudioSettings({ className = '', panelClass = 'bottom-14 left-0' }: Props) {
  const [open, setOpen] = useState(false)
  const [vol, setVol] = useState(audio.getVolumes)

  const set = (world: 'hub' | 'game', pct: number) => {
    audio.setVolume(world, pct / 100)
    setVol(audio.getVolumes())
  }

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Sound settings"
        aria-expanded={open}
        className="pill flex h-11 w-11 items-center justify-center"
      >
        {open ? <X size={18} /> : <Settings size={18} />}
      </button>
      {open && (
        <div className={`absolute z-30 w-64 rounded-2xl p-3 ${panelClass}`} style={{ background: 'rgba(14,24,56,0.96)', border: '1px solid rgba(126,241,255,0.3)', color: '#eaf1ff' }} role="dialog" aria-label="Sound settings">
          <p className="mb-2 text-sm font-bold">Sound settings</p>
          {(
            [
              ['hub', 'Hub music', 'Blue Night Hub, with the crowd and the food stalls'],
              ['game', 'Game music', 'Blue Street, Sunny Block and Violet Lane'],
            ] as const
          ).map(([world, label, hint]) => (
            <label key={world} className="mb-2 block">
              <span className="flex items-center justify-between text-xs font-semibold">
                {label}
                <span className="tnum">{Math.round(vol[world] * 100)}%</span>
              </span>
              <input type="range" min={0} max={100} step={5} value={Math.round(vol[world] * 100)} onChange={(e) => set(world, Number(e.target.value))} className="mt-1 h-8 w-full" aria-label={label} />
              <span className="block text-[11px]" style={{ color: '#9db0d8' }}>{hint}</span>
            </label>
          ))}
          <p className="text-[11px]" style={{ color: '#9db0d8' }}>The speaker button still mutes everything.</p>
        </div>
      )}
    </div>
  )
}
