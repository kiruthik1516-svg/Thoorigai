import { fitSize, WORKING_SIZE } from '@/lib/signature/process'

/** The biggest photo that is opened. A phone camera picture is a few MB; this is only a guard. */
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024

export class PhotoError extends Error {}

/**
 * Opens a photo or scan the person chose, upright (a phone's rotation is applied), and returns its pixels shrunk to
 * fit the working size. Runs only in the browser, and the picture is never sent anywhere.
 */
export async function readPhoto(file: File): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
  if (file.size === 0) throw new PhotoError('That file is empty.')
  if (file.size > MAX_PHOTO_BYTES) throw new PhotoError('That picture is too big. Choose one under 20 MB.')
  if (file.type && !file.type.startsWith('image/')) throw new PhotoError('Choose a picture (a photo or a scan).')

  let source: ImageBitmap | HTMLImageElement
  let release = () => {}
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' })
    release = () => (source as ImageBitmap).close()
  } catch {
    // Older browsers: an <img> applies the rotation itself.
    const url = URL.createObjectURL(file)
    try {
      source = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new PhotoError('This browser could not open that picture. Try a JPEG or PNG.'))
        img.src = url
      })
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  try {
    const natural =
      source instanceof HTMLImageElement
        ? { width: source.naturalWidth, height: source.naturalHeight }
        : { width: source.width, height: source.height }
    if (!natural.width || !natural.height) throw new PhotoError('That picture has no size.')
    const { width, height } = fitSize(natural.width, natural.height, WORKING_SIZE)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new PhotoError('This browser cannot process pictures.')
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, 0, 0, width, height)
    return { rgba: context.getImageData(0, 0, width, height).data, width, height }
  } finally {
    release()
  }
}

/** Draws RGBA pixels on a canvas (the preview). */
export function paintPixels(canvas: HTMLCanvasElement, rgba: Uint8ClampedArray, width: number, height: number) {
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return
  context.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0)
}
