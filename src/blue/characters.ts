// Team Arc characters: voxel versions of Sam, Bobbilee and Tim, drawn from written descriptions
// (there are no photos in the project). Skin and hair tones live in SKIN and HAIR below, so likeness
// tweaks are one-line edits. The player's three colors dress each character (see `hints`).
import { drawCustomBody } from './customChar'
import { DEFAULT_LOOK, block, drawHero, shade, shadow, type CharacterId, type HatId, type Look, type OutfitId } from './voxel'

type Ctx = CanvasRenderingContext2D

export interface CharacterDef {
  id: CharacterId
  name: string
  tagline: string
  look: Look
  /** What the primary, secondary and accent colors dress on this character. */
  hints: [string, string, string]
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'hero',
    name: 'Blue',
    tagline: 'The original defender',
    look: DEFAULT_LOOK,
    hints: ['Jacket', 'Hair, hat and boots', 'Scarf, blaster and bullets'],
  },
  {
    id: 'sam',
    name: 'Sam',
    tagline: 'Arc cap, short beard, black jacket',
    look: { character: 'sam', primary: '#1d1f27', secondary: '#3b82f6', accent: '#14285a' },
    hints: ['Jacket', 'Shirt', 'Arc cap, blaster and bullets'],
  },
  {
    id: 'bobbilee',
    name: 'Bobbilee',
    tagline: 'Light brown hair tied back, cream hoodie',
    look: { character: 'bobbilee', primary: '#f3ead7', secondary: '#3a3f5c', accent: '#c9a37a' },
    hints: ['Hoodie', 'Leggings and hair tie', 'Drawstrings, blaster and bullets'],
  },
  {
    id: 'silence',
    name: 'Tim',
    tagline: 'Brown hair, black glasses, suit and purple tie',
    look: { character: 'silence', primary: '#23232e', secondary: '#8b5cf6', accent: '#5b21b6' },
    hints: ['Suit jacket and trousers', 'Shirt', 'Tie, blaster and bullets'],
  },
]

export const characterDef = (id: CharacterId | undefined): CharacterDef => CHARACTERS.find((c) => c.id === (id ?? 'hero')) ?? CHARACTERS[0]
export const CHARACTER_IDS: CharacterId[] = [...CHARACTERS.map((c) => c.id), 'custom']

/** The name shown on a name tag: a custom character uses the name its player chose. */
export const lookName = (look: Look): string => (look.character === 'custom' ? look.custom?.name || 'Me' : characterDef(look.character).name)

const SKIN = { sam: '#7b4b32', bobbilee: '#f7d6bd', silence: '#f3cdb0' } as const
const HAIR = { sam: '#17141a', bobbilee: '#b98a5a', silence: '#6b4426' } as const

const INK = '#1a1214'

function legs(ctx: Ctx, swing: number, pants: string, shoes: string) {
  block(ctx, -9, -12 + swing * 0.3, 7, 12, 3, pants)
  block(ctx, 2, -12 - swing * 0.3, 7, 12, 3, pants)
  ctx.fillStyle = shoes
  ctx.fillRect(-9, -3 + swing * 0.3, 8, 3)
  ctx.fillRect(1, -3 - swing * 0.3, 8, 3)
}

function arms(ctx: Ctx, sleeve: string, hand: string) {
  block(ctx, -15, -29, 5, 14, 3, sleeve)
  block(ctx, 10, -29, 5, 14, 3, sleeve)
  ctx.fillStyle = hand
  ctx.fillRect(-15, -16, 5, 4)
  ctx.fillRect(10, -16, 5, 4)
}

function hoodie(ctx: Ctx, body: string, strings: string) {
  block(ctx, -11, -30, 22, 19, 5, body)
  block(ctx, -12, -33, 24, 6, 6, shade(body, -0.1))
  ctx.fillStyle = shade(body, -0.12)
  ctx.fillRect(-8, -17, 16, 5)
  ctx.fillStyle = strings
  ctx.fillRect(-4.5, -27, 1.8, 9)
  ctx.fillRect(2.7, -27, 1.8, 9)
  ctx.fillRect(-4.8, -19, 2.4, 2)
  ctx.fillRect(2.4, -19, 2.4, 2)
}

