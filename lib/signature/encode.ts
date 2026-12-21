import { crc32 } from '@/lib/security/png'

/**
 * Writes RGBA pixels as a PNG: 8 bits a channel, with transparency, no interlacing. Written here, not by the canvas,
 * so the file is always in the one form the server accepts and the pixels are kept exactly (a canvas stores colour
 * premultiplied by transparency and loses faint ink). Runs in a browser and in Node (the compression is the standard
 * CompressionStream).
 */
export async function encodePng(rgba: Uint8ClampedArray, width: number, height: number): Promise<Uint8Array> {
  const stride = width * 4
  if (width < 1 || height < 1 || rgba.length !== stride * height)
    throw new Error('The picture size does not match its pixels.')

  // Each row gets whichever of "as is", "minus the pixel before" or "minus the row above" is the smallest to
  // compress: soft edges and transparent areas become runs of zeros.
  const raw = new Uint8Array(height * (stride + 1))
  const candidate = [new Uint8Array(stride), new Uint8Array(stride), new Uint8Array(stride)]
  for (let y = 0; y < height; y++) {
    const row = y * stride
    for (let i = 0; i < stride; i++) {
      const here = rgba[row + i]
      candidate[0][i] = here
      candidate[1][i] = (here - (i >= 4 ? rgba[row + i - 4] : 0)) & 0xff
      candidate[2][i] = (here - (y > 0 ? rgba[row - stride + i] : 0)) & 0xff
    }
    let best = 0
    let bestCost = Infinity
    for (let f = 0; f < 3; f++) {
      let cost = 0
      for (let i = 0; i < stride; i++) {
        const v = candidate[f][i]
        cost += v < 128 ? v : 256 - v
      }
      if (cost < bestCost) {
        bestCost = cost
        best = f
      }
    }
    raw[y * (stride + 1)] = best
    raw.set(candidate[best], y * (stride + 1) + 1)
  }

  const data = await deflate(raw)
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header.set([8, 6, 0, 0, 0], 8) // 8 bits, RGBA, standard compression and filtering, no interlacing

  const parts = [
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', data),
    chunk('IEND', new Uint8Array(0)),
  ]
  const png = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    png.set(part, at)
    at += part.length
  }
  return png
}

/** The PNG as a data URL, which is how signatures are stored and sent. */
export async function encodePngDataUrl(rgba: Uint8ClampedArray, width: number, height: number): Promise<string> {
  const png = await encodePng(rgba, width, height)
  let binary = ''
  for (let i = 0; i < png.length; i += 0x8000) binary += String.fromCharCode(...png.subarray(i, i + 0x8000))
  return `data:image/png;base64,${btoa(binary)}`
}

function chunk(type: string, body: Uint8Array) {
  const out = new Uint8Array(12 + body.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, body.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(body, 8)
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)))
  return out
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
  const compressed = source.pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(compressed).arrayBuffer())
}
