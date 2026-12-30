// The Hub's ground layer: sea, beach, streets, plazas, river, bridge and park. Drawn once.
import { rng, NEON } from './buildings'
import { BRIDGE, COAST, FLOOR, HUB_H, HUB_W, PIER, RIVER_X } from './hubMap'

export function buildHubGround(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = HUB_W
  c.height = HUB_H
  const ctx = c.getContext('2d')
  if (!ctx) return c
  const rand = rng(77)
  const W = HUB_W
  const H = HUB_H

  ctx.fillStyle = '#171235'
  ctx.fillRect(0, 0, W, H)

  // sea and sunrise glow on the horizon
  ctx.fillStyle = '#0b2a57'
  ctx.fillRect(0, 0, 250, H)
  ctx.fillStyle = '#0e3566'
  for (let y = 0; y < H; y += 40) ctx.fillRect(0, y, 250, 20)
  ctx.fillStyle = 'rgba(255,120,170,0.22)'
  ctx.fillRect(0, 0, 26, H)

  // beach
  ctx.fillStyle = '#8f7088'
  ctx.fillRect(250, 0, 230, H)
  ctx.fillStyle = '#a2819a'
  for (let i = 0; i < 520; i++) ctx.fillRect(250 + rand() * 226, rand() * H, 3, 3)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(244, 0, 8, H)
  const towels = [[300, 450, NEON.pink], [410, 540, NEON.cyan], [300, 700, NEON.yellow], [430, 830, NEON.purple], [320, 1000, NEON.pink]]
  for (const [tx, ty, col] of towels) {
    ctx.fillStyle = col as string
    ctx.fillRect(tx as number, ty as number, 34, 18)
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ctx.fillRect((tx as number) + 4, ty as number, 4, 18)
    ctx.fillRect((tx as number) + 16, ty as number, 4, 18)
  }
  // pier
  ctx.fillStyle = '#6d4a3a'
  ctx.fillRect(PIER.x, PIER.y, PIER.w + 130, PIER.h)
  ctx.fillStyle = '#5a3c30'
  for (let x = PIER.x; x < PIER.x + PIER.w + 130; x += 14) ctx.fillRect(x, PIER.y, 2, PIER.h)
  ctx.fillStyle = NEON.cyan
  ctx.fillRect(PIER.x, PIER.y - 2, PIER.w + 130, 3)
  ctx.fillRect(PIER.x, PIER.y + PIER.h - 1, PIER.w + 130, 3)

  // promenade road with sidewalks
  ctx.fillStyle = '#3a2f63'
  ctx.fillRect(480, 0, 120, H)
  ctx.fillStyle = '#241a3d'
  ctx.fillRect(504, 0, 72, H)
  ctx.fillStyle = NEON.pink
  for (let y = 10; y < H; y += 56) ctx.fillRect(538, y, 4, 30)
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  for (let x = 508; x < 572; x += 12) ctx.fillRect(x, 700, 7, 90)

  // district plaza
  ctx.fillStyle = '#2a2350'
  ctx.fillRect(600, 0, 880, H)
  ctx.fillStyle = '#352c63'
  for (let x = 600; x < 1480; x += 40) ctx.fillRect(x, 0, 2, H)
  for (let y = 0; y < H; y += 40) ctx.fillRect(600, y, 880, 2)
  // coastal street
  ctx.fillStyle = '#3a2f63'
  ctx.fillRect(480, COAST.y0 - 20, 1000, COAST.y1 - COAST.y0 + 40)
  ctx.fillStyle = '#241a3d'
  ctx.fillRect(480, COAST.y0, 1000, COAST.y1 - COAST.y0)
  ctx.fillStyle = NEON.yellow
  for (let x = 610; x < 1480; x += 56) ctx.fillRect(x, 758, 30, 3)
  // boardwalk in the south
  ctx.fillStyle = '#4a3550'
  ctx.fillRect(600, 1000, 880, 200)
  ctx.fillStyle = '#3b2a42'
  for (let y = 1000; y < H; y += 16) ctx.fillRect(600, y, 880, 2)

  // red carpet and gold rope posts up to the ARC CINEMA doors
  ctx.fillStyle = '#8f1236'
  ctx.fillRect(1192, 1012, 46, 62)
  ctx.fillStyle = '#ffd36b'
  ctx.fillRect(1192, 1012, 3, 62)
  ctx.fillRect(1235, 1012, 3, 62)
  for (const py of [1016, 1036, 1056]) {
    ctx.fillRect(1182, py, 4, 8)
    ctx.fillRect(1244, py, 4, 8)
  }

  // disco floor base and market ground
  ctx.fillStyle = '#100c26'
  ctx.fillRect(FLOOR.x - 8, FLOOR.y - 8, FLOOR.w + 16, FLOOR.h + 16)
  ctx.fillStyle = NEON.pink
  ctx.fillRect(FLOOR.x - 8, FLOOR.y - 8, FLOOR.w + 16, 3)
  ctx.fillRect(FLOOR.x - 8, FLOOR.y + FLOOR.h + 5, FLOOR.w + 16, 3)
  ctx.fillStyle = NEON.cyan
  ctx.fillRect(FLOOR.x - 8, FLOOR.y - 8, 3, FLOOR.h + 16)
  ctx.fillRect(FLOOR.x + FLOOR.w + 5, FLOOR.y - 8, 3, FLOOR.h + 16)
  ctx.fillStyle = '#3a2d62'
  ctx.fillRect(1030, 330, 440, 380)
  ctx.fillStyle = '#44366f'
  for (let y = 336; y < 708; y += 20) for (let x = 1036 + ((y / 20) % 2) * 10; x < 1466; x += 20) ctx.fillRect(x, y, 14, 12)

  // river and bridge
  ctx.fillStyle = '#0d3a6c'
  ctx.fillRect(RIVER_X, 0, 100, H)
  ctx.fillStyle = '#4a3b78'
  ctx.fillRect(RIVER_X - 6, BRIDGE.y0, 112, BRIDGE.y1 - BRIDGE.y0)
  ctx.fillStyle = '#3a2d62'
  for (let x = RIVER_X; x < RIVER_X + 100; x += 12) ctx.fillRect(x, BRIDGE.y0, 2, BRIDGE.y1 - BRIDGE.y0)
  for (const ry of [BRIDGE.y0 - 4, BRIDGE.y1 - 2]) {
    ctx.fillStyle = NEON.pink
    ctx.fillRect(RIVER_X - 6, ry, 112, 6)
    ctx.fillStyle = '#ffffff'
    for (let x = RIVER_X - 4; x < RIVER_X + 104; x += 22) ctx.fillRect(x, ry - 8, 4, 10)
  }

  // park and plaza east of the river
  ctx.fillStyle = '#173b3c'
  ctx.fillRect(1580, 0, 420, H)
  ctx.fillStyle = '#1a4244'
  for (let y = 0; y < H; y += 32) for (let x = 1580 + ((y / 32) % 2) * 32; x < W; x += 64) ctx.fillRect(x, y, 32, 32)
  ctx.fillStyle = '#201a45'
  ctx.fillRect(1580, 0, 420, 330)
  ctx.fillStyle = '#3b3567'
  ctx.fillRect(1580, 560, 420, 40)
  ctx.fillRect(1760, 330, 44, 700)
  ctx.fillRect(1600, 1000, 380, 36)
  ctx.fillStyle = '#0f4a7a'
  ctx.beginPath()
  ctx.ellipse(1840, 830, 100, 58, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = NEON.cyan
  for (const [dx, dy] of [[-40, -10], [10, 14], [48, -18], [-6, -26]]) ctx.fillRect(1840 + dx, 830 + dy, 6, 4)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  for (let i = 0; i < 90; i++) ctx.fillRect(1586 + rand() * 410, 340 + rand() * 840, 3, 3)
  return c
}