function eyes(ctx: Ctx, iris: string, y: number, w = 5, h = 3.5) {
  for (const x of [-7.5, 2.5]) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = iris
    ctx.fillRect(x + 1.2, y, 2.6, h)
    ctx.fillStyle = INK
    ctx.fillRect(x + 1.9, y + 0.8, 1.3, h - 1.2)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x + 1.4, y + 0.2, 1, 1)
  }
}

function drawSam(ctx: Ctx, look: Look, flash: boolean) {
  const c = (v: string) => (flash ? '#ffffff' : v)
  const skin = c(SKIN.sam)
  const dark = c(shade(SKIN.sam, -0.28))
  const jacket = c(look.primary)
  const cap = c(look.accent)
  // jacket over a shirt that shows as a V
  block(ctx, -11, -30, 22, 19, 5, jacket)
  ctx.fillStyle = c(look.secondary)
  ctx.beginPath()
  ctx.moveTo(-5.5, -30)
  ctx.lineTo(5.5, -30)
  ctx.lineTo(0, -15)
  ctx.fill()
  ctx.fillStyle = c(shade(look.primary, 0.22))
  ctx.fillRect(-6.5, -30, 1.6, 10)
  ctx.fillRect(4.9, -30, 1.6, 10)
  arms(ctx, jacket, skin)
  ctx.fillStyle = dark
  ctx.fillRect(-3, -32, 6, 3)
  // head and ears
  block(ctx, -10, -50, 20, 19, 5, skin)
  ctx.fillStyle = dark
  ctx.fillRect(-11, -42, 1.6, 5)
  ctx.fillRect(9.4, -42, 1.6, 5)
  // nose
  ctx.fillRect(-1.6, -43, 3.2, 4)
  // short beard along the jaw with a friendly smile cut into it
  ctx.fillStyle = c(HAIR.sam)
  ctx.beginPath()
  ctx.moveTo(-10, -41)
  ctx.lineTo(-7, -41)
  ctx.lineTo(-6, -38.5)
  ctx.lineTo(6, -38.5)
  ctx.lineTo(7, -41)
  ctx.lineTo(10, -41)
  ctx.lineTo(10, -31)
  ctx.lineTo(-10, -31)
  ctx.fill()
  ctx.fillRect(-6.5, -40, 13, 2.6)
  ctx.fillStyle = flash ? '#fff' : '#7a3b3b'
  ctx.fillRect(-3.8, -36.5, 7.6, 2.7)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(-3, -36.2, 6, 1.6)
  // eyes and confident brows
  if (!flash) eyes(ctx, '#3b2418', -45.5)
  ctx.fillStyle = c(HAIR.sam)
  ctx.fillRect(-8.4, -48.2, 6.4, 1.6)
  ctx.fillRect(2, -48.6, 6.4, 1.6)
  // navy cap with the white logo
  block(ctx, -11, -59, 22, 10, 6, cap)
  ctx.fillStyle = c(shade(look.accent, -0.3))
  ctx.fillRect(-12.5, -50, 25, 3)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(0, -57.6)
  ctx.lineTo(3.6, -51.2)
  ctx.lineTo(2, -51.2)
  ctx.lineTo(0, -54.6)
  ctx.lineTo(-2, -51.2)
  ctx.lineTo(-3.6, -51.2)
  ctx.fill()
  ctx.fillRect(-1.3, -52.6, 2.6, 1)
}

