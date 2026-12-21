import { describe, expect, it } from 'vitest'
import { processSignature } from '@/lib/signature/process'

/**
 * Framing a signature (lib/signature/crop.ts) hands the cleaning a smaller picture of the same paper. These check that
 * a close frame gives the same signature as the whole photo, and that a frame is a way to leave marks out.
 */

type Photo = { rgba: Uint8ClampedArray; width: number; height: number }

function paper(width: number, height: number, shade = 238): Photo {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    // The light falls off to one side, as it does on a photographed page.
    const x = i % width
    const v = shade - (14 * x) / width
    rgba.set([v, v, v + 2, 255], i * 4)
  }
  return { rgba, width, height }
}

function disc(photo: Photo, cx: number, cy: number, r: number, rgb: [number, number, number]) {
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(photo.height - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(photo.width - 1, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x - cx, y - cy)
      if (d > r) continue
      const t = Math.min(1, (r - d) / 1.2)
      const o = (y * photo.width + x) * 4
      for (let c = 0; c < 3; c++) photo.rgba[o + c] = photo.rgba[o + c] * (1 - t) + rgb[c] * t
    }
  }
}

function stroke(photo: Photo, points: [number, number][], r = 2.2, rgb: [number, number, number] = [24, 34, 110]) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [x1, y1] = points[i]
    const [x2, y2] = points[i + 1]
    const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1))
    for (let s = 0; s <= steps; s++) disc(photo, x1 + ((x2 - x1) * s) / steps, y1 + ((y2 - y1) * s) / steps, r, rgb)
  }
}

function frame(photo: Photo, x: number, y: number, width: number, height: number): Photo {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * photo.width + x) * 4
    rgba.set(photo.rgba.subarray(from, from + width * 4), row * width * 4)
  }
  return { rgba, width, height }
}

/** A loopy signature across x 120..420, y 150..290, on a 900 x 500 page. */
function signedPage() {
  const page = paper(900, 500)
  const wave: [number, number][] = []
  for (let x = 120; x <= 420; x += 6) wave.push([x, 220 + 55 * Math.sin(x / 17) * Math.cos(x / 53)])
  stroke(page, wave)
  stroke(page, [
    [130, 290],
    [250, 160],
    [420, 235],
  ])
  return page
}

describe('a frame round the signature', () => {
  it('gives the same signature as the whole photo, even with little paper left in it', () => {
    const page = signedPage()
    const whole = processSignature(page.rgba, page.width, page.height)
    for (const margin of [60, 20, 6]) {
      const x = 120 - margin
      const y = 150 - margin
      const framed = frame(page, x, y, 300 + 2 * margin, 140 + 2 * margin)
      const result = processSignature(framed.rgba, framed.width, framed.height)
      expect(result.warnings).not.toContain('no-ink')
      expect(result.warnings).not.toContain('cut-off')
      // The ink is the same size whichever frame it was cut with.
      expect(Math.abs(result.inkWidth - whole.inkWidth)).toBeLessThanOrEqual(4)
      // And so is the empty margin round it, even where the frame was tighter than the margin.
      expect(Math.abs(result.width - whole.width)).toBeLessThanOrEqual(4)
      expect(Math.abs(result.height - whole.height)).toBeLessThanOrEqual(4)
    }
  })

  it('leaves out a mark that is outside it', () => {
    const page = signedPage()
    // A line of other writing to the right of the signature, close enough to be taken for part of it.
    stroke(page, [
      [520, 250],
      [800, 250],
    ])
    stroke(page, [
      [520, 275],
      [760, 275],
    ])
    const whole = processSignature(page.rgba, page.width, page.height)
    const framed = frame(page, 90, 120, 360, 200)
    const result = processSignature(framed.rgba, framed.width, framed.height)
    expect(whole.inkWidth).toBeGreaterThan(600)
    expect(result.inkWidth).toBeLessThan(330)
    expect(result.inkWidth).toBeGreaterThan(270)
    expect(result.warnings).not.toContain('cut-off')
  })

  it('says so when the frame cuts through the signature', () => {
    const page = signedPage()
    const cut = frame(page, 120, 150, 140, 140)
    expect(processSignature(cut.rgba, cut.width, cut.height).warnings).toContain('cut-off')
  })

  it('finds nothing in a frame over blank paper', () => {
    const page = signedPage()
    const blank = frame(page, 560, 330, 200, 120)
    expect(processSignature(blank.rgba, blank.width, blank.height).warnings).toContain('no-ink')
  })
})
