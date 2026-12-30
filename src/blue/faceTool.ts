// Turns a personal photo into the 16x16 pixel face used on the voxel head. Everything happens in the browser.
import { FACE_SIZE } from './customChar'

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024
export const PHOTO_TYPES = ['image/png', 'image/jpeg']

/** Posterize: five shades per channel gives the chunky low-poly look. */
const LEVELS = 5

export function checkPhoto(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'Please choose a PNG or JPG photo.'
  if (file.size > MAX_PHOTO_BYTES) return 'That photo is bigger than 5 MB. Please choose a smaller one.'
  return null
}

export function loadPhoto(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('That file could not be read as an image.'))
    }
    img.src = url
  })
}

/**
 * Crops a square out of the photo (zoom 1 to 3, pan -1 to 1 on each axis), shrinks it to 16x16 and posterizes it.
 * Returns base64 of 768 RGB bytes, the same format that is stored with the character.
 */
export function pixelatePhoto(img: HTMLImageElement, zoom: number, panX: number, panY: number): string {
  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  const side = Math.min(w, h) / Math.max(1, zoom)
  const sx = Math.max(0, Math.min(w - side, (w - side) / 2 + (panX * (w - side)) / 2))
  const sy = Math.max(0, Math.min(h - side, (h - side) / 2 + (panY * (h - side)) / 2))
  // two steps give a cleaner average than one big jump
  const mid = document.createElement('canvas')
  mid.width = mid.height = FACE_SIZE * 4
  const mctx = mid.getContext('2d')
  const out = document.createElement('canvas')
  out.width = out.height = FACE_SIZE
  const octx = out.getContext('2d', { willReadFrequently: true })
  if (!mctx || !octx) throw new Error('Canvas is not available in this browser.')
  mctx.imageSmoothingQuality = 'high'
  mctx.drawImage(img, sx, sy, side, side, 0, 0, mid.width, mid.height)
  octx.imageSmoothingQuality = 'high'
  octx.drawImage(mid, 0, 0, FACE_SIZE, FACE_SIZE)
  const px = octx.getImageData(0, 0, FACE_SIZE, FACE_SIZE).data
  let raw = ''
  for (let i = 0; i < FACE_SIZE * FACE_SIZE; i++) {
    for (let k = 0; k < 3; k++) {
      const v = px[i * 4 + k]
      raw += String.fromCharCode(Math.round((Math.round((v / 255) * (LEVELS - 1)) * 255) / (LEVELS - 1)))
    }
  }
  return btoa(raw)
}
