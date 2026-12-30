// Create My Character: the data model, the byte format saved onchain, and the voxel drawing of a player-made character.
import { block, shade, type CustomSpec, type Look } from './voxel'
import { drawHair } from './hub/citizenArt'
import type { Citizen } from './hub/citizen'

type Ctx = CanvasRenderingContext2D

export const HAIR_STYLES: CustomSpec['hairStyle'][] = ['short', 'long', 'curly', 'spiky', 'bald', 'ponytail']
export const OUTFITS: { id: CustomSpec['outfit']; label: string }[] = [
  { id: 'jacket', label: 'Jacket' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'suit', label: 'Suit' },
]
export const ACCESSORIES: { id: CustomSpec['accessory']; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'cap', label: 'Arc cap' },
  { id: 'glasses', label: 'Glasses' },
]
export const SKIN_TONES = [
  { name: 'Pale', color: '#fbe6d6' },
  { name: 'Light', color: '#f5cfa8' },
  { name: 'Tan', color: '#d9a273' },
  { name: 'Brown', color: '#a8693f' },
  { name: 'Dark', color: '#6b4129' },
]
export const HAIR_COLORS = [
  { name: 'Black', color: '#15121a' },
  { name: 'Brown', color: '#5a3a22' },
  { name: 'Blonde', color: '#e6c35c' },
  { name: 'Red', color: '#c0431f' },
  { name: 'Green', color: '#2fbf5a' },
  { name: 'Blue', color: '#2f6df0' },
  { name: 'Pink', color: '#ff6fb5' },
  { name: 'Purple', color: '#9b5de5' },
  { name: 'White', color: '#f4f1ea' },
]
export const FACE_SIZE = 16
const FACE_BYTES = FACE_SIZE * FACE_SIZE * 3
export const NAME_MAX = 12
const HEX = /^#[0-9a-fA-F]{6}$/

export const defaultCustomSpec = (): CustomSpec => ({
  name: 'Me',
  skin: SKIN_TONES[1].color,
  hairStyle: 'short',
  hairColor: HAIR_COLORS[1].color,
  outfit: 'hoodie',
  accessory: 'none',
})

/** A fresh custom character: the colors of the classic palette and a plain face. */
export function defaultCustomLook(): Look {
  const custom = defaultCustomSpec()
  return { character: 'custom', primary: '#2f80ff', secondary: '#1b3b8f', accent: '#ffd23f', skin: custom.skin, custom }
}

/** Cleans anything read from storage or the chain so a bad value can never break drawing. */
export function sanitizeCustom(v: unknown): CustomSpec | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Partial<CustomSpec>
  const name = typeof o.name === 'string' ? o.name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, NAME_MAX) : ''
  const spec = defaultCustomSpec()
  spec.name = name || 'Me'
  if (typeof o.skin === 'string' && HEX.test(o.skin)) spec.skin = o.skin
  if (typeof o.hairColor === 'string' && HEX.test(o.hairColor)) spec.hairColor = o.hairColor
  if (HAIR_STYLES.includes(o.hairStyle as CustomSpec['hairStyle'])) spec.hairStyle = o.hairStyle as CustomSpec['hairStyle']
  if (OUTFITS.some((x) => x.id === o.outfit)) spec.outfit = o.outfit as CustomSpec['outfit']
  if (ACCESSORIES.some((x) => x.id === o.accessory)) spec.accessory = o.accessory as CustomSpec['accessory']
  if (typeof o.face === 'string' && o.face.length > 0) {
    try {
      if (atob(o.face).length === FACE_BYTES) spec.face = o.face
    } catch {
      // not valid base64: ignore the face
    }
  }
  return spec
}

/** Makes a full Look from a custom spec and the three colors. */
export function customLook(spec: CustomSpec, colors: Pick<Look, 'primary' | 'secondary' | 'accent'>): Look {
  return { character: 'custom', primary: colors.primary, secondary: colors.secondary, accent: colors.accent, skin: spec.skin, custom: spec }
}

// ---- onchain byte format (version 1) --------------------------------------------------------------
// [version][hairStyle][outfit][accessory][nameLen][name...][skin rgb][hair rgb][primary rgb][secondary rgb][accent rgb][hasFace][face 768 bytes]

const rgb = (hex: string): number[] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const hex = (r: number, g: number, b: number) => `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`

