// Drawing the other real players in the shared Hub and the cinema.
import { drawNameTag, drawPlayer, lookName, type Pose } from '../characters'
import type { Remote } from './multiplayer'

type Ctx = CanvasRenderingContext2D

const EMOTE_POSE: Record<string, Pose['kind']> = { hi: 'wave', wave: 'wave', dance: 'dance', cheer: 'cheer', drink: 'drink' }

/** The name other players see: the custom name, the character, or the start of the wallet address. */
export const remoteName = (r: Remote) => (r.look.character && r.look.character !== 'hero' ? lookName(r.look) : r.name)

/** Draws one remote player standing at (x, y). Their name tag goes into `tags` so it is drawn on top of everyone. */
export function drawRemote(ctx: Ctx, r: Remote, x: number, y: number, t: number, tags: { x: number; y: number; name: string }[]) {
  const kind = r.emote ? EMOTE_POSE[r.emote] : undefined
  const pose: Pose | undefined = kind ? { kind, t } : undefined
  let step = r.idle < 0.4 ? t * 9 : 0
  let hop = 0
  if (r.emote === 'dance') {
    step = t * 9
    hop = Math.abs(Math.sin(t * 8)) * 3
  } else if (r.emote === 'cheer') {
    step = t * 12
    hop = Math.abs(Math.sin(t * 9)) * 14
  } else if (r.emote) step = 0
  drawPlayer(ctx, x, y - hop, r.look, 0, step, 0.92, false, false, pose)
  tags.push({ x, y: y - hop - 76, name: remoteName(r) })
}

export function drawRemoteTags(ctx: Ctx, tags: { x: number; y: number; name: string }[]) {
  for (const tg of tags) drawNameTag(ctx, tg.x, tg.y, tg.name)
}
