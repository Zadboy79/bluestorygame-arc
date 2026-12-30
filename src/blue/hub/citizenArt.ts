// Voxel drawing for the townsfolk of the Blue Night Hub: nine hair styles, shirt patterns, accessories and idle animations.
import { block, shade, shadow } from '../voxel'
import type { Citizen } from './citizen'

type Ctx = CanvasRenderingContext2D

export type CitizenPoseKind = 'wave' | 'cheer' | 'dance' | 'drink' | 'eat' | 'look' | 'walk' | 'idle'
export interface CitizenPose { kind: CitizenPoseKind; t: number; /** Dance move 0-3. Defaults to the person's own move. */ style?: number }

const has = (c: Citizen, a: Citizen['accessories'][number]) => c.accessories.includes(a)

/** An arm hanging from the shoulder at angle PI/2, raised at negative angles. */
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

function drawLegs(ctx: Ctx, c: Citizen, swing: number) {
  const l = swing * 0.3
  const skin = shade(c.skin, -0.04)
  if (c.bottomKind === 'pants') {
    block(ctx, -9, -12 + l, 7, 12, 3, c.bottom)
    block(ctx, 2, -12 - l, 7, 12, 3, c.bottom)
  } else if (c.bottomKind === 'shorts') {
    block(ctx, -9, -6 + l, 7, 6, 2, skin)
    block(ctx, 2, -6 - l, 7, 6, 2, skin)
    block(ctx, -9, -13 + l, 7, 8, 3, c.bottom)
    block(ctx, 2, -13 - l, 7, 8, 3, c.bottom)
  } else {
    block(ctx, -8, -10 + l, 6, 10, 2, skin)
    block(ctx, 2, -10 - l, 6, 10, 2, skin)
  }
  ctx.fillStyle = c.shoes
  ctx.fillRect(-10, -3 + l, 9, 3.4)
  ctx.fillRect(1, -3 - l, 9, 3.4)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(-10, -3 + l, 9, 1)
  ctx.fillRect(1, -3 - l, 9, 1)
}

function drawTorso(ctx: Ctx, c: Citizen) {
  block(ctx, -11, -30, 22, 19, 5, c.shirt)
  if (c.pattern === 'striped') {
    ctx.fillStyle = c.shirt2
    for (let y = -30; y < -11; y += 6.4) ctx.fillRect(-11, y + 3.2, 22, 3.2)
  } else if (c.pattern === 'checkered') {
    ctx.fillStyle = c.shirt2
    for (let iy = 0; iy < 4; iy++) for (let ix = 0; ix < 4; ix++) if ((ix + iy) % 2 === 0) ctx.fillRect(-11 + ix * 5.5, -30 + iy * 4.75, 5.5, 4.75)
  } else if (c.pattern === 'neon') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    for (const x of [-7, -1, 5]) ctx.fillRect(x, -30, 1.8, 19)
    ctx.fillStyle = c.shirt2
    ctx.fillRect(-11, -22, 22, 2.2)
  }
  // a skirt hangs from the waist
  if (c.bottomKind === 'skirt') {
    ctx.fillStyle = c.bottom
    ctx.beginPath()
    ctx.moveTo(-11, -14)
    ctx.lineTo(11, -14)
    ctx.lineTo(14, -5)
    ctx.lineTo(-14, -5)
    ctx.fill()
    ctx.fillStyle = shade(c.bottom, -0.25)
    ctx.fillRect(-14, -6.5, 28, 1.5)
  }
}

export function drawHair(ctx: Ctx, c: Citizen) {
  const col = c.hairColor
  const hat = c.hatColor
  const style = c.hairStyle
  if (style === 'bald') {
    ctx.fillStyle = shade(c.skin, 0.22)
    ctx.fillRect(-6, -51.5, 12, 2)
    return
  }
  if (style === 'curly') {
    block(ctx, -12, -56, 24, 10, 6, col)
    for (const [x, y, w, h] of [[-14, -52, 6, 7], [8, -52, 6, 7], [-9, -61, 7, 6], [-1, -62, 7, 7], [6, -61, 7, 6]]) block(ctx, x, y, w, h, 2, col)
    ctx.fillStyle = shade(col, 0.3)
    ctx.fillRect(-7, -58, 3, 2)
    ctx.fillRect(2, -59, 3, 2)
    return
  }
  block(ctx, -11, -54, 22, 8, 6, col)
  if (style === 'spiky') {
    for (const [sx, sw, sh] of [[-9, 5, 7], [-2, 5, 10], [5, 5, 7]]) block(ctx, sx, -54 - sh, sw, sh, 2, col)
  } else if (style === 'long') {
    block(ctx, -13, -50, 4, 24, 3, col)
    block(ctx, 9, -50, 4, 24, 3, col)
  } else if (style === 'ponytail') {
    block(ctx, 10, -53, 6, 17, 3, col)
    ctx.fillStyle = shade(col, -0.4)
    ctx.fillRect(10, -50, 6, 2.4)
  } else if (style === 'cap') {
    block(ctx, -11.5, -58, 23, 9, 6, hat)
    ctx.fillStyle = shade(hat, -0.32)
    ctx.fillRect(-12.5, -50.5, 25, 3.2)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-2, -55, 4, 3)
  } else if (style === 'hat') {
    ctx.fillStyle = shade(hat, -0.25)
    ctx.fillRect(-17, -53, 34, 4)
    block(ctx, -9, -66, 18, 14, 4, hat)
    ctx.fillStyle = shade(hat, -0.45)
    ctx.fillRect(-9, -57, 18, 3)
  } else if (style === 'beanie') {
    block(ctx, -11.5, -59, 23, 12, 6, hat)
    ctx.fillStyle = shade(hat, -0.22)
    ctx.fillRect(-11.5, -51, 23, 4)
    block(ctx, -3.5, -66, 7, 7, 3, shade(hat, 0.45))
  }
}

