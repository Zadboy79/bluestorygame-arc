// Townsfolk of the Blue Night Hub: every citizen is generated from a seed, and no two share the same look or name.

export type HairStyle = 'short' | 'long' | 'curly' | 'spiky' | 'bald' | 'ponytail' | 'cap' | 'hat' | 'beanie'
export type Pattern = 'plain' | 'striped' | 'checkered' | 'neon'
export type BottomKind = 'pants' | 'skirt' | 'shorts'
export type Accessory = 'sunglasses' | 'glasses' | 'backpack' | 'scarf' | 'headphones' | 'earrings'
export type Idle = 'wave' | 'dance' | 'look' | 'walk' | 'eat' | 'drink'

export interface Citizen {
  name: string
  skin: string
  hairStyle: HairStyle
  /** 'none' for bald. */
  hairColor: string
  /** Cap, hat and beanie color, 'none' otherwise. */
  hatColor: string
  shirt: string
  shirt2: string
  pattern: Pattern
  bottom: string
  bottomKind: BottomKind
  shoes: string
  accessories: Accessory[]
  /** Scale multiplier: slightly short, normal or slightly tall. */
  height: number
  idle: Idle
  /** Dance move 0-3 for dancers. */
  danceStyle: number
  /** Color of the cup or food this citizen holds when drinking or eating. */
  prop: string
}

export const SKINS = ['#fbe6d6', '#f5cfa8', '#d9a273', '#a8693f', '#6b4129'] // pale, light, tan, brown, dark
export const HAIR_STYLES: HairStyle[] = ['short', 'long', 'curly', 'spiky', 'bald', 'ponytail', 'cap', 'hat', 'beanie']
// black, brown, blonde, red, green, blue, pink, purple, white
export const HAIR_COLORS = ['#15121a', '#5a3a22', '#e6c35c', '#c0431f', '#2fbf5a', '#2f6df0', '#ff6fb5', '#9b5de5', '#f4f1ea']
const HAT_COLORS = ['#e63946', '#2f6df0', '#2fbf5a', '#ffb703', '#9b5de5', '#ff6fb5', '#14b8a6', '#f97316', '#1f2a44']
const SHIRTS = ['#e63946', '#2f6df0', '#2fbf5a', '#ffb703', '#9b5de5', '#ff6fb5', '#14b8a6', '#f97316', '#7ec8ff', '#a3e635', '#ef476f', '#118ab2', '#8338ec', '#fb5607', '#06d6a0', '#ffd166']
const NEONS = ['#ff4fd8', '#7ef1ff', '#b6ff3c', '#ffe27a', '#a855f7', '#38bdf8']
const BOTTOMS = ['#1d3557', '#2b2d42', '#3a1c71', '#0f4c5c', '#6b2d2d', '#33415c', '#14532d', '#4a2c82', '#7a4a2b', '#0b6e99', '#8d99ae', '#5f0f40']
const SHOES = ['#f4f4f6', '#14141b', '#e63946', '#2f6df0', '#ffb703', '#2fbf5a', '#ff6fb5', '#7a5a44']
const PROPS = ['#ff4fd8', '#7ef1ff', '#ffe27a', '#b6ff3c', '#ff9f1c', '#c9a37a']
const ACCESSORIES: Accessory[] = ['sunglasses', 'glasses', 'backpack', 'scarf', 'headphones', 'earrings']

// Never used: the player's own characters (Bobbilee, Sam, Tim) keep their names to themselves.
const NAMES = [
  'Mia', 'Leo', 'Ana', 'Max', 'Zoe', 'Kai', 'Lily', 'Ruby', 'Noah', 'Eva', 'Finn', 'Nora', 'Jade', 'Owen', 'Ivy', 'Luca', 'Cleo', 'Ben', 'Maya', 'Theo',
  'Nina', 'Omar', 'Sofia', 'Hugo', 'Lola', 'Eli', 'Rosa', 'Jonas', 'Aria', 'Dante', 'Pia', 'Nico', 'Tara', 'Remy', 'Iris', 'Axel', 'Lena', 'Milo', 'Sana', 'Felix',
  'Gia', 'Rio', 'Vera', 'Joel', 'Dina', 'Otto', 'Esme', 'Kian', 'Bea', 'Zane', 'Yuki', 'Rafa', 'Anya', 'Cole', 'Ines', 'Drew', 'Lucy', 'Ravi', 'Alma', 'Tomas',
  'Hana', 'Bruno', 'Cora', 'Jin', 'Elsa', 'Paulo', 'Lia', 'Arlo', 'Mina', 'Kofi', 'Sara', 'Dax', 'Una', 'Ezra', 'Wren', 'Ola', 'Beni', 'Cass', 'Dov', 'Faye',
  'Gus', 'Hope', 'Ike', 'Jo', 'Kara', 'Lou', 'Moe', 'Nell', 'Opal', 'Pax', 'Quin', 'Rex', 'Sky', 'Tess', 'Uri', 'Val', 'Wes', 'Xena', 'Yara', 'Zed',
]

