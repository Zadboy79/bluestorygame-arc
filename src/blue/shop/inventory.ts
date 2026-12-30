// What the player owns right now. Kept free of wallet code so the game engine can use it on its own.

/** Purchases saved onchain, minus what this browser has already used. */
export interface Inventory {
  health: number
  ammo: number
  bigammo: number
  shield: number
  damage: number
  speed: number
  doubleshot: boolean
  fastgun: boolean
}

export const EMPTY_INVENTORY: Inventory = { health: 0, ammo: 0, bigammo: 0, shield: 0, damage: 0, speed: 0, doubleshot: false, fastgun: false }