export function encodeCustom(look: Look): Uint8Array | null {
  const spec = sanitizeCustom(look.custom)
  if (!spec) return null
  const name = new TextEncoder().encode(spec.name).slice(0, 48)
  const out: number[] = [1, HAIR_STYLES.indexOf(spec.hairStyle), OUTFITS.findIndex((o) => o.id === spec.outfit), ACCESSORIES.findIndex((a) => a.id === spec.accessory), name.length, ...name]
  for (const c of [spec.skin, spec.hairColor, look.primary, look.secondary, look.accent]) out.push(...rgb(c))
  if (spec.face) {
    out.push(1)
    const raw = atob(spec.face)
    for (let i = 0; i < raw.length; i++) out.push(raw.charCodeAt(i))
  } else out.push(0)
  return Uint8Array.from(out)
}

export function decodeCustom(bytes: Uint8Array): Look | null {
  try {
    if (bytes.length < 5 || bytes[0] !== 1) return null
    const nameLen = bytes[4]
    let i = 5
    const name = new TextDecoder().decode(bytes.slice(i, i + nameLen))
    i += nameLen
    const col = (): string => {
      const c = hex(bytes[i], bytes[i + 1], bytes[i + 2])
      i += 3
      return c
    }
    const skin = col()
    const hairColor = col()
    const primary = col()
    const secondary = col()
    const accent = col()
    const hasFace = bytes[i++] === 1
    let face: string | undefined
    if (hasFace) {
      let raw = ''
      for (let k = 0; k < FACE_BYTES; k++) raw += String.fromCharCode(bytes[i + k])
      face = btoa(raw)
    }
    const spec = sanitizeCustom({
      name,
      skin,
      hairColor,
      hairStyle: HAIR_STYLES[bytes[1]],
      outfit: OUTFITS[bytes[2]]?.id,
      accessory: ACCESSORIES[bytes[3]]?.id,
      face,
    })
    if (!spec || !HEX.test(primary) || !HEX.test(secondary) || !HEX.test(accent)) return null
    return customLook(spec, { primary, secondary, accent })
  } catch {
    return null
  }
}

// ---- the pixel face -------------------------------------------------------------------------------
const faceCache = new Map<string, HTMLCanvasElement>()

/** A 16x16 canvas for the face, cached so drawing a character every frame stays cheap. */
export function faceCanvas(face: string | undefined): HTMLCanvasElement | null {
  if (!face) return null
  const hit = faceCache.get(face)
  if (hit) return hit
  try {
    const raw = atob(face)
    if (raw.length !== FACE_BYTES) return null
    const c = document.createElement('canvas')
    c.width = FACE_SIZE
    c.height = FACE_SIZE
    const x = c.getContext('2d')
    if (!x) return null
    const img = x.createImageData(FACE_SIZE, FACE_SIZE)
    for (let p = 0; p < FACE_SIZE * FACE_SIZE; p++) {
      img.data[p * 4] = raw.charCodeAt(p * 3)
      img.data[p * 4 + 1] = raw.charCodeAt(p * 3 + 1)
      img.data[p * 4 + 2] = raw.charCodeAt(p * 3 + 2)
      img.data[p * 4 + 3] = 255
    }
    x.putImageData(img, 0, 0)
    if (faceCache.size > 40) faceCache.clear()
    faceCache.set(face, c)
    return c
  } catch {
    return null
  }
}

// ---- drawing --------------------------------------------------------------------------------------

