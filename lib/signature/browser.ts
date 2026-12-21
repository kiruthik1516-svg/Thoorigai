import { FULL_REGION, regionPixels, turnMatrix, turnedSize, type Region, type Turns } from '@/lib/signature/crop'
import { fitSize, WORKING_SIZE } from '@/lib/signature/process'

/** The biggest photo that is opened. A phone camera picture is a few MB; this is only a guard. */
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024

export class PhotoError extends Error {}

export interface Pixels {
  rgba: Uint8ClampedArray
  width: number
  height: number
}

/**
 * A photo that is open for choosing the part to use. It is kept at full size (not shrunk first), so a frame drawn
 * tightly round a signature is cut from the original and keeps its detail. Close it when done: it holds the picture.
 */
export interface PhotoSource {
  /** The size of the photo, upright, before any turning. */
  width: number
  height: number
  /** The pixels of a region of the photo once turned, shrunk to fit `max` on the longer side (never enlarged). */
  render(region: Region, turns: Turns, max?: number): Pixels
  close(): void
}

/**
 * Opens a photo or scan the person chose, upright (a phone's rotation is applied). Runs only in the browser, and the
 * picture is never sent anywhere.
 */
export async function openPhoto(file: File): Promise<PhotoSource> {
  if (file.size === 0) throw new PhotoError('That file is empty.')
  if (file.size > MAX_PHOTO_BYTES) throw new PhotoError('That picture is too big. Choose one under 20 MB.')
  if (file.type && !file.type.startsWith('image/')) throw new PhotoError('Choose a picture (a photo or a scan).')

  let image: ImageBitmap | HTMLImageElement
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // Older browsers: an <img> applies the rotation itself.
    const url = URL.createObjectURL(file)
    try {
      image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new PhotoError('This browser could not open that picture. Try a JPEG or PNG.'))
        img.src = url
      })
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  const width = image instanceof HTMLImageElement ? image.naturalWidth : image.width
  const height = image instanceof HTMLImageElement ? image.naturalHeight : image.height
  if (!width || !height) {
    if (!(image instanceof HTMLImageElement)) image.close()
    throw new PhotoError('That picture has no size.')
  }

  let closed = false
  const source: PhotoSource = {
    width,
    height,
    render(region, turns, max = WORKING_SIZE) {
      if (closed) throw new Error('The photo was closed.')
      const turned = turnedSize(width, height, turns)
      const cut = regionPixels(region, turned.width, turned.height)
      const out = fitSize(cut.width, cut.height, max)
      const canvas = document.createElement('canvas')
      canvas.width = out.width
      canvas.height = out.height
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) throw new PhotoError('This browser cannot process pictures.')
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      // Photo pixels -> turned picture -> the region, scaled to the output.
      const sx = out.width / cut.width
      const sy = out.height / cut.height
      context.setTransform(sx, 0, 0, sy, -cut.x * sx, -cut.y * sy)
      context.transform(...turnMatrix(turns, width, height))
      context.drawImage(image, 0, 0)
      return { rgba: context.getImageData(0, 0, out.width, out.height).data, width: out.width, height: out.height }
    },
    close() {
      if (closed) return
      closed = true
      if (!(image instanceof HTMLImageElement)) image.close()
    },
  }

  // Find out now, while the person is choosing, if this browser cannot read pixels from a canvas.
  try {
    source.render(FULL_REGION, 0, 16)
  } catch (problem) {
    source.close()
    throw problem instanceof PhotoError ? problem : new PhotoError('This browser cannot process pictures.')
  }
  return source
}

/** Draws RGBA pixels on a canvas (the preview). */
export function paintPixels(canvas: HTMLCanvasElement, { rgba, width, height }: Pixels) {
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return
  context.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0)
}
