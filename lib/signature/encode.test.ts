import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { sanitizeSignaturePng } from '@/lib/security/png'
import { encodePng, encodePngDataUrl } from '@/lib/signature/encode'

/** Reads the pixels back out of a PNG written by encodePng: the part of a decoder a test needs. */
function decode(png: Uint8Array) {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  const idat: Uint8Array[] = []
  for (let at = 8; at < png.length;) {
    const length = view.getUint32(at)
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8))
    if (type === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + length))
    at += 12 + length
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * 4
  const out = new Uint8ClampedArray(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    for (let i = 0; i < stride; i++) {
      const v = raw[y * (stride + 1) + 1 + i]
      const left = i >= 4 ? out[y * stride + i - 4] : 0
      const up = y > 0 ? out[(y - 1) * stride + i] : 0
      out[y * stride + i] = filter === 0 ? v : filter === 1 ? (v + left) & 0xff : (v + up) & 0xff
    }
  }
  return { width, height, filters: Array.from({ length: height }, (_, y) => raw[y * (stride + 1)]), pixels: out }
}

function picture(width: number, height: number) {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4
      const ink = Math.abs(y - 10) < 2 && x > 5 && x < width - 5
      rgba[o] = ink ? 22 : 0
      rgba[o + 1] = ink ? 36 : 0
      rgba[o + 2] = ink ? 100 : 0
      rgba[o + 3] = ink ? 150 + ((x * 7) % 100) : 0
    }
  }
  return rgba
}

describe('encodePng', () => {
  it('writes the pixels exactly, including faint ink a canvas would round', async () => {
    const rgba = picture(60, 20)
    const decoded = decode(await encodePng(rgba, 60, 20))
    expect([decoded.width, decoded.height]).toEqual([60, 20])
    expect(Buffer.from(decoded.pixels).equals(Buffer.from(rgba))).toBe(true)
  })

  it('filters each row with one of the three kinds it writes, and the pixels still come back exactly', async () => {
    const decoded = decode(await encodePng(picture(60, 20), 60, 20))
    expect(decoded.filters.every((f) => f === 0 || f === 1 || f === 2)).toBe(true)
  })

  it('is a PNG the server accepts, and is stored as written', async () => {
    const dataUrl = await encodePngDataUrl(picture(120, 40), 120, 40)
    const clean = sanitizeSignaturePng(dataUrl)
    expect(clean).toMatchObject({ width: 120, height: 40 })
    expect(clean?.image).toBe(dataUrl)
  })

  it('stays small for a signature: an empty background costs almost nothing', async () => {
    const png = await encodePng(picture(600, 200), 600, 200)
    expect(png.length).toBeLessThan(6000)
  })

  it('refuses pixels that do not match the size', async () => {
    await expect(encodePng(new Uint8ClampedArray(10), 3, 3)).rejects.toThrow(/size/)
    await expect(encodePng(new Uint8ClampedArray(0), 0, 0)).rejects.toThrow(/size/)
  })
})
