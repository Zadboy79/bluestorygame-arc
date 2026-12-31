// Voxel-style canvas drawing helpers: chunky blocks with a lit top face and a shaded side.

export type CharacterId = 'hero' | 'sam' | 'bobbilee' | 'silence' | 'custom'
export type HatId = 'none' | 'beanie' | 'cap' | 'party' | 'tophat' | 'crown' | 'halo'
export type OutfitId = 'none' | 'vest' | 'cape' | 'stars'

/** A player-made character: hair, outfit, accessory, name and an optional 16x16 pixel face (base64 of 768 RGB bytes). */
export interface CustomSpec {
  name: string
  skin: string
  hairStyle: 'short' | 'long' | 'curly' | 'spiky' | 'bald' | 'ponytail'
  hairColor: string
  outfit: 'jacket' | 'hoodie' | 'suit'
  accessory: 'none' | 'cap' | 'glasses'
  face?: string
}

export interface Look {
  primary: string
  secondary: string
  accent: string
  /** Which character wears these colors. Missing means the classic blue hero. */
  character?: CharacterId
  /** Cosmetics unlocked with score in the Hub. */
  hat?: HatId
  outfit?: OutfitId
  /** Battle Pass skins: glowing rainbow bullets, and a sparkle trail around the feet. */
  bullets?: 'neon'
  trail?: 'sparkle'
  /** Optional overrides used by the crowd in the Hub so every townsperson is different. */
  skin?: string
  hair?: string
  pants?: string
  hairStyle?: 0 | 1 | 2 | 3
  /** Present when character is 'custom'. */
  custom?: CustomSpec
}

export const DEFAULT_LOOK: Look = { primary: '#2f80ff', secondary: '#1b3b8f', accent: '#ffd23f' }

export const SKIN = '#ffd7b5'

