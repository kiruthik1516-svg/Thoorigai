import { inflateSync } from 'node:zlib'
import QRCode from 'qrcode'
import { describe, expect, it } from 'vitest'
import { CERTIFICATE_QR_OPTIONS } from '@/modules/certificates/qr'

/** The first pixel of a PNG as [r, g, b, a], and the image's width and colour type. */
function readPng(dataUrl: string) {
  const png = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64')
  let width = 0
  let colourType = 0
  const data: Buffer[] = []
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at)
    const type = png.toString('ascii', at + 4, at + 8)
    const body = png.subarray(at + 8, at + 8 + length)
    if (type === 'IHDR') {
      width = body.readUInt32BE(0)
      colourType = body[9]
    }
    if (type === 'IDAT') data.push(body)
    at += length + 12
  }
  // The first scanline starts with a filter byte; every filter leaves the first pixel as stored when the row above is empty.
  const row = inflateSync(Buffer.concat(data))
  return { width, colourType, firstPixel: [...row.subarray(1, 5)] }
}

describe('certificate verification QR', () => {
  it('is a sharp PNG with a transparent background, so it sits straight on the paper', async () => {
    const dataUrl = await QRCode.toDataURL('https://verify.example.test/verify/AbCdEf123456', CERTIFICATE_QR_OPTIONS)
    expect(dataUrl).toMatch(/^data:image\/png;base64,/)
    const { width, colourType, firstPixel } = readPng(dataUrl)
    // Shown at 72 px: well over twice that wide, so the PDF (drawn at 3x) does not blur it.
    expect(width).toBeGreaterThanOrEqual(216)
    // RGBA, and the corner (the quiet margin) is fully transparent, not white.
    expect(colourType).toBe(6)
    expect(firstPixel[3]).toBe(0)
  })

  it('keeps the modules dark navy', () => {
    expect(CERTIFICATE_QR_OPTIONS.color.dark).toBe('#0f1b3d')
  })
})
