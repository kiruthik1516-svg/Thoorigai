import { vi } from 'vitest'
import { regionPixels, turnedSize, type Region, type Turns } from '@/lib/signature/crop'
import type { PhotoSource, Pixels } from '@/lib/signature/browser'

/** Pen strokes on white paper, as a camera would see them. `strokes` are rectangles of ink in photo pixels. */
export function paperWithInk(
  width: number,
  height: number,
  strokes: { x: number; y: number; w: number; h: number }[],
  rgb: [number, number, number] = [20, 30, 120],
): Pixels {
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255)
  for (const s of strokes) {
    for (let y = s.y; y < s.y + s.h; y++)
      for (let x = s.x; x < s.x + s.w; x++) rgba.set([...rgb, 255], (y * width + x) * 4)
  }
  return { rgba, width, height }
}

/** One quarter turn clockwise. */
function turnOnce({ rgba, width, height }: Pixels): Pixels {
  const out = new Uint8ClampedArray(rgba.length)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const to = (x * height + (height - 1 - y)) * 4
      out.set(rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4), to)
    }
  }
  return { rgba: out, width: height, height: width }
}

/**
 * A stand-in for an opened photo (lib/signature/browser.ts), cut with plain nearest-neighbour sampling instead of a
 * canvas. `render` and `close` are spies, so a test can see what was cut and that the photo was let go.
 */
export function fakePhotoSource(base: Pixels) {
  const render = vi.fn((region: Region, turns: Turns, max = 1600): Pixels => {
    let turned = base
    for (let i = 0; i < turns; i++) turned = turnOnce(turned)
    const size = turnedSize(base.width, base.height, turns)
    const cut = regionPixels(region, size.width, size.height)
    const scale = Math.min(1, max / Math.max(cut.width, cut.height))
    const width = Math.max(1, Math.round(cut.width * scale))
    const height = Math.max(1, Math.round(cut.height * scale))
    const rgba = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const sx = Math.min(turned.width - 1, Math.floor(cut.x + (x + 0.5) / scale))
        const sy = Math.min(turned.height - 1, Math.floor(cut.y + (y + 0.5) / scale))
        rgba.set(
          turned.rgba.subarray((sy * turned.width + sx) * 4, (sy * turned.width + sx) * 4 + 4),
          (y * width + x) * 4,
        )
      }
    }
    return { rgba, width, height }
  })
  const close = vi.fn()
  const source: PhotoSource = { width: base.width, height: base.height, render, close }
  return { source, render, close }
}

export type FakePhoto = ReturnType<typeof fakePhotoSource>