function drawFace(ctx: Ctx, c: Citizen, look: number) {
  const dark = shade(c.skin, -0.2)
  ctx.fillStyle = dark
  ctx.fillRect(-11, -43, 2, 5)
  ctx.fillRect(9, -43, 2, 5)
  const sun = has(c, 'sunglasses')
  if (!sun) {
    // eyes, with the pupils sliding when the person looks around
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-7, -43, 5, 4.5)
    ctx.fillRect(2, -43, 5, 4.5)
    ctx.fillStyle = '#122d45'
    ctx.fillRect(-5.6 + look, -42.4, 2.6, 3.6)
    ctx.fillRect(3.4 + look, -42.4, 2.6, 3.6)
  }
  ctx.fillStyle = dark
  ctx.fillRect(-1, -40, 2, 3)
  ctx.fillStyle = '#d65a6e'
  ctx.fillRect(-3, -35.5, 6, 1.6)
  ctx.fillRect(-4, -36.5, 1.2, 1.2)
  ctx.fillRect(2.8, -36.5, 1.2, 1.2)
}

function drawAccessories(ctx: Ctx, c: Citizen) {
  if (has(c, 'sunglasses')) {
    ctx.fillStyle = '#0d0d12'
    ctx.fillRect(-9, -44, 8, 5)
    ctx.fillRect(1, -44, 8, 5)
    ctx.fillRect(-1, -43, 2, 1.6)
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.fillRect(-8, -43.4, 2.4, 1)
    ctx.fillRect(2, -43.4, 2.4, 1)
  }
  if (has(c, 'glasses')) {
    ctx.strokeStyle = '#1a1a24'
    ctx.lineWidth = 1.5
    ctx.strokeRect(-8.5, -44.5, 7.5, 6)
    ctx.strokeRect(1, -44.5, 7.5, 6)
    ctx.fillStyle = '#1a1a24'
    ctx.fillRect(-1, -42.5, 2, 1.4)
  }
  if (has(c, 'headphones')) {
    const col = shade(c.shirt2 === c.shirt ? c.prop : c.shirt2, -0.1)
    ctx.strokeStyle = col
    ctx.lineWidth = 2.8
    ctx.beginPath()
    ctx.arc(0, -50, 11.5, Math.PI, Math.PI * 2)
    ctx.stroke()
    block(ctx, -13.5, -47, 4.5, 9, 2, col)
    block(ctx, 9, -47, 4.5, 9, 2, col)
  }
  if (has(c, 'earrings')) {
    ctx.fillStyle = '#ffd23f'
    ctx.fillRect(-11.5, -39, 2.4, 2.4)
    ctx.fillRect(9.1, -39, 2.4, 2.4)
    ctx.fillRect(-11, -36.6, 1.4, 2.4)
    ctx.fillRect(9.6, -36.6, 1.4, 2.4)
  }
}

/** Body pose: which arm angles to use. An angle of PI/2 hangs down. */
function armAngles(pose: CitizenPose | undefined, step: number): [number, number] {
  const hang = Math.PI / 2
  const t = pose?.t ?? 0
  switch (pose?.kind) {
    case 'wave': return [hang + 0.08, -1.2 + Math.sin(t * 11) * 0.42]
    case 'cheer': return [-1.38 - Math.sin(t * 13) * 0.14, -1.38 + Math.sin(t * 13) * 0.14]
    case 'drink': return [hang + 0.05, -1.95 + Math.sin(t * 6) * 0.06]
    case 'eat': return [hang + 0.05, -1.9 + Math.sin(t * 9) * 0.12]
    case 'walk': return [hang + Math.sin(step) * 0.55, hang - Math.sin(step) * 0.55]
    default: return [hang, hang]
  }
}

