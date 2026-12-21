import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { crc32, MAX_SIGNATURE_PNG_HEIGHT, MAX_SIGNATURE_PNG_WIDTH, sanitizeSignaturePng } from '@/lib/security/png'

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

function ihdr(width: number, height: number, depth = 8, colour = 6, interlace = 0) {
  const data = new Uint8Array(13)
  const view = new DataView(data.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  data.set([depth, colour, 0, 0, interlace], 8)
  return chunk('IHDR', data)
}

function idat(width: number, height: number) {
  const rows = new Uint8Array(height * (1 + width * 4)) // each row: a filter byte, then RGBA
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) rows[y * (1 + width * 4) + 1 + x * 4 + 3] = x % 2 ? 255 : 0
  return chunk('IDAT', deflateSync(rows))
}

function png(parts: Uint8Array[], signature = SIGNATURE) {
  const size = 8 + parts.reduce((n, p) => n + p.length, 0)
  const out = new Uint8Array(size)
  out.set(signature, 0)
  let at = 8
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

const url = (bytes: Uint8Array) => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`
const text = (keyword: string, value: string) => chunk('tEXt', new TextEncoder().encode(`${keyword}\0${value}`))
const good = (w = 40, h = 20, extra: Uint8Array[] = []) =>
  png([ihdr(w, h), ...extra, idat(w, h), chunk('IEND', new Uint8Array(0))])

describe('sanitizeSignaturePng', () => {
  it('accepts a signature PNG and reports its size', () => {
    const result = sanitizeSignaturePng(url(good(40, 20)))
    expect(result).toMatchObject({ width: 40, height: 20 })
    expect(result?.image).toMatch(/^data:image\/png;base64,/)
  })

  it('drops text, profiles and other optional parts, and keeps the picture', () => {
    const withBaggage = good(40, 20, [
      text('Comment', 'taken at the office, 12.9716 N 77.5946 E'),
      chunk('eXIf', new Uint8Array(8)),
    ])
    const clean = sanitizeSignaturePng(url(withBaggage))
    expect(clean).not.toBeNull()
    const decoded = Buffer.from(clean!.image.split(',')[1], 'base64')
    expect(decoded.length).toBeLessThan(withBaggage.length)
    expect(decoded.toString('latin1')).not.toContain('tEXt')
    expect(decoded.toString('latin1')).not.toContain('eXIf')
    expect(decoded.toString('latin1')).not.toContain('Comment')
    // The cleaned file is itself a valid signature PNG.
    expect(sanitizeSignaturePng(clean!.image)).toMatchObject({ width: 40, height: 20 })
  })

  it('is the same picture before and after cleaning', () => {
    const once = sanitizeSignaturePng(url(good(30, 10)))!
    expect(sanitizeSignaturePng(once.image)!.image).toBe(once.image)
  })

  it('refuses what is not a data URL of a PNG', () => {
    expect(sanitizeSignaturePng('')).toBeNull()
    expect(sanitizeSignaturePng('https://example.test/x.png')).toBeNull()
    expect(sanitizeSignaturePng('data:image/jpeg;base64,/9j/4AAQ')).toBeNull()
    expect(sanitizeSignaturePng('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull()
    expect(sanitizeSignaturePng(`data:image/png;base64,${'!'.repeat(80)}`)).toBeNull()
  })

  it('refuses bytes that are not a PNG, even with the right label', () => {
    expect(sanitizeSignaturePng(url(new Uint8Array(100)))).toBeNull()
    expect(
      sanitizeSignaturePng(
        url(png([ihdr(10, 10), idat(10, 10), chunk('IEND', new Uint8Array(0))], [1, 2, 3, 4, 5, 6, 7, 8])),
      ),
    ).toBeNull()
  })

  it('refuses a picture bigger than a signature needs to be', () => {
    expect(sanitizeSignaturePng(url(good(MAX_SIGNATURE_PNG_WIDTH + 1, 10)))).toBeNull()
    expect(sanitizeSignaturePng(url(good(10, MAX_SIGNATURE_PNG_HEIGHT + 1)))).toBeNull()
    expect(sanitizeSignaturePng(url(good(MAX_SIGNATURE_PNG_WIDTH, MAX_SIGNATURE_PNG_HEIGHT)))).not.toBeNull()
    expect(sanitizeSignaturePng(url(png([ihdr(0, 10), idat(1, 10), chunk('IEND', new Uint8Array(0))])))).toBeNull()
  })

  it('needs 8-bit colour with transparency, and no interlacing', () => {
    const end = chunk('IEND', new Uint8Array(0))
    expect(sanitizeSignaturePng(url(png([ihdr(10, 10, 8, 2), idat(10, 10), end])))).toBeNull() // no transparency
    expect(sanitizeSignaturePng(url(png([ihdr(10, 10, 16, 6), idat(10, 10), end])))).toBeNull() // 16-bit
    expect(sanitizeSignaturePng(url(png([ihdr(10, 10, 8, 3), idat(10, 10), end])))).toBeNull() // palette
    expect(sanitizeSignaturePng(url(png([ihdr(10, 10, 8, 6, 1), idat(10, 10), end])))).toBeNull() // interlaced
  })

  it('refuses a damaged or incomplete file', () => {
    const bytes = good(40, 20)
    const flipped = bytes.slice()
    flipped[flipped.length - 20] ^= 0xff // inside the picture data: the checksum no longer matches
    expect(sanitizeSignaturePng(url(flipped))).toBeNull()
    expect(sanitizeSignaturePng(url(bytes.slice(0, bytes.length - 6)))).toBeNull() // cut off
    expect(sanitizeSignaturePng(url(png([ihdr(10, 10), chunk('IEND', new Uint8Array(0))])))).toBeNull() // no picture data
    expect(sanitizeSignaturePng(url(png([idat(10, 10), ihdr(10, 10), chunk('IEND', new Uint8Array(0))])))).toBeNull() // header not first
    expect(sanitizeSignaturePng(url(png([ihdr(10, 10), idat(10, 10)])))).toBeNull() // no end
  })

  it('refuses extra bytes after the end, and parts it does not understand but the picture needs', () => {
    const tail = new Uint8Array([...good(40, 20), 1, 2, 3])
    expect(sanitizeSignaturePng(url(tail))).toBeNull()
    expect(sanitizeSignaturePng(url(good(40, 20, [chunk('ZZZZ', new Uint8Array(4))])))).toBeNull()
    expect(sanitizeSignaturePng(url(good(40, 20, [chunk('zzzz', new Uint8Array(4))])))).not.toBeNull() // optional: dropped
  })

  it('refuses a file over the size limit', () => {
    const big = png([ihdr(100, 100), chunk('IDAT', new Uint8Array(260_000)), chunk('IEND', new Uint8Array(0))])
    expect(sanitizeSignaturePng(url(big))).toBeNull()
  })
})

describe('crc32', () => {
  it('matches the known checksum', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
})
