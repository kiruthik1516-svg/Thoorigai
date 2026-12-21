/**
 * Checks and cleans a signature PNG that arrived from a browser. The browser cleans the photo, but the server does not
 * take its word for it: the file must be a well-formed 8-bit PNG with transparency, no bigger than a signature needs
 * to be, and is rebuilt from the picture data alone, so anything else a file can carry (text, a location, a profile,
 * unknown parts) is dropped. The picture itself is not decoded.
 */

export const MAX_SIGNATURE_PNG_BYTES = 250_000
export const MAX_SIGNATURE_PNG_WIDTH = 1200
export const MAX_SIGNATURE_PNG_HEIGHT = 600

const DATA_URL = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

let crcTable: Uint32Array | undefined

/** The checksum every PNG part carries. */
export function crc32(bytes: Uint8Array) {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const u32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0
const ascii = (b: Uint8Array, at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3])

export interface CleanSignaturePng {
  /** The rebuilt PNG as a data URL. */
  image: string
  width: number
  height: number
}

/** The cleaned signature, or null when the data is not an acceptable signature PNG. */
export function sanitizeSignaturePng(dataUrl: string): CleanSignaturePng | null {
  if (dataUrl.length > MAX_SIGNATURE_PNG_BYTES * 2) return null
  const match = DATA_URL.exec(dataUrl)
  if (!match) return null
  const bytes = Uint8Array.from(Buffer.from(match[1], 'base64'))
  if (bytes.length < 45 || bytes.length > MAX_SIGNATURE_PNG_BYTES) return null
  if (!PNG_SIGNATURE.every((value, i) => bytes[i] === value)) return null

  const kept: Uint8Array[] = []
  let at = 8
  let width = 0
  let height = 0
  let sawHeader = false
  let sawData = false
  let sawEnd = false

  while (at + 12 <= bytes.length && !sawEnd) {
    const length = u32(bytes, at)
    const end = at + 12 + length
    if (length > bytes.length || end > bytes.length) return null
    const type = ascii(bytes, at + 4)
    const body = bytes.subarray(at + 8, at + 8 + length)
    if (crc32(bytes.subarray(at + 4, at + 8 + length)) !== u32(bytes, at + 8 + length)) return null

    if (!sawHeader) {
      if (type !== 'IHDR' || length !== 13) return null
      width = u32(body, 0)
      height = u32(body, 4)
      const [depth, colour, compression, filter, interlace] = [body[8], body[9], body[10], body[11], body[12]]
      if (width < 1 || height < 1 || width > MAX_SIGNATURE_PNG_WIDTH || height > MAX_SIGNATURE_PNG_HEIGHT) return null
      // 8-bit colour with transparency, as a canvas writes it.
      if (depth !== 8 || colour !== 6 || compression !== 0 || filter !== 0 || interlace !== 0) return null
      sawHeader = true
      kept.push(bytes.subarray(at, end))
    } else if (type === 'IDAT') {
      sawData = true
      kept.push(bytes.subarray(at, end))
    } else if (type === 'IEND') {
      if (length !== 0) return null
      sawEnd = true
      kept.push(bytes.subarray(at, end))
    } else if (type.charCodeAt(0) < 0x61) {
      // An unknown part the picture cannot do without (the first letter is a capital): not a picture we understand.
      return null
    } // A part it can do without (text, a profile, a location) is dropped.
    at = end
  }

  if (!sawHeader || !sawData || !sawEnd || at !== bytes.length) return null

  const clean = new Uint8Array(8 + kept.reduce((sum, part) => sum + part.length, 0))
  clean.set(PNG_SIGNATURE, 0)
  let offset = 8
  for (const part of kept) {
    clean.set(part, offset)
    offset += part.length
  }
  return { image: `data:image/png;base64,${Buffer.from(clean).toString('base64')}`, width, height }
}