/** Bullets and muzzle sparks use the accent color, lightened when it is too dark to see on the street. */
export function bulletColor(look: Look): string {
  const n = parseInt(look.accent.slice(1), 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum < 0.3 ? shade(look.accent, 0.55) : look.accent
}

export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v + (amount > 0 ? (255 - v) * amount : v * amount))))
  const r = ch((n >> 16) & 255)
  const g = ch((n >> 8) & 255)
  const b = ch(n & 255)
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`
}

/** A block whose front face is w x h at (x, y); depth d adds a lit top and a darker right side. */
export function block(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, d: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = shade(color, 0.32)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + d, y - d)
  ctx.lineTo(x + w + d, y - d)
  ctx.lineTo(x + w, y)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = shade(color, -0.25)
  ctx.beginPath()
  ctx.moveTo(x + w, y)
  ctx.lineTo(x + w + d, y - d)
  ctx.lineTo(x + w + d, y + h - d)
  ctx.lineTo(x + w, y + h)
  ctx.closePath()
  ctx.fill()
}

export function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number) {
  ctx.fillStyle = 'rgba(18,45,69,0.22)'
  ctx.beginPath()
  ctx.ellipse(x, y, rx, rx * 0.38, 0, 0, Math.PI * 2)
  ctx.fill()
}

/**
 * Draws the hero standing at (x, y) (feet position). `scale` 1 is in-game size.
 * `aim` rotates the held blaster; `step` animates the legs; `flash` tints on damage.
 */
export function drawHero(ctx: CanvasRenderingContext2D, x: number, y: number, look: Look, aim = 0, step = 0, scale = 1, flash = false, armed = true) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  shadow(ctx, 0, 2, 15)
  const bob = Math.sin(step) * 2
  const legSwing = Math.sin(step) * 3
  const body = flash ? '#ffffff' : look.primary
  const hair = flash ? '#ffffff' : (look.hair ?? look.secondary)
  const pants = flash ? '#ffffff' : (look.pants ?? look.secondary)
  const skin = flash ? '#ffffff' : (look.skin ?? SKIN)
  block(ctx, -9, -12 + legSwing * 0.3, 7, 12, 3, pants)
  block(ctx, 2, -12 - legSwing * 0.3, 7, 12, 3, pants)
  block(ctx, -11, -30 + bob * 0.4, 22, 19, 5, body)
  // scarf in the accent color
  block(ctx, -11, -31 + bob * 0.4, 22, 5, 5, look.accent)
  block(ctx, -10, -50 + bob * 0.4, 20, 19, 5, skin)
  block(ctx, -11, -54 + bob * 0.4, 22, 8, 6, hair)
  const hb = bob * 0.4
  if (look.hairStyle === 1) {
    // spiky tuft
    for (const [sx, sw, sh] of [[-9, 5, 6], [-2, 5, 9], [5, 5, 6]]) block(ctx, sx, -54 + hb - sh, sw, sh, 2, hair)
  } else if (look.hairStyle === 2) {
    // long hair down both sides
    block(ctx, -13, -50 + hb, 4, 22, 3, hair)
    block(ctx, 9, -50 + hb, 4, 22, 3, hair)
  } else if (look.hairStyle === 3) {
    // bun on top
    block(ctx, -5, -63 + hb, 10, 9, 4, hair)
  }
  ctx.fillStyle = '#122d45'
  ctx.fillRect(-6, -42 + bob * 0.4, 3, 4)
  ctx.fillRect(3, -42 + bob * 0.4, 3, 4)
  ctx.fillStyle = '#ff8fa3'
  ctx.fillRect(-1, -36 + bob * 0.4, 3, 2)
  // blaster
  if (armed) {
    ctx.save()
    ctx.translate(0, -22 + bob * 0.4)
    ctx.rotate(aim)
    block(ctx, 4, -3, 20, 7, 2, look.accent)
    block(ctx, 20, -4, 6, 9, 2, shade(look.accent, -0.35))
    ctx.restore()
  }
  ctx.restore()
}

export type ZombieKind = 'walker' | 'runner' | 'brute' | 'boss' | 'shooter'

export function drawZombie(ctx: CanvasRenderingContext2D, x: number, y: number, step: number, kind: ZombieKind, hurt: boolean, hue: number) {
  const s = kind === 'boss' ? 2.3 : kind === 'brute' ? 1.45 : kind === 'runner' ? 0.9 : 1
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  shadow(ctx, 0, 2, 14)
  const skin = hurt ? '#ffffff' : kind === 'shooter' ? `hsl(${120 + (hue % 24)} 52% 27%)` : `hsl(${hue} 55% 55%)`
  const cloth = hurt ? '#ffffff' : kind === 'shooter' ? '#1c2a22' : kind === 'boss' ? '#b5123a' : kind === 'brute' ? '#8b3fd9' : kind === 'runner' ? '#ff4d8d' : '#ff9a3c'
  const bob = Math.sin(step) * 2
  const sw = Math.sin(step) * 3
  block(ctx, -9, -11 + sw * 0.3, 7, 11, 3, '#3d4a73')
  block(ctx, 2, -11 - sw * 0.3, 7, 11, 3, '#3d4a73')
  block(ctx, -11, -28 + bob * 0.4, 22, 18, 5, cloth)
  block(ctx, -10, -47 + bob * 0.4, 20, 19, 5, skin)
  // arms reaching forward
  block(ctx, -15, -27 + bob, 5, 14, 3, skin)
  block(ctx, 10, -27 - bob, 5, 14, 3, skin)
  ctx.fillStyle = '#ff2d55'
  ctx.fillRect(-6, -39 + bob * 0.4, 4, 4)
  ctx.fillRect(2, -39 + bob * 0.4, 4, 4)
  ctx.fillStyle = '#122d45'
  ctx.fillRect(-4, -31 + bob * 0.4, 8, 2)
  if (kind === 'shooter') {
    // glowing red eyes and a small spiky ball of goo held out in front
    ctx.fillStyle = hurt ? '#ffffff' : '#ff0a2a'
    ctx.fillRect(-7, -40 + bob * 0.4, 6, 5)
    ctx.fillRect(1, -40 + bob * 0.4, 6, 5)
    const gx = 18
    const gy = -22 + bob
    ctx.fillStyle = hurt ? '#ffffff' : '#8cff4a'
    for (let i = 0; i < 8; i++) {
      ctx.save()
      ctx.translate(gx, gy)
      ctx.rotate((i * Math.PI) / 4)
      ctx.fillRect(4, -1.5, 5, 3)
      ctx.restore()
    }
    ctx.beginPath()
    ctx.arc(gx, gy, 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = hurt ? '#ffffff' : '#d6ffa8'
    ctx.fillRect(gx - 3, gy - 3, 3, 3)
  }
  if (kind === 'boss') {
    // spiked crown and shoulder studs so the boss reads from far away
    const gold = hurt ? '#ffffff' : '#ffd23f'
    block(ctx, -10, -52 + bob * 0.4, 20, 5, 3, gold)
    for (const x of [-9, -3, 3, 8]) block(ctx, x, -58 + bob * 0.4, 3, 6, 1, gold)
    block(ctx, -14, -32 + bob * 0.4, 6, 6, 2, '#5b0a22')
    block(ctx, 8, -32 + bob * 0.4, 6, 6, 2, '#5b0a22')
  }
  ctx.restore()
}
