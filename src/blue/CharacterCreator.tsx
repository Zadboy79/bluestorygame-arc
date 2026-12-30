// Create My Character: upload a photo for a pixel face, then pick skin, hair, outfit, accessory and a name.
import { useEffect, useRef, useState } from 'react'
import { Camera, Trash2, X } from 'lucide-react'
import { ACCESSORIES, FACE_SIZE, HAIR_COLORS, HAIR_STYLES, NAME_MAX, OUTFITS, SKIN_TONES, customLook, faceCanvas } from './customChar'
import { checkPhoto, loadPhoto, pixelatePhoto } from './faceTool'
import type { CustomSpec, Look } from './voxel'

interface Props {
  look: Look
  onChange: (look: Look) => void
  onClose: () => void
}

function Swatches({ label, colors, value, onPick }: { label: string; colors: { name: string; color: string }[]; value: string; onPick: (c: string) => void }) {
  return (
    <div>
      <p className="label mb-1.5">{label}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {colors.map((c) => (
          <button
            key={c.color}
            type="button"
            title={c.name}
            aria-label={`${label}: ${c.name}`}
            aria-pressed={value.toLowerCase() === c.color}
            onClick={() => onPick(c.color)}
            className="h-9 w-9 rounded-lg"
            style={{ background: c.color, border: value.toLowerCase() === c.color ? '3px solid var(--accent)' : '2px solid rgba(255,255,255,0.35)' }}
          />
        ))}
        <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-semibold" style={{ border: '2px dashed rgba(255,255,255,0.35)' }}>
          <input type="color" value={value} onChange={(e) => onPick(e.target.value)} className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0" aria-label={`${label}: custom color`} />
          Custom
        </label>
      </div>
    </div>
  )
}

function Choice<T extends string>({ label, items, value, onPick }: { label: string; items: { id: T; label: string }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div>
      <p className="label mb-1.5">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            aria-pressed={value === it.id}
            onClick={() => onPick(it.id)}
            className="glass-inner min-h-10 px-3 text-sm font-semibold capitalize"
            style={value === it.id ? { borderColor: 'var(--accent)', borderWidth: 2 } : undefined}
          >
            {it.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function FacePreview({ face }: { face: string | undefined }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    const tex = faceCanvas(face)
    if (!tex) return
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(tex, 0, 0, c.width, c.height)
  }, [face])
  return <canvas ref={ref} width={FACE_SIZE * 6} height={FACE_SIZE * 6} className="h-24 w-24 rounded-lg" style={{ imageRendering: 'pixelated', background: 'rgba(255,255,255,0.08)' }} aria-label="Pixel face preview" />
}

export default function CharacterCreator({ look, onChange, onClose }: Props) {
  const spec = look.custom
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)
  const [error, setError] = useState<string | null>(null)
  if (!spec) return null

  const update = (patch: Partial<CustomSpec>) => {
    const next = { ...spec, ...patch }
    onChange(customLook(next, look))
  }

  const rebuild = (img: HTMLImageElement, z: number, x: number, y: number) => {
    try {
      update({ face: pixelatePhoto(img, z, x, y) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not use this photo.')
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    const problem = checkPhoto(file)
    if (problem) {
      setError(problem)
      return
    }
    try {
      const img = await loadPhoto(file)
      setError(null)
      setPhoto(img)
      setZoom(1)
      setPanX(0)
      setPanY(0)
      rebuild(img, 1, 0, 0)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the photo.')
    }
  }

  return (
    <div className="glass-card space-y-4 p-4" role="group" aria-label="Create My Character">
      <div className="flex items-center justify-between gap-2">
        <p className="display text-lg font-bold">Create My Character</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close the character creator">
          <X size={16} /> Done
        </button>
      </div>

      <div className="glass-inner flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
        <FacePreview face={spec.face} />
        <div className="min-w-0 flex-1 space-y-2">
          <label className="btn btn-primary btn-sm cursor-pointer">
            <Camera size={16} /> {spec.face ? 'Change photo' : 'Upload photo'} (PNG or JPG, up to 5 MB)
            <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
          {error && (
            <p role="alert" className="text-xs font-semibold" style={{ color: '#ff8a8a' }}>
              {error}
            </p>
          )}
          {photo && (
            <div className="grid gap-1.5 text-xs" style={{ color: 'var(--muted)' }}>
              <label className="flex items-center gap-2">
                <span className="w-14">Zoom</span>
                <input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(e) => { const v = Number(e.target.value); setZoom(v); rebuild(photo, v, panX, panY) }} className="flex-1" />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-14">Left or right</span>
                <input type="range" min={-1} max={1} step={0.05} value={panX} onChange={(e) => { const v = Number(e.target.value); setPanX(v); rebuild(photo, zoom, v, panY) }} className="flex-1" />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-14">Up or down</span>
                <input type="range" min={-1} max={1} step={0.05} value={panY} onChange={(e) => { const v = Number(e.target.value); setPanY(v); rebuild(photo, zoom, panX, v) }} className="flex-1" />
              </label>
            </div>
          )}
          {spec.face && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPhoto(null); update({ face: undefined }) }}>
              <Trash2 size={14} /> Remove photo
            </button>
          )}
          <p className="text-xs text-pretty" style={{ color: 'var(--subtle)' }}>
            Your photo stays in your browser unless you save onchain. No photo? Your character gets a friendly default face.
          </p>
        </div>
      </div>

      <label className="block">
        <span className="label mb-1.5 block">Name (up to {NAME_MAX} characters)</span>
        <input
          value={spec.name}
          maxLength={NAME_MAX}
          onChange={(e) => update({ name: e.target.value.slice(0, NAME_MAX) })}
          className="glass-inner h-11 w-full px-3 font-semibold"
          style={{ color: 'var(--ink)' }}
          aria-label="Character name"
        />
      </label>

      <Swatches label="Skin tone" colors={SKIN_TONES} value={spec.skin} onPick={(c) => update({ skin: c })} />
      <Choice label="Hair style" items={HAIR_STYLES.map((h) => ({ id: h, label: h }))} value={spec.hairStyle} onPick={(h) => update({ hairStyle: h })} />
      <Swatches label="Hair colour" colors={HAIR_COLORS} value={spec.hairColor} onPick={(c) => update({ hairColor: c })} />
      <Choice label="Outfit" items={OUTFITS} value={spec.outfit} onPick={(o) => update({ outfit: o })} />
      <Choice label="Accessory" items={ACCESSORIES} value={spec.accessory} onPick={(a) => update({ accessory: a })} />
      <p className="text-xs" style={{ color: 'var(--subtle)' }}>
        Primary, Secondary and Accent colours: use the three colour pickers and the palettes on this page.
      </p>
    </div>
  )
}
