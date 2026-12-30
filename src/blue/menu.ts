// Food stalls of the Blue Night Hub. Everything is paid for with Score earned in Blue Street, never with money or tokens.

export type BuffKind = 'damage' | 'speed' | 'rapid' | 'score' | 'bonus' | 'ammo' | 'safety' | 'life'

export interface MenuItem {
  id: string
  name: string
  price: number
  buff: BuffKind
  desc: string
}

export interface StallMenu {
  id: string
  name: string
  items: MenuItem[]
}

/** Buffs that last for exactly one wave, starting with the next wave that begins. */
export const WAVE_BUFFS: BuffKind[] = ['damage', 'speed', 'rapid', 'score', 'bonus']

export const BUFF_VALUES = {
  /** Chance that a shot hits twice, which averages +20% damage. */
  critChance: 0.2,
  speed: 1.15,
  /** Fire delay multiplier. */
  rapidDelay: 0.7,
  score: 1.3,
  bonus: 50,
  ammo: 10,
  maxLives: 3,
} as const

export const BUFF_ICON: Record<BuffKind, string> = {
  damage: 'noodles', speed: 'tacos', rapid: 'juice', score: 'dumplings', bonus: 'desserts', ammo: 'pops', safety: 'boba', life: 'waffles',
}
export const BUFF_LABEL: Record<BuffKind, string> = {
  damage: '+20% damage', speed: '+15% speed', rapid: 'Fast fire', score: '+30% Score', bonus: '+50 bonus', ammo: 'Ammo', safety: 'Safety', life: 'Extra life',
}

const item = (id: string, name: string, price: number, buff: BuffKind, desc: string): MenuItem => ({ id, name, price, buff, desc })

export const STALLS: StallMenu[] = [
  { id: 'noodles', name: 'NOODLES', items: [item('noodles', 'Noodle Bowl', 50, 'damage', '+20% damage for 1 Wave')] },
  { id: 'tacos', name: 'TACOS', items: [item('tacos', 'Street Taco', 40, 'speed', '+15% move speed for 1 Wave')] },
  { id: 'boba', name: 'BOBA', items: [item('boba', 'Boba Tea', 30, 'safety', 'Restore +1 Street safety (max 16/16)')] },
  { id: 'desserts', name: 'DESSERTS', items: [item('desserts', 'Dessert Cup', 60, 'bonus', '+50 Score after the next Wave is cleared')] },
  { id: 'pops', name: 'POPS', items: [item('pops', 'Ice Pop', 20, 'ammo', '+10 ammo for power shots')] },
  { id: 'waffles', name: 'WAFFLES', items: [item('waffles', 'Waffle', 40, 'life', '+1 extra life')] },
  { id: 'juice', name: 'JUICE', items: [item('juice', 'Fresh Juice', 30, 'rapid', 'Faster shooting for 1 Wave')] },
  { id: 'dumplings', name: 'DUMPLINGS', items: [item('dumplings', 'Dumplings', 50, 'score', '+30% Score earned for 1 Wave')] },
  {
    id: 'arcade', name: 'ARCADE', items: [
      item('arcade-game', 'Shooter Game', 40, 'rapid', 'Faster shooting for 1 Wave'),
      item('claw', 'Claw Prize', 25, 'ammo', '+10 ammo for power shots'),
    ],
  },
  {
    id: 'cafe', name: 'CAFE', items: [
      item('espresso', 'Espresso', 35, 'speed', '+15% move speed for 1 Wave'),
      item('cheesecake', 'Cheesecake', 45, 'bonus', '+50 Score after the next Wave is cleared'),
    ],
  },
]

export const STALL_BY_ID: Record<string, StallMenu> = Object.fromEntries(STALLS.map((s) => [s.id, s]))
export const ITEM_BY_ID: Record<string, MenuItem> = Object.fromEntries(STALLS.flatMap((s) => s.items.map((i) => [i.id, i])))

export interface BuyResult { ok: boolean; msg: string }
