import { describe, expect, it } from 'vitest'
import { fitSize, MAX_SIGNATURE_HEIGHT, MAX_SIGNATURE_WIDTH, processSignature } from '@/lib/signature/process'

type Rgb = [number, number, number]
type Point = [number, number]

/** A small deterministic random number generator, so a test never flickers. */
function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

interface Page {
  data: Uint8ClampedArray
  width: number
  height: number
}

/** A photo of paper: even white or lit from one side, with a little camera noise. */
function paper(width: number, height: number, { shade = 0, noise = 6 }: { shade?: number; noise?: number } = {}): Page {
  const data = new Uint8ClampedArray(width * height * 4)
  const rand = random(7)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const light = 255 - shade * (x / width) // the shadow falls from left to right
      const v = light + (rand() - 0.5) * noise
      const o = (y * width + x) * 4
      data[o] = v
      data[o + 1] = v
      data[o + 2] = v
      data[o + 3] = 255
    }
  }
  return { data, width, height }
}

function disc(page: Page, cx: number, cy: number, radius: number, colour: Rgb) {
  for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
      if (x < 0 || y < 0 || x >= page.width || y >= page.height) continue
      if ((x - cx) ** 2 + (y - cy) ** 2 > radius ** 2) continue
      const o = (y * page.width + x) * 4
      page.data[o] = colour[0]
      page.data[o + 1] = colour[1]
      page.data[o + 2] = colour[2]
    }
  }
}

/** Pen strokes through the points. */
function pen(page: Page, points: Point[], colour: Rgb = [20, 30, 110], radius = 3) {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0))
    for (let s = 0; s <= steps; s++)
      disc(page, x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, radius, colour)
  }
}

/** A signature-like scrawl from x = 200 to 600 and y = 150 to 250 on a 800 x 400 page. */
const SCRAWL: Point[] = [
  [200, 240],
  [260, 150],
  [310, 250],
  [370, 160],
  [430, 245],
  [490, 170],
  [550, 240],
  [600, 200],
]

const alphaAt = (r: { rgba: Uint8ClampedArray; width: number }, x: number, y: number) =>
  r.rgba[(y * r.width + x) * 4 + 3]
const opaque = (r: { rgba: Uint8ClampedArray }) => {
  let n = 0
  for (let i = 3; i < r.rgba.length; i += 4) if (r.rgba[i] > 128) n++
  return n
}