function drawBobbilee(ctx: Ctx, look: Look, flash: boolean) {
  const c = (v: string) => (flash ? '#ffffff' : v)
  const skin = c(SKIN.bobbilee)
  const hair = c(HAIR.bobbilee)
  const hairDark = c(shade(HAIR.bobbilee, -0.3))
  const body = c(look.primary)
  hoodie(ctx, body, c(look.accent))
  arms(ctx, body, skin)
  ctx.fillStyle = c(shade(SKIN.bobbilee, -0.1))
  ctx.fillRect(-3, -32, 6, 3)
  block(ctx, -10, -50, 20, 19, 5, skin)
  // hair pulled back with a soft side-swept fringe
  block(ctx, -11, -57, 22, 10, 6, hair)
  ctx.fillStyle = hairDark
  ctx.beginPath()
  ctx.moveTo(-10, -47)
  ctx.lineTo(-1, -47)
  ctx.lineTo(-10, -41.5)
  ctx.fill()
  ctx.fillStyle = c(shade(HAIR.bobbilee, 0.18))
  ctx.fillRect(2, -56, 1.6, 8)
  ctx.fillRect(6, -56, 1.2, 7)
  ctx.fillStyle = hair
  ctx.fillRect(-11, -50, 2, 8)
  ctx.fillRect(9, -50, 2, 8)
  // ponytail tied back at the side of the head, with a hair tie in the secondary color
  block(ctx, 11, -58, 7, 15, 3, hair)
  ctx.fillStyle = c(shade(HAIR.bobbilee, 0.18))
  ctx.fillRect(13.5, -56, 1.2, 10)
  ctx.fillStyle = c(look.secondary)
  ctx.fillRect(10.6, -52, 7.8, 2.4)
  // soft features: lashes, thin brows, small nose, blush, calm smile
  if (!flash) {
    eyes(ctx, '#6b4630', -44.5, 5, 4)
    ctx.fillStyle = '#3a2a22'
    ctx.fillRect(-8, -45.2, 5.8, 1)
    ctx.fillRect(2.2, -45.2, 5.8, 1)
  }
  ctx.fillStyle = hairDark
  ctx.fillRect(-8, -47, 5.5, 1)
  ctx.fillRect(2.5, -47, 5.5, 1)
  ctx.fillStyle = c(shade(SKIN.bobbilee, -0.14))
  ctx.fillRect(-1, -40, 2, 2)
  ctx.fillStyle = flash ? '#fff' : 'rgba(255,120,140,0.3)'
  ctx.beginPath()
  ctx.ellipse(-7, -38.5, 2.6, 1.8, 0, 0, Math.PI * 2)
  ctx.ellipse(7, -38.5, 2.6, 1.8, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = flash ? '#fff' : '#d96b78'
  ctx.fillRect(-2.6, -36, 5.2, 1.5)
  ctx.fillRect(-3.6, -37, 1, 1)
  ctx.fillRect(2.6, -37, 1, 1)
}

function drawSilence(ctx: Ctx, look: Look, flash: boolean) {
  const c = (v: string) => (flash ? '#ffffff' : v)
  const skin = c(SKIN.silence)
  const dark = c(shade(SKIN.silence, -0.14))
  const hair = c(HAIR.silence)
  const suit = c(look.primary)
  const shirt = c(look.secondary)
  const tie = c(look.accent)
  // dark suit jacket over a shirt and tie
  block(ctx, -11, -30, 22, 19, 5, suit)
  ctx.fillStyle = shirt
  ctx.beginPath()
  ctx.moveTo(-5.5, -30)
  ctx.lineTo(5.5, -30)
  ctx.lineTo(0, -14)
  ctx.fill()
  ctx.fillStyle = c(shade(look.primary, 0.24))
  for (const k of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(k * 6.8, -30)
    ctx.lineTo(k * 5.2, -30)
    ctx.lineTo(k * 0.6, -15.5)
    ctx.lineTo(k * 2.2, -15.5)
    ctx.fill()
  }
  ctx.fillStyle = tie
  ctx.fillRect(-1.9, -30, 3.8, 3.2)
  ctx.beginPath()
  ctx.moveTo(-1.6, -27)
  ctx.lineTo(1.6, -27)
  ctx.lineTo(2.6, -18)
  ctx.lineTo(0, -14.5)
  ctx.lineTo(-2.6, -18)
  ctx.fill()
  ctx.fillStyle = c(shade(look.accent, 0.3))
  ctx.fillRect(-0.5, -26, 1, 8)
  arms(ctx, suit, skin)
  ctx.fillStyle = shirt
  ctx.fillRect(-15, -18, 5, 2)
  ctx.fillRect(10, -18, 5, 2)
  // neck with a shirt collar
  ctx.fillStyle = dark
  ctx.fillRect(-3, -32, 6, 3)
  ctx.fillStyle = shirt
  ctx.fillRect(-4.6, -32.4, 3.2, 3.4)
  ctx.fillRect(1.4, -32.4, 3.2, 3.4)
  // head
  block(ctx, -10, -50, 20, 19, 5, skin)
  // short brown hair with a side-swept fringe
  block(ctx, -11, -56, 22, 9, 6, hair)
  ctx.fillStyle = hair
  ctx.beginPath()
  ctx.moveTo(-10, -47)
  ctx.lineTo(10, -47)
  ctx.lineTo(10, -50)
  ctx.lineTo(2, -51.4)
  ctx.lineTo(-10, -49)
  ctx.fill()
  ctx.fillRect(-7, -58.6, 6, 3)
  ctx.fillRect(0, -59.4, 6, 3.8)
  ctx.fillRect(-11, -50, 2, 6)
  ctx.fillRect(9, -50, 2, 6)
  ctx.fillStyle = c(shade(HAIR.silence, 0.22))
  ctx.fillRect(-6, -55, 1.4, 4)
  ctx.fillRect(2, -55.6, 1.4, 4.4)
  // ears and nose
  ctx.fillStyle = dark
  ctx.fillRect(-11, -43, 1.5, 5)
  ctx.fillRect(9.5, -43, 1.5, 5)
  ctx.fillRect(-1, -42, 2, 3.4)
  // eyes behind black rectangular glasses
  if (!flash) eyes(ctx, '#4a3320', -44.6, 5.6, 3.4)
  ctx.fillStyle = hair
  ctx.fillRect(-8.8, -48.4, 7, 1.5)
  ctx.fillRect(1.8, -48.4, 7, 1.5)
  ctx.fillStyle = 'rgba(200,228,255,0.26)'
  ctx.fillRect(-9.4, -46.2, 8.4, 6.2)
  ctx.fillRect(1, -46.2, 8.4, 6.2)
  ctx.strokeStyle = '#0d0d12'
  ctx.lineWidth = 1.6
  ctx.strokeRect(-9.4, -46.2, 8.4, 6.2)
  ctx.strokeRect(1, -46.2, 8.4, 6.2)
  ctx.fillStyle = '#0d0d12'
  ctx.fillRect(-1, -44.4, 2, 1.5)
  ctx.fillRect(-10.8, -44.8, 1.8, 1.4)
  ctx.fillRect(9.4, -44.8, 1.8, 1.4)
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillRect(-8, -45.4, 1.4, 1.4)
  ctx.fillRect(2.4, -45.4, 1.4, 1.4)
  // warm cheeks and a friendly smile
  ctx.fillStyle = 'rgba(255,140,120,0.2)'
  ctx.fillRect(-8.6, -39.4, 3, 2)
  ctx.fillRect(5.6, -39.4, 3, 2)
  ctx.fillStyle = flash ? '#fff' : '#b5615a'
  ctx.fillRect(-4.2, -38, 8.4, 3.2)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(-3.4, -37.5, 6.8, 1.7)
}

/** Skin tone of a character, used for hands in emote poses. */
export const skinOf = (id: CharacterId | undefined): string => (id === 'sam' ? SKIN.sam : id === 'bobbilee' ? SKIN.bobbilee : id === 'silence' ? SKIN.silence : '#ffd7b5')

export type PoseKind = 'wave' | 'cheer' | 'dance' | 'drink'
export interface Pose { kind: PoseKind; t: number; /** Dance move 0-3, so a crowd does not move in lockstep. */ style?: number }

// Where the top of the hair sits for each character, so hats land on the head.
const HEAD_TOP: Record<CharacterId, number> = { hero: -60, sam: -66, bobbilee: -62, silence: -64, custom: -64 }

function arm(ctx: Ctx, sleeve: string, hand: string, side: 1 | -1, angle: number) {
  ctx.save()
  ctx.translate(side * 11, -28)
  ctx.scale(side, 1)
  ctx.rotate(angle)
  block(ctx, 0, -2.6, 13, 5.2, 2, sleeve)
  ctx.fillStyle = hand
  ctx.fillRect(13, -2.8, 5, 5.6)
  ctx.restore()
}

/** Raised arms for emotes. Drawn in the character's local space, over the body. */
function drawPose(ctx: Ctx, look: Look, pose: Pose, flash: boolean) {
  const sleeve = flash ? '#ffffff' : look.primary
  const hand = flash ? '#ffffff' : (look.skin ?? skinOf(look.character))
  const t = pose.t
  if (pose.kind === 'wave') {
    arm(ctx, sleeve, hand, 1, -1.2 + Math.sin(t * 11) * 0.42)
  } else if (pose.kind === 'cheer') {
    const k = Math.sin(t * 13) * 0.14
    arm(ctx, sleeve, hand, 1, -1.38 + k)
    arm(ctx, sleeve, hand, -1, -1.38 - k)
  } else if (pose.kind === 'dance') {
    const style = pose.style ?? 0
    if (style === 1) {
      // both arms pump
      arm(ctx, sleeve, hand, 1, -1.25 + Math.sin(t * 8) * 0.3)
      arm(ctx, sleeve, hand, -1, -1.25 + Math.sin(t * 8) * 0.3)
    } else if (style === 2) {
      // disco point: one arm high, one low
      arm(ctx, sleeve, hand, 1, -1.5 + Math.sin(t * 6) * 0.12)
      arm(ctx, sleeve, hand, -1, 0.35 + Math.sin(t * 8) * 0.2)
    } else if (style === 3) {
      // wide sweeping arms
      arm(ctx, sleeve, hand, 1, -0.5 + Math.sin(t * 5) * 0.95)
      arm(ctx, sleeve, hand, -1, -0.5 - Math.sin(t * 5) * 0.95)
    } else {
      arm(ctx, sleeve, hand, 1, -0.95 + Math.sin(t * 8) * 0.75)
      arm(ctx, sleeve, hand, -1, -0.95 + Math.sin(t * 8 + Math.PI) * 0.75)
    }
  } else {
    // drink: forearm raised to the mouth with a neon cup
    ctx.save()
    ctx.translate(11, -28)
    ctx.rotate(-1.95 + Math.sin(t * 6) * 0.06)
    block(ctx, 0, -2.6, 13, 5.2, 2, sleeve)
    ctx.fillStyle = hand
    ctx.fillRect(13, -2.8, 5, 5.6)
    ctx.restore()
    ctx.fillStyle = '#ff4fd8'
    ctx.fillRect(7.5, -49, 7, 9)
    ctx.fillStyle = '#7ef1ff'
    ctx.fillRect(8.4, -47.4, 5.2, 3)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(10.8, -53, 1.4, 5)
  }
}

/** Hats, drawn on top of the hair. */
function drawHat(ctx: Ctx, look: Look, hat: HatId, flash: boolean) {
  if (hat === 'none') return
  const top = HEAD_TOP[look.character ?? 'hero']
  const col = flash ? '#ffffff' : look.accent
  ctx.save()
  ctx.translate(0, top + 5)
  if (hat === 'beanie') {
    block(ctx, -11.5, -7, 23, 8, 5, col)
    ctx.fillStyle = shade(col, -0.25)
    ctx.fillRect(-11.5, -1, 23, 3)
    block(ctx, -2.5, -12, 5, 5, 2, '#ffffff')
  } else if (hat === 'cap') {
    block(ctx, -10.5, -7, 21, 8, 5, col)
    ctx.fillStyle = shade(col, -0.32)
    ctx.fillRect(-12.5, -0.5, 25, 3)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-2, -5, 4, 3)
  } else if (hat === 'party') {
    ctx.fillStyle = flash ? '#ffffff' : '#ff4fd8'
    ctx.beginPath()
    ctx.moveTo(0, -24)
    ctx.lineTo(-9, 2)
    ctx.lineTo(9, 2)
    ctx.fill()
    ctx.fillStyle = flash ? '#ffffff' : '#ffe27a'
    for (const [x, y] of [[-3, -8], [2, -14], [-1, 0], [4, -4]]) ctx.fillRect(x, y, 2.4, 2.4)
    ctx.fillRect(-1.6, -27, 3.2, 3.2)
  } else if (hat === 'tophat') {
    block(ctx, -13, -1.5, 26, 3.5, 3, flash ? '#ffffff' : '#1c1c24')
    block(ctx, -8.5, -16, 17, 15, 4, flash ? '#ffffff' : '#1c1c24')
    ctx.fillStyle = col
    ctx.fillRect(-8.5, -7, 17, 3.4)
  } else if (hat === 'crown') {
    ctx.fillStyle = flash ? '#ffffff' : '#ffd23f'
    ctx.beginPath()
    ctx.moveTo(-9.5, 1.5)
    ctx.lineTo(-9.5, -9)
    ctx.lineTo(-4.8, -4.5)
    ctx.lineTo(0, -11)
    ctx.lineTo(4.8, -4.5)
    ctx.lineTo(9.5, -9)
    ctx.lineTo(9.5, 1.5)
    ctx.fill()
    ctx.fillStyle = flash ? '#ffffff' : '#ff4f6d'
    ctx.fillRect(-1.2, -3, 2.6, 2.6)
    ctx.fillStyle = flash ? '#ffffff' : '#4fd8ff'
    ctx.fillRect(-7, -1.5, 2, 2)
    ctx.fillRect(5, -1.5, 2, 2)
  } else {
    ctx.strokeStyle = flash ? '#ffffff' : '#7ef1ff'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.ellipse(0, -9, 11, 3.6, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(126,241,255,0.35)'
    ctx.lineWidth = 5.5
    ctx.stroke()
  }
  ctx.restore()
}

/** Outfit layers: a cape sits behind the body, vest and star patterns on the front. */
function drawOutfitBack(ctx: Ctx, look: Look, outfit: OutfitId, flash: boolean) {
  if (outfit !== 'cape') return
  const col = flash ? '#ffffff' : shade(look.accent, -0.1)
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.moveTo(-12, -32)
  ctx.lineTo(12, -32)
  ctx.lineTo(19, -4)
  ctx.lineTo(-19, -4)
  ctx.fill()
  ctx.fillStyle = flash ? '#ffffff' : shade(look.accent, -0.38)
  ctx.beginPath()
  ctx.moveTo(-6, -30)
  ctx.lineTo(6, -30)
  ctx.lineTo(9, -6)
  ctx.lineTo(-9, -6)
  ctx.fill()
}

function drawOutfitFront(ctx: Ctx, outfit: OutfitId, flash: boolean) {
  if (outfit === 'vest') {
    ctx.fillStyle = flash ? '#ffffff' : '#ff4fd8'
    ctx.fillRect(-11, -30, 4.5, 19)
    ctx.fillRect(6.5, -30, 4.5, 19)
    ctx.fillStyle = flash ? '#ffffff' : '#7ef1ff'
    ctx.fillRect(-11, -21, 22, 2.2)
  } else if (outfit === 'stars') {
    ctx.fillStyle = flash ? '#ffffff' : '#ffe27a'
    for (const [x, y] of [[-8, -27], [4, -25], [-3, -18], [7, -14], [-9, -13]]) {
      ctx.fillRect(x, y, 2.4, 2.4)
      ctx.fillRect(x - 1.2, y + 0.8, 4.8, 0.8)
      ctx.fillRect(x + 0.8, y - 1.2, 0.8, 4.8)
    }
  }
}

/**
 * Draws the player's chosen character; the classic hero when none is chosen. Same signature as drawHero,
 * plus `armed` (false in the Hub: no blaster) and an optional emote `pose`. Hats and outfits come from `look`.
 */
export function drawPlayer(ctx: Ctx, x: number, y: number, look: Look, aim = 0, step = 0, scale = 1, flash = false, armed = true, pose?: Pose) {
  const id = look.character
  const bob = Math.sin(step) * 2
  const outfit = look.outfit ?? 'none'
  const hat = look.hat ?? 'none'
  if (!id || id === 'hero') {
    if (outfit === 'cape') {
      ctx.save()
      ctx.translate(x, y + bob * 0.4)
      ctx.scale(scale, scale)
      drawOutfitBack(ctx, look, outfit, flash)
      ctx.restore()
    }
    drawHero(ctx, x, y, look, aim, step, scale, flash, armed)
    if (outfit === 'none' && hat === 'none' && !pose) return
    ctx.save()
    ctx.translate(x, y + bob * 0.4)
    ctx.scale(scale, scale)
    drawOutfitFront(ctx, outfit, flash)
    if (pose) drawPose(ctx, look, pose, flash)
    drawHat(ctx, look, hat, flash)
    ctx.restore()
    return
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  shadow(ctx, 0, 2, 15)
  const swing = Math.sin(step) * 3
  const c = (v: string) => (flash ? '#ffffff' : v)
  if (id === 'sam') legs(ctx, swing, c('#1f2740'), c('#f4f4f6'))
  else if (id === 'bobbilee') legs(ctx, swing, c(look.secondary), c('#7a5a44'))
  else if (id === 'custom') legs(ctx, swing, c(look.custom?.outfit === 'suit' ? look.primary : '#2a3a63'), c('#f4f4f6'))
  else legs(ctx, swing, c(look.primary), c('#14141b'))
  ctx.save()
  ctx.translate(0, bob * 0.4)
  drawOutfitBack(ctx, look, outfit, flash)
  if (id === 'sam') drawSam(ctx, look, flash)
  else if (id === 'bobbilee') drawBobbilee(ctx, look, flash)
  else if (id === 'custom') drawCustomBody(ctx, look, flash)
  else drawSilence(ctx, look, flash)
  drawOutfitFront(ctx, outfit, flash)
  if (pose) drawPose(ctx, look, pose, flash)
  drawHat(ctx, look, hat, flash)
  ctx.restore()
  if (armed) {
    // blaster in the accent color, same as the classic hero
    ctx.save()
    ctx.translate(0, -22 + bob * 0.4)
    ctx.rotate(aim)
    const gun = id === 'sam' ? shade(look.accent, 0.35) : look.accent
    block(ctx, 4, -3, 20, 7, 2, gun)
    block(ctx, 20, -4, 6, 9, 2, shade(gun, -0.35))
    ctx.restore()
  }
  ctx.restore()
}

/** Small name label drawn above a special character in the game world. */
export function drawNameTag(ctx: Ctx, x: number, y: number, name: string) {
  ctx.font = '700 12px "DM Sans", sans-serif'
  const w = ctx.measureText(name).width + 14
  ctx.fillStyle = 'rgba(18,45,69,0.78)'
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - 9, w, 18, 9)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(name, x, y + 0.5)
}

/** Battle Pass effect: sparkles drifting up around the feet. Purely cosmetic. */
export function drawTrail(ctx: Ctx, look: Look, x: number, y: number, t: number) {
  if (look.trail !== 'sparkle') return
  const colors = ['#ffe27a', '#7ef1ff', '#ff9ee6', '#ffffff']
  for (let k = 0; k < 8; k++) {
    const age = (t * 0.9 + k / 8) % 1
    const px = x + Math.sin(k * 5.3 + t) * 16
    const py = y - 2 - age * 34
    ctx.globalAlpha = Math.max(0, 1 - age)
    ctx.fillStyle = colors[k % 4]
    ctx.fillRect(px - 1, py - 3, 2, 6)
    ctx.fillRect(px - 3, py - 1, 6, 2)
  }
  ctx.globalAlpha = 1
}