function danceAngles(style: number, t: number): [number, number] {
  if (style === 1) return [-1.25 + Math.sin(t * 8) * 0.3, -1.25 + Math.sin(t * 8) * 0.3]
  if (style === 2) return [0.35 + Math.sin(t * 8) * 0.2, -1.5 + Math.sin(t * 6) * 0.12]
  if (style === 3) return [-0.5 - Math.sin(t * 5) * 0.95, -0.5 + Math.sin(t * 5) * 0.95]
  return [-0.95 + Math.sin(t * 8 + Math.PI) * 0.75, -0.95 + Math.sin(t * 8) * 0.75]
}

/**
 * Draws a citizen standing at (x, y), feet position. `scale` is the base size, scaled again by the citizen's height.
 * `step` animates legs and bobbing; `pose` adds the idle animation or a reaction to the player.
 */
export function drawCitizen(ctx: Ctx, x: number, y: number, c: Citizen, step: number, scale: number, pose?: CitizenPose) {
  const s = scale * c.height
  const bob = Math.sin(step) * 2
  const hb = bob * 0.4
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  shadow(ctx, 0, 2, 15)
  drawLegs(ctx, c, Math.sin(step) * 3)
  if (has(c, 'backpack')) {
    const bag = shade(c.shirt2 === c.shirt ? c.prop : c.shirt2, -0.15)
    block(ctx, -13, -28 + hb, 26, 16, 4, bag)
  }
  ctx.save()
  ctx.translate(0, hb)
  drawTorso(ctx, c)
  if (has(c, 'backpack')) {
    const strap = shade(c.shirt2 === c.shirt ? c.prop : c.shirt2, -0.45)
    ctx.fillStyle = strap
    ctx.fillRect(-8.5, -30, 3, 17)
    ctx.fillRect(5.5, -30, 3, 17)
  }
  if (has(c, 'scarf')) {
    const sc = c.shirt2 === c.shirt ? c.prop : c.shirt2
    block(ctx, -12, -33, 24, 6, 4, sc)
    block(ctx, 4, -28, 6, 13, 2, shade(sc, -0.12))
  }
  // arms: dancers pick their move, everyone else uses the idle pose
  const [la, ra] = pose?.kind === 'dance' ? danceAngles(pose.style ?? c.danceStyle, pose.t) : armAngles(pose, step)
  const sleeve = shade(c.shirt, -0.08)
  arm(ctx, sleeve, c.skin, -1, la)
  arm(ctx, sleeve, c.skin, 1, ra)
  // head, turning a little when looking around
  const look = pose?.kind === 'look' ? Math.sin(pose.t * 1.6) * 1.8 : 0
  ctx.save()
  if (pose?.kind === 'look') {
    ctx.translate(0, -31)
    ctx.rotate(Math.sin(pose.t * 1.6) * 0.08)
    ctx.translate(0, 31)
  }
  block(ctx, -10, -50, 20, 19, 5, c.skin)
  drawFace(ctx, c, look)
  drawHair(ctx, c)
  drawAccessories(ctx, c)
  ctx.restore()
  // the cup or food at the mouth
  if (pose?.kind === 'drink') {
    ctx.fillStyle = c.prop
    ctx.fillRect(7.5, -49, 7, 9)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(8.4, -47.4, 5.2, 2.6)
    ctx.fillRect(10.8, -53, 1.4, 5)
  } else if (pose?.kind === 'eat') {
    ctx.fillStyle = '#e9b44c'
    ctx.beginPath()
    ctx.moveTo(6.5, -40)
    ctx.lineTo(16, -40)
    ctx.lineTo(11.2, -49)
    ctx.fill()
    ctx.fillStyle = c.prop
    ctx.fillRect(8, -46, 6.4, 2)
  }
  ctx.restore()
  ctx.restore()
}

/** Small name tag over a citizen's head. */
export function drawCitizenTag(ctx: Ctx, x: number, y: number, name: string, scale = 1) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.font = '700 10px "DM Sans", sans-serif'
  const w = ctx.measureText(name).width + 10
  ctx.fillStyle = 'rgba(23,18,53,0.78)'
  ctx.beginPath()
  ctx.roundRect(-w / 2, -7, w, 14, 7)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(name, 0, 0.5)
  ctx.restore()
}

/** What a citizen is doing right now: answering the player, or their own idle animation. */
export function citizenPose(n: { c: Citizen; phase: number; react: number; reactKind: 'hi' | 'wave' | 'cheer' | null; moving: boolean }, t: number): CitizenPose {
  if (n.react > 0 && n.reactKind) return { kind: n.reactKind === 'cheer' ? 'cheer' : 'wave', t }
  const tt = t + n.phase
  switch (n.c.idle) {
    case 'dance': return { kind: 'dance', t: tt }
    case 'wave': return { kind: tt % 6 < 3 ? 'wave' : 'idle', t: tt }
    case 'drink': return { kind: tt % 7 < 3.5 ? 'drink' : 'idle', t: tt }
    case 'eat': return { kind: tt % 7 < 3.5 ? 'eat' : 'idle', t: tt }
    case 'look': return { kind: 'look', t: tt }
    default: return { kind: n.moving ? 'walk' : 'idle', t: tt }
  }
}