describe('processSignature', () => {
  it('cuts the ink out of the paper, cropped to the signature', () => {
    const page = paper(800, 400)
    pen(page, SCRAWL)
    const result = processSignature(page.data, 800, 400)

    expect(result.warnings).toEqual([])
    // The ink spans about 400 x 100 pixels; the crop is that and a little room.
    expect(result.width).toBeGreaterThan(400)
    expect(result.width).toBeLessThan(460)
    expect(result.height).toBeGreaterThan(100)
    expect(result.height).toBeLessThan(140)
    // Paper is clear, ink is solid.
    expect(alphaAt(result, 1, 1)).toBe(0)
    expect(alphaAt(result, result.width - 2, result.height - 2)).toBe(0)
    expect(opaque(result)).toBeGreaterThan(1500)
  })

  it('does not mistake a shadow across the page for ink', () => {
    const page = paper(800, 400, { shade: 110 }) // the right side is much darker than the left
    pen(page, SCRAWL)
    const result = processSignature(page.data, 800, 400)
    expect(result.width).toBeLessThan(470)
    expect(result.height).toBeLessThan(150)
    expect(result.warnings).toEqual([])
  })

  it('drops dust far from the signature and a dark edge of the page, and keeps the dots near it', () => {
    const page = paper(800, 400)
    pen(page, SCRAWL)
    disc(page, 215, 215, 4, [20, 30, 110]) // a full stop beside the first stroke
    for (const [x, y] of [
      [40, 30],
      [90, 360],
      [760, 40],
      [740, 350],
    ])
      disc(page, x, y, 3, [60, 60, 60]) // dust
    pen(
      page,
      [
        [2, 0],
        [2, 399],
      ],
      [40, 40, 40],
      2,
    ) // the page's dark edge, top to bottom

    const result = processSignature(page.data, 800, 400)
    expect(result.width).toBeLessThan(470) // the dust and the edge would have made it the whole page
    expect(result.height).toBeLessThan(150)
    expect(result.warnings).not.toContain('cut-off')
    // The stop near the first stroke is part of the signature, so the crop still holds it.
    expect(opaque(result)).toBeGreaterThan(1500)
  })

  it('says so when there is no ink', () => {
    const result = processSignature(paper(600, 300).data, 600, 300)
    expect(result.warnings).toEqual(['no-ink'])
    expect([result.width, result.height]).toEqual([1, 1])
    expect(opaque(result)).toBe(0)
  })

  it('warns when the signature is too small to print sharply', () => {
    const page = paper(800, 400)
    pen(
      page,
      SCRAWL.map(([x, y]): Point => [300 + (x - 200) * 0.2, 180 + (y - 200) * 0.2]),
      [20, 30, 110],
      1.5,
    )
    const result = processSignature(page.data, 800, 400)
    expect(result.inkWidth).toBeLessThan(150)
    expect(result.warnings).toContain('small')
  })

  it('warns when the ink is faint', () => {
    const page = paper(800, 400)
    pen(page, SCRAWL, [215, 215, 215])
    const result = processSignature(page.data, 800, 400)
    expect(result.warnings).toContain('faint')
    expect(opaque(result)).toBeGreaterThan(500) // still found
  })

  it('warns when the signature is cut off by the edge of the picture', () => {
    const page = paper(800, 400)
    pen(page, [
      [0, 200],
      [100, 150],
      [200, 250],
      [300, 180],
      [380, 220],
    ])
    const result = processSignature(page.data, 800, 400)
    expect(result.warnings).toContain('cut-off')
  })

  it('warns about a picture that is mostly writing, not one signature', () => {
    const page = paper(800, 400)
    for (let line = 0; line < 8; line++) {
      for (let word = 0; word < 12; word++) {
        const x = 40 + word * 60
        const y = 40 + line * 42
        pen(
          page,
          [
            [x, y],
            [x + 20, y + 14],
            [x + 40, y],
          ],
          [20, 20, 20],
          2.5,
        )
      }
    }
    const result = processSignature(page.data, 800, 400)
    expect(result.warnings).toContain('busy')
  })

  it("draws the ink in the colour chosen, or keeps the pen's own", () => {
    const page = paper(800, 400)
    pen(page, SCRAWL, [200, 30, 30]) // a red pen
    const inkOf = (ink: 'original' | 'blue-black' | 'black') => {
      const r = processSignature(page.data, 800, 400, { ink })
      for (let i = 0; i < r.rgba.length; i += 4)
        if (r.rgba[i + 3] === 255) return [r.rgba[i], r.rgba[i + 1], r.rgba[i + 2]]
      throw new Error('no solid ink')
    }
    const [r, g, b] = inkOf('original')
    expect(r).toBeGreaterThan(150)
    expect(g).toBeLessThan(80)
    expect(b).toBeLessThan(80)
    expect(inkOf('blue-black')).toEqual([22, 36, 100])
    expect(inkOf('black')).toEqual([17, 24, 39])
  })

  it('shrinks a big signature to the size a document needs, keeping its proportions', () => {
    const page = paper(1600, 900)
    pen(
      page,
      SCRAWL.map(([x, y]): Point => [100 + (x - 200) * 3.5, 100 + (y - 150) * 3.5]),
      [20, 30, 110],
      8,
    )
    const result = processSignature(page.data, 1600, 900)
    expect(result.width).toBeLessThanOrEqual(MAX_SIGNATURE_WIDTH)
    expect(result.height).toBeLessThanOrEqual(MAX_SIGNATURE_HEIGHT)
    expect(result.width === MAX_SIGNATURE_WIDTH || result.height === MAX_SIGNATURE_HEIGHT).toBe(true)
    expect(result.rgba.length).toBe(result.width * result.height * 4)
    expect(result.inkWidth).toBeGreaterThan(1000)
  })

  it('never enlarges a small signature', () => {
    const page = paper(400, 200)
    pen(
      page,
      SCRAWL.map(([x, y]): Point => [100 + (x - 200) * 0.5, 40 + (y - 150) * 0.5]),
      [20, 30, 110],
      2,
    )
    const result = processSignature(page.data, 400, 200)
    expect(result.width).toBeLessThan(260)
    expect(result.height).toBeLessThan(80)
  })

  it('finds fainter ink at a higher sensitivity, and makes strokes bolder on request', () => {
    const page = paper(800, 400)
    pen(page, SCRAWL, [232, 232, 236], 2.5) // a pale pencil, only just darker than the paper
    const low = opaque(processSignature(page.data, 800, 400, { sensitivity: 0 }))
    const high = opaque(processSignature(page.data, 800, 400, { sensitivity: 1 }))
    expect(high).toBeGreaterThan(low)

    const plain = opaque(processSignature(page.data, 800, 400, { sensitivity: 0.6 }))
    const bold = opaque(processSignature(page.data, 800, 400, { sensitivity: 0.6, boldness: 1 }))
    expect(bold).toBeGreaterThanOrEqual(plain)
  })

  it('reads a transparent picture as ink on white paper', () => {
    const page = paper(800, 400, { noise: 0 })
    pen(page, SCRAWL)
    // Make the paper transparent, as a signature that was already cut out would be.
    for (let i = 0; i < page.data.length; i += 4) if (page.data[i] > 240) page.data[i + 3] = 0
    const result = processSignature(page.data, 800, 400)
    expect(result.warnings).toEqual([])
    expect(opaque(result)).toBeGreaterThan(1500)
  })

  it('copes with a picture that is nothing but ink', () => {
    const page = paper(200, 100)
    disc(page, 100, 50, 200, [20, 30, 110])
    const result = processSignature(page.data, 200, 100)
    expect(result.rgba.length).toBe(result.width * result.height * 4)
  })

  it('refuses nonsense sizes without throwing', () => {
    expect(processSignature(new Uint8ClampedArray(0), 0, 0).warnings).toEqual(['no-ink'])
    expect(processSignature(new Uint8ClampedArray(4), 10, 10).warnings).toEqual(['no-ink'])
  })
})

describe('fitSize', () => {
  it('fits a picture within a size on its longest side, and never enlarges', () => {
    expect(fitSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitSize(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 })
    expect(fitSize(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
})