/** The things a person can differ in. Two citizens must differ in at least MIN_DIFF of these. */
export function citizenTraits(c: Citizen): string[] {
  return [c.skin, c.hairStyle, c.hairColor, c.hatColor, c.shirt, c.pattern, c.bottom, c.bottomKind, c.shoes, [...c.accessories].sort().join('+') || 'none', String(c.height)]
}
export const MIN_DIFF = 5

export function citizenDiff(a: Citizen, b: Citizen): number {
  const ta = citizenTraits(a)
  const tb = citizenTraits(b)
  let n = 0
  for (let i = 0; i < ta.length; i++) if (ta[i] !== tb[i]) n++
  return n
}

/** A pale or light skinned person with light brown or blonde hair tied back would read as Bobbilee. */
function resemblesBobbilee(c: Citizen) {
  return c.hairStyle === 'ponytail' && (c.hairColor === HAIR_COLORS[1] || c.hairColor === HAIR_COLORS[2]) && (c.skin === SKINS[0] || c.skin === SKINS[1])
}

export interface CitizenSpec {
  idle: Idle
  danceStyle?: number
}

export function generateCitizens(specs: CitizenSpec[], r: () => number): Citizen[] {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(r() * arr.length)]
  const names = [...NAMES]
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[names[i], names[j]] = [names[j], names[i]]
  }
  const out: Citizen[] = []
  specs.forEach((spec, index) => {
    for (let attempt = 0; attempt < 400; attempt++) {
      const hairStyle = pick(HAIR_STYLES)
      const hasHat = hairStyle === 'cap' || hairStyle === 'hat' || hairStyle === 'beanie'
      const pattern = pick<Pattern>(['plain', 'striped', 'checkered', 'neon', 'plain', 'striped'])
      const shirt = pattern === 'neon' ? pick(NEONS) : pick(SHIRTS)
      const shirt2 = pattern === 'plain' ? shirt : pick(SHIRTS.filter((s) => s !== shirt))
      const roll = r()
      const bottomKind: BottomKind = roll < 0.5 ? 'pants' : roll < 0.75 ? 'shorts' : 'skirt'
      const bottom = pick(BOTTOMS.filter((b) => b !== shirt && b !== shirt2))
      const accessories: Accessory[] = []
      const accRoll = r()
      const count = accRoll < 0.36 ? 0 : accRoll < 0.8 ? 1 : 2
      while (accessories.length < count) {
        const a = pick(ACCESSORIES)
        const clash = (a === 'headphones' && hasHat) || (a === 'sunglasses' && accessories.includes('glasses')) || (a === 'glasses' && accessories.includes('sunglasses'))
        if (!accessories.includes(a) && !clash) accessories.push(a)
      }
      const c: Citizen = {
        name: names[index % names.length],
        skin: pick(SKINS),
        hairStyle,
        hairColor: hairStyle === 'bald' ? 'none' : pick(HAIR_COLORS),
        hatColor: hasHat ? pick(HAT_COLORS) : 'none',
        shirt,
        shirt2,
        pattern,
        bottom,
        bottomKind,
        shoes: pick(SHOES),
        accessories,
        height: pick([0.89, 0.96, 1.04]),
        idle: spec.idle,
        danceStyle: spec.danceStyle ?? Math.floor(r() * 4),
        prop: pick(PROPS),
      }
      if (resemblesBobbilee(c)) continue
      if (out.some((o) => citizenDiff(o, c) < MIN_DIFF)) continue
      out.push(c)
      return
    }
    throw new Error('Could not generate a unique citizen')
  })
  return out
}
