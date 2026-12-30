import { useEffect, useRef } from 'react'
import { drawPlayer } from './characters'
import type { Look } from './voxel'

/** Static voxel hero portrait, drawn on a small canvas. */
export default function Avatar({ look, scale = 1.3, className }: { look: Look; scale?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const w = Math.round(44 * scale)
  const h = Math.round(76 * scale)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = w * dpr
    canvas.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    drawPlayer(ctx, w / 2 - 4 * scale, h - 6 * scale, look, 0, 0, scale)
  }, [look, scale, w, h])

  return <canvas ref={ref} style={{ width: w, height: h }} className={className} aria-hidden="true" />
}
