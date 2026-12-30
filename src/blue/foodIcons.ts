// Small voxel-style icons for stall items, buffs and ground drops. Each one is drawn in a 32x32 box centered on (cx, cy).
type Ctx = CanvasRenderingContext2D

const rect = (ctx: Ctx, color: string, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}
const poly = (ctx: Ctx, color: string, pts: [number, number][]) => {
  ctx.fillStyle = color
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  ctx.closePath()
  ctx.fill()
}
const disc = (ctx: Ctx, color: string, x: number, y: number, r: number) => {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

const ICONS: Record<string, (ctx: Ctx) => void> = {
  noodles: (c) => {
    rect(c, '#ffe27a', -9, -10, 3, 12); rect(c, '#ffd23f', -4, -12, 3, 14); rect(c, '#ffe27a', 1, -10, 3, 12); rect(c, '#ffd23f', 6, -12, 3, 14)
    poly(c, '#ff4f7a', [[-14, 0], [14, 0], [10, 13], [-10, 13]])
    rect(c, '#ffffff', -15, -2, 30, 4)
    rect(c, '#7a4a2a', 4, -15, 2, 16); rect(c, '#7a4a2a', 9, -14, 2, 15)
  },
  tacos: (c) => {
    poly(c, '#ffcf5a', [[-14, 8], [-12, -2], [-6, -9], [6, -9], [12, -2], [14, 8]])
    rect(c, '#58c46a', -10, -5, 20, 4); rect(c, '#ff5d5d', -7, -1, 5, 4); rect(c, '#ffe9a8', 2, -1, 6, 4)
    rect(c, '#e0a32e', -14, 8, 28, 3)
  },
  boba: (c) => {
    rect(c, '#ff7ac8', 3, -15, 3, 9)
    poly(c, '#f5ecff', [[-9, -8], [9, -8], [7, 13], [-7, 13]])
    poly(c, '#c98a5a', [[-8, -2], [8, -2], [7, 13], [-7, 13]])
    for (const [x, y] of [[-4, 9], [0, 10], [4, 9], [-2, 5], [2, 6]]) disc(c, '#2a1a22', x, y, 2)
    rect(c, '#ffffff', -10, -10, 20, 3)
  },
  desserts: (c) => {
    disc(c, '#ff9ec8', -4, -3, 7); disc(c, '#fff0c9', 5, -4, 7); disc(c, '#ff3b5c', 0, -12, 3)
    poly(c, '#7ed8ff', [[-11, 2], [11, 2], [7, 13], [-7, 13]])
    rect(c, '#ffffff', -12, 1, 24, 3)
  },
  pops: (c) => {
    rect(c, '#d9a066', -2, 4, 4, 11)
    poly(c, '#ff6fb5', [[-8, 6], [-8, -8], [-4, -13], [4, -13], [8, -8], [8, 6]])
    rect(c, '#7ef1ff', -8, -2, 16, 8); rect(c, '#ffffff', -5, -10, 3, 8)
  },
  waffles: (c) => {
    rect(c, '#e0a04a', -13, -11, 26, 24)
    c.fillStyle = '#b87326'
    for (let i = -8; i <= 8; i += 8) { c.fillRect(i - 1, -11, 2, 24); c.fillRect(-13, i - 1, 26, 2) }
    rect(c, '#ffe27a', -4, -5, 8, 6); rect(c, 'rgba(120,50,20,0.7)', -13, -11, 26, 5)
  },
  juice: (c) => {
    rect(c, '#ff7a3c', 4, -15, 3, 10)
    poly(c, '#f5ecff', [[-9, -8], [9, -8], [7, 13], [-7, 13]])
    poly(c, '#ffa63c', [[-8, -3], [8, -3], [6, 13], [-6, 13]])
    disc(c, '#ffe27a', -9, -8, 5); disc(c, '#ffa63c', -9, -8, 3)
  },
  dumplings: (c) => {
    rect(c, '#c98a4a', -14, 4, 28, 9)
    for (const [x, y] of [[-8, 0], [2, -2], [9, 1]]) {
      poly(c, '#fff6e6', [[x - 7, y + 5], [x - 5, y - 5], [x + 5, y - 5], [x + 7, y + 5]])
      rect(c, '#e8d4b8', x - 4, y - 5, 2, 3); rect(c, '#e8d4b8', x, y - 5, 2, 3)
    }
  },
  'arcade-game': (c) => {
    rect(c, '#6a3fd9', -13, 2, 26, 11); rect(c, '#a855f7', -13, 2, 26, 3)
    rect(c, '#cfd3e6', -2, -9, 4, 12); disc(c, '#ff3b5c', 0, -11, 5)
    disc(c, '#ffe27a', -8, 8, 2); disc(c, '#7ef1ff', 8, 8, 2)
  },
  claw: (c) => {
    rect(c, '#9aa3c7', -1, -15, 2, 8)
    poly(c, '#cfd3e6', [[-9, -5], [-7, -8], [-1, -7], [-1, -4], [-6, -2]])
    poly(c, '#cfd3e6', [[9, -5], [7, -8], [1, -7], [1, -4], [6, -2]])
    rect(c, '#ff6fb5', -6, 3, 12, 10); rect(c, '#ffffff', -6, 7, 12, 2)
  },
  espresso: (c) => {
    rect(c, 'rgba(255,255,255,0.55)', -3, -15, 2, 6); rect(c, 'rgba(255,255,255,0.4)', 3, -13, 2, 6)
    poly(c, '#ffffff', [[-9, -5], [9, -5], [7, 8], [-7, 8]])
    rect(c, '#5b341c', -8, -4, 16, 3); rect(c, '#ffffff', 9, -2, 5, 3)
    rect(c, '#cfd3e6', -13, 8, 26, 4)
  },
  cheesecake: (c) => {
    poly(c, '#fff0c9', [[-13, 10], [13, 10], [13, -2], [-13, 4]])
    poly(c, '#f2c27a', [[-13, 10], [13, 10], [13, 13], [-13, 13]])
    rect(c, '#ff5d7a', -13, 3, 26, 3)
    disc(c, '#ff3b5c', 3, -5, 4); rect(c, '#58c46a', 2, -11, 2, 3)
  },
  // drops and status
  ammo: (c) => {
    rect(c, '#ffd23f', -12, -6, 24, 16); rect(c, '#e0a32e', -12, 6, 24, 4)
    for (const x of [-7, -1, 5]) { rect(c, '#fff6c2', x, -12, 4, 9); rect(c, '#ff9a3c', x, -12, 4, 3) }
  },
  coin: (c) => {
    disc(c, '#e0a32e', 0, 0, 12); disc(c, '#ffd23f', 0, -1, 10); disc(c, '#fff0a0', 0, -1, 6)
    rect(c, '#e0a32e', -1, -5, 2, 8)
  },
  safety: (c) => {
    poly(c, '#2f80ff', [[-11, -11], [11, -11], [11, 3], [0, 14], [-11, 3]])
    poly(c, '#7ec0ff', [[-8, -8], [8, -8], [8, 2], [0, 10], [-8, 2]])
    rect(c, '#ffffff', -2, -6, 4, 12); rect(c, '#ffffff', -6, -2, 12, 4)
  },
  star: (c) => {
    const pts: [number, number][] = []
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 === 0 ? 14 : 6
      pts.push([Math.cos(a) * r, Math.sin(a) * r])
    }
    poly(c, '#ffd23f', pts)
    poly(c, '#fff0a0', pts.map(([x, y]) => [x * 0.55, y * 0.55] as [number, number]))
  },
  health: (c) => {
    rect(c, '#ffffff', -13, -13, 26, 26)
    rect(c, '#d7dde8', -13, 10, 26, 3)
    rect(c, '#e63946', -3.5, -10, 7, 20)
    rect(c, '#e63946', -10, -3.5, 20, 7)
  },
  bigammo: (c) => {
    rect(c, '#7a5a2a', -14, -2, 28, 15)
    rect(c, '#9a7438', -14, -2, 28, 4)
    for (let i = 0; i < 5; i++) {
      rect(c, '#ffd23f', -11 + i * 5.5, -13, 4, 12)
      rect(c, '#c98a1b', -11 + i * 5.5, -13, 4, 3)
    }
  },
  shield: (c) => {
    poly(c, '#1d4ed8', [[0, 14], [-13, 5], [-13, -11], [0, -14], [13, -11], [13, 5]])
    poly(c, '#3b82f6', [[0, 10], [-9, 3], [-9, -8], [0, -10], [9, -8], [9, 3]])
    rect(c, '#bfdbfe', -2, -9, 4, 17)
    rect(c, '#bfdbfe', -8, -3, 16, 4)
  },
  damage: (c) => {
    poly(c, '#e11d48', [[0, -14], [4, -5], [14, -6], [7, 2], [11, 13], [0, 7], [-11, 13], [-7, 2], [-14, -6], [-4, -5]])
    poly(c, '#ffd23f', [[0, -8], [3, -2], [8, -2], [4, 3], [6, 9], [0, 5], [-6, 9], [-4, 3], [-8, -2], [-3, -2]])
  },
  speed: (c) => {
    poly(c, '#fbbf24', [[4, -14], [-9, 3], [-1, 3], [-5, 14], [10, -4], [2, -4]])
    poly(c, '#fff3b0', [[3, -10], [-5, 1], [0, 1], [-2, 8], [6, -2], [1, -2]])
  },
  doubleshot: (c) => {
    rect(c, '#ffd23f', -12, -9, 22, 6)
    poly(c, '#ffd23f', [[10, -9], [14, -6], [10, -3]])
    rect(c, '#ffd23f', -12, 3, 22, 6)
    poly(c, '#ffd23f', [[10, 3], [14, 6], [10, 9]])
    rect(c, '#c98a1b', -12, -9, 5, 6)
    rect(c, '#c98a1b', -12, 3, 5, 6)
  },
  fastgun: (c) => {
    rect(c, '#94a3b8', -10, -6, 22, 9)
    rect(c, '#64748b', 8, -4, 8, 5)
    rect(c, '#475569', -6, 3, 7, 10)
    rect(c, '#7ef1ff', -15, -5, 7, 2)
    rect(c, '#7ef1ff', -15, 0, 5, 2)
  },
  life: (c) => {
    poly(c, '#ff4f6e', [[0, 12], [-13, -1], [-13, -7], [-8, -12], [-2, -10], [0, -7], [2, -10], [8, -12], [13, -7], [13, -1]])
    rect(c, '#ffb3c1', -9, -9, 4, 4)
  },
}

export function drawItemIcon(ctx: Ctx, id: string, cx: number, cy: number, size: number, alpha = 1) {
  const draw = ICONS[id]
  if (!draw) return
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(cx, cy)
  ctx.scale(size / 32, size / 32)
  draw(ctx)
  ctx.restore()
}