/** Torso, arms, head, hair, face and accessory of a custom character (legs are drawn by drawPlayer). */
export function drawCustomBody(ctx: Ctx, look: Look, flash: boolean) {
  const s = look.custom
  if (!s) return
  const c = (v: string) => (flash ? '#ffffff' : v)
  const skin = c(s.skin)
  const dark = c(shade(s.skin, -0.22))
  const primary = c(look.primary)
  const shirt = c(look.secondary)
  const accent = c(look.accent)

  block(ctx, -11, -30, 22, 19, 5, primary)
  if (s.outfit === 'jacket') {
    ctx.fillStyle = shirt
    ctx.beginPath()
    ctx.moveTo(-5.5, -30)
    ctx.lineTo(5.5, -30)
    ctx.lineTo(0, -15)
    ctx.fill()
    ctx.fillStyle = c(shade(look.primary, 0.25))
    ctx.fillRect(-6.8, -30, 1.6, 10)
    ctx.fillRect(5.2, -30, 1.6, 10)
    ctx.fillStyle = c(shade(look.primary, -0.4))
    ctx.fillRect(-0.5, -16, 1, 5)
  } else if (s.outfit === 'hoodie') {
    block(ctx, -12, -33, 24, 6, 6, c(shade(look.primary, -0.1)))
    ctx.fillStyle = c(shade(look.primary, -0.12))
    ctx.fillRect(-8, -17, 16, 5)
    ctx.fillStyle = accent
    ctx.fillRect(-4.5, -27, 1.8, 9)
    ctx.fillRect(2.7, -27, 1.8, 9)
    ctx.fillRect(-4.8, -19, 2.4, 2)
    ctx.fillRect(2.4, -19, 2.4, 2)
    ctx.fillStyle = shirt
    ctx.fillRect(-11, -12.5, 22, 1.5)
  } else {
    ctx.fillStyle = shirt
    ctx.beginPath()
    ctx.moveTo(-5.5, -30)
    ctx.lineTo(5.5, -30)
    ctx.lineTo(0, -14)
    ctx.fill()
    ctx.fillStyle = c(shade(look.primary, 0.22))
    ctx.beginPath()
    ctx.moveTo(-6.8, -30)
    ctx.lineTo(-5.2, -30)
    ctx.lineTo(-0.6, -17)
    ctx.lineTo(-2.2, -17)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(6.8, -30)
    ctx.lineTo(5.2, -30)
    ctx.lineTo(0.6, -17)
    ctx.lineTo(2.2, -17)
    ctx.fill()
    ctx.fillStyle = accent
    ctx.fillRect(-1.9, -30, 3.8, 3.2)
    ctx.beginPath()
    ctx.moveTo(-1.6, -27)
    ctx.lineTo(1.6, -27)
    ctx.lineTo(2.6, -18)
    ctx.lineTo(0, -14.5)
    ctx.lineTo(-2.6, -18)
    ctx.fill()
  }
  // arms and hands
  block(ctx, -15, -29, 5, 14, 3, primary)
  block(ctx, 10, -29, 5, 14, 3, primary)
  ctx.fillStyle = skin
  ctx.fillRect(-15, -16, 5, 4)
  ctx.fillRect(10, -16, 5, 4)
  // neck and head
  ctx.fillStyle = dark
  ctx.fillRect(-3, -32, 6, 3)
  block(ctx, -10, -50, 20, 19, 5, skin)
  ctx.fillStyle = dark
  ctx.fillRect(-11, -43, 2, 5)
  ctx.fillRect(9, -43, 2, 5)

  // face: the pixelated photo, or a simple friendly face
  const tex = flash ? null : faceCanvas(s.face)
  if (tex) {
    const smooth = ctx.imageSmoothingEnabled
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(tex, -10, -50, 20, 19)
    ctx.imageSmoothingEnabled = smooth
  } else if (!flash) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-7, -43, 5, 4.5)
    ctx.fillRect(2, -43, 5, 4.5)
    ctx.fillStyle = '#1a1214'
    ctx.fillRect(-5.2, -42.4, 2.6, 3.6)
    ctx.fillRect(3.8, -42.4, 2.6, 3.6)
    ctx.fillStyle = dark
    ctx.fillRect(-1, -40, 2, 3)
    ctx.fillStyle = '#d65a6e'
    ctx.fillRect(-3, -35.5, 6, 1.6)
    ctx.fillRect(-4, -36.5, 1.2, 1.2)
    ctx.fillRect(2.8, -36.5, 1.2, 1.2)
  }

  // hair, shared with the townsfolk styles
  const hairLike = { hairStyle: s.hairStyle, hairColor: c(s.hairColor), hatColor: c(s.hairColor), skin: s.skin } as unknown as Citizen
  drawHair(ctx, hairLike)

  if (s.accessory === 'cap') {
    block(ctx, -11.5, -59, 23, 10, 6, accent)
    ctx.fillStyle = c(shade(look.accent, -0.3))
    ctx.fillRect(-12.5, -50.5, 25, 3.2)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(0, -57.5)
    ctx.lineTo(3.4, -51.5)
    ctx.lineTo(1.9, -51.5)
    ctx.lineTo(0, -54.8)
    ctx.lineTo(-1.9, -51.5)
    ctx.lineTo(-3.4, -51.5)
    ctx.fill()
  } else if (s.accessory === 'glasses') {
    ctx.strokeStyle = flash ? '#ffffff' : '#0d0d12'
    ctx.lineWidth = 1.6
    ctx.strokeRect(-9.2, -45.6, 8.2, 6.6)
    ctx.strokeRect(1, -45.6, 8.2, 6.6)
    ctx.fillStyle = flash ? '#ffffff' : '#0d0d12'
    ctx.fillRect(-1, -43.8, 2, 1.5)
    ctx.fillRect(-10.6, -44.4, 1.6, 1.4)
    ctx.fillRect(9, -44.4, 1.6, 1.4)
  }
}
