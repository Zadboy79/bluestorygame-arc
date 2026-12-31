import { useState } from 'react'
import { Check, Pencil, Plus, RotateCcw, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { useWalletGate } from '@/hooks/useWalletGate'
import Avatar from './Avatar'
import { PRESETS, loadCustomLook, sameColors, sameLook, saveLookLocal } from './lib'
import { CHARACTERS, characterDef, lookName } from './characters'
import CharacterCreator from './CharacterCreator'
import PassBar from './tournament/PassBar'
import { defaultCustomLook } from './customChar'
import { useMyChainCharacter, useSaveCharacter } from './customChain'
import { useBlueActions, useMyInfo } from './hooks'
import type { Look } from './voxel'

interface Props {
  look: Look
  onSave: (look: Look) => void
}

type ColorKey = 'primary' | 'secondary' | 'accent'
const CUSTOM_HINTS = ['Jacket, hoodie or suit', 'Shirt and trim', 'Cap, tie, strings and blaster']
const FIELDS: { key: ColorKey; label: string }[] = [
  { key: 'primary', label: 'Primary' },
  { key: 'secondary', label: 'Secondary' },
  { key: 'accent', label: 'Accent' },
]

export default function Customizer({ look, onSave }: Props) {
  const [draft, setDraft] = useState<Look>(look)
  const [custom, setCustom] = useState<Look | null>(loadCustomLook)
  const [editing, setEditing] = useState(false)
  const chainChar = useMyChainCharacter()
  const saveChar = useSaveCharacter()
  const saved = custom ?? chainChar.look
  const isCustom = draft.character === 'custom'
  const { isConnected, openConnect } = useWalletGate()
  const actions = useBlueActions()
  const { chainLook } = useMyInfo()
  const dirty = !sameLook(draft, look)
  const onchain = isCustom ? chainChar.look !== null && sameLook(chainChar.look, look) : chainLook !== null && sameColors(chainLook, look)
  const def = characterDef(draft.character)
  // Hub cosmetics (hat, outfit) stay on when you switch character or palette.
  const keep = (l: Look): Look => ({ ...l, ...(draft.hat ? { hat: draft.hat } : {}), ...(draft.outfit ? { outfit: draft.outfit } : {}) })

  const save = () => {
    saveLookLocal(draft)
    if (isCustom) setCustom(draft)
    onSave(draft)
    toast.success(isCustom ? 'Saved in this browser. Your character is used in your next run.' : 'Look saved. It is used in your next run.')
  }

  const saveOnchain = async () => {
    if (!isConnected) return openConnect()
    if (dirty) save()
    if (isCustom) await saveChar.save(draft)
    else await actions.saveLookOnchain(draft)
  }

  return (
    <div className="space-y-4">
      <div className="glass-card overflow-hidden">
        <div style={{ height: 4, background: 'var(--spectral)' }} />
        <div className="flex flex-col items-center gap-3 p-5 sm:flex-row sm:items-center sm:gap-6">
          <div className="glass-inner flex h-52 w-48 shrink-0 flex-col items-center justify-end pb-3">
            <Avatar look={draft} scale={2.2} />
            <p className="display mt-1 max-w-full truncate px-2 text-base font-bold">{lookName(draft)}</p>
          </div>
          <div className="w-full flex-1 space-y-3">
            {FIELDS.map(({ key, label }, i) => (
              <label key={key} className="glass-inner flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2">
                <input
                  type="color"
                  value={draft[key]}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                  className="h-10 w-10 shrink-0 cursor-pointer rounded-xl border-0 bg-transparent p-0"
                  aria-label={`${label} color`}
                />
                <span className="flex-1">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block text-xs" style={{ color: 'var(--muted)' }}>{isCustom ? CUSTOM_HINTS[i] : def.hints[i]}</span>
                </span>
                <span className="mono tnum text-xs uppercase" style={{ color: 'var(--subtle)' }}>{draft[key]}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="glass-card p-4">
        <p className="label mb-2">Team Arc characters</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {CHARACTERS.map((c) => {
            const selected = (draft.character ?? 'hero') === c.id
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setDraft(keep(c.look))}
                aria-pressed={selected}
                className="glass-inner flex min-h-32 flex-col items-center justify-end gap-1 px-2 pb-2 pt-2"
                style={selected ? { borderColor: 'var(--accent)', borderWidth: 2 } : undefined}
              >
                <Avatar look={c.id === (draft.character ?? 'hero') ? draft : c.look} scale={1.25} />
                <span className="text-sm font-bold">{c.name}</span>
                <span className="text-center text-[11px] leading-tight text-pretty" style={{ color: 'var(--muted)' }}>{c.tagline}</span>
              </button>
            )
          })}
          {saved ? (
            <div
              className="glass-inner relative flex min-h-32 flex-col items-center justify-end gap-1 px-2 pb-2 pt-2"
              style={isCustom ? { borderColor: 'var(--accent)', borderWidth: 2 } : undefined}
            >
              <button type="button" className="absolute inset-0" aria-label={`Use ${saved.custom?.name ?? 'my character'}`} aria-pressed={isCustom} onClick={() => setDraft(keep(isCustom ? draft : saved))} />
              <Avatar look={isCustom ? draft : saved} scale={1.25} />
              <span className="max-w-full truncate text-sm font-bold">{lookName(isCustom ? draft : saved)}</span>
              <button type="button" className="relative z-10 flex min-h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold" style={{ color: 'var(--muted)', border: '1px solid rgba(255,255,255,0.25)' }} onClick={() => { setDraft(keep(isCustom ? draft : saved)); setEditing(true) }}>
                <Pencil size={12} /> Edit
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="glass-inner flex min-h-32 flex-col items-center justify-center gap-2 px-2 py-2"
              style={{ borderStyle: 'dashed', borderColor: 'var(--accent)', borderWidth: 2 }}
              onClick={() => { setDraft(keep(defaultCustomLook())); setEditing(true) }}
            >
              <Plus size={26} />
              <span className="text-center text-sm font-bold leading-tight">Create My Character</span>
            </button>
          )}
        </div>
      </div>

      {editing && isCustom && <CharacterCreator look={draft} onChange={setDraft} onClose={() => setEditing(false)} />}

      <PassBar compact />

      <div className="glass-card p-4">
        <p className="label mb-2">Palettes</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => setDraft({ ...draft, primary: p.look.primary, secondary: p.look.secondary, accent: p.look.accent })}
              className="glass-inner flex min-h-14 flex-col items-center justify-center gap-1.5 px-2 py-2"
              style={sameColors(p.look, draft) ? { borderColor: 'var(--accent)', borderWidth: 2 } : undefined}
            >
              <span className="flex gap-1">
                {[p.look.primary, p.look.secondary, p.look.accent].map((c) => (
                  <span key={c} className="h-4 w-4 rounded-md" style={{ background: c }} />
                ))}
              </span>
              <span className="text-xs font-semibold">{p.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button className="btn btn-primary flex-1" disabled={!dirty} onClick={save}>
          <Check size={18} /> {dirty ? (isCustom ? 'Save locally (free)' : 'Save look') : 'Saved'}
        </button>
        <button className="btn btn-ghost flex-1" disabled={actions.busy !== null || saveChar.busy || (!dirty && onchain)} onClick={() => void saveOnchain()}>
          <Upload size={18} /> {actions.busy ?? (saveChar.busy ? 'Saving...' : onchain && !dirty ? 'Saved onchain' : isConnected ? 'Save onchain (gas only)' : 'Connect to save onchain')}
        </button>
        <button className="btn btn-ghost" onClick={() => setDraft(keep(isCustom ? defaultCustomLook() : def.look))} aria-label={`Reset ${def.name} colors`}>
          <RotateCcw size={18} />
        </button>
      </div>
      <p className="text-center text-xs text-pretty" style={{ color: 'var(--subtle)' }}>
        {isCustom
          ? 'Your photo stays in your browser unless you save onchain. Saving onchain stores only your small 16 by 16 pixel face and look for this wallet, and costs only gas.'
          : 'Your character and colors are stored in this browser. Saving onchain costs only gas and stores your three colors for the leaderboard.'}
      </p>
    </div>
  )
}
