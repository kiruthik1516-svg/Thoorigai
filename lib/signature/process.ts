/**
 * Turns a photo or scan of a signature on paper into a clean transparent signature: the paper's lighting is evened
 * out, the ink is found, specks and page edges are dropped, the picture is cropped to the ink and shrunk to the size
 * a document needs. Pure functions over RGBA pixels, so they run in the browser (the photo never leaves it) and in
 * tests. Reading the picture and writing the PNG are in ./browser.ts.
 */

export type InkColor = 'original' | 'blue-black' | 'black'

export interface SignatureOptions {
  /** 0 to 1, default 0.5. Higher picks up fainter ink (and more paper marks); lower keeps only the darkest. */
  sensitivity?: number
  /** 0 to 1, default 0. Thickens faint strokes. */
  boldness?: number
  /** The colour of the ink on the result. 'original' keeps the pen's colour. */
  ink?: InkColor
  maxWidth?: number
  maxHeight?: number
}

/** Things worth telling the person before they save. */
export type SignatureWarning = 'no-ink' | 'faint' | 'cut-off' | 'small' | 'busy'

export interface SignatureResult {
  rgba: Uint8ClampedArray
  width: number
  height: number
  warnings: SignatureWarning[]
  /** The width of the ink in the pixels of the picture that was processed (before the final shrink). */
  inkWidth: number
}

/** The biggest a saved signature is. The largest place it prints is about a third of this wide. */
export const MAX_SIGNATURE_WIDTH = 600
export const MAX_SIGNATURE_HEIGHT = 200
/** Below this the ink is too few pixels to print sharply. */
export const MIN_INK_WIDTH = 150
/** A picture is shrunk to fit this before it is processed: it keeps memory small and is plenty for a signature. */
export const WORKING_SIZE = 1600

const INK_RGB: Record<Exclude<InkColor, 'original'>, [number, number, number]> = {
  'blue-black': [22, 36, 100],
  black: [17, 24, 39],
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v))

function smoothstep(lo: number, hi: number, v: number) {
  if (hi <= lo) return v >= hi ? 1 : 0
  const t = clamp01((v - lo) / (hi - lo))
  return t * t * (3 - 2 * t)
}

/** The size that fits a picture within `max` on its longest side, never bigger than it is. */
export function fitSize(width: number, height: number, max = WORKING_SIZE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

function luminance(rgba: ArrayLike<number>, pixels: number) {
  const lum = new Float32Array(pixels)
  for (let i = 0; i < pixels; i++) {
    const o = i * 4
    const a = rgba[o + 3] / 255 // a transparent picture is read as ink on white paper
    const r = rgba[o] * a + 255 * (1 - a)
    const g = rgba[o + 1] * a + 255 * (1 - a)
    const b = rgba[o + 2] * a + 255 * (1 - a)
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b
  }
  return lum
}

function binAtFraction(hist: Uint32Array, total: number, fraction: number) {
  const target = total * fraction
  let acc = 0
  for (let i = 0; i < hist.length; i++) {
    acc += hist[i]
    if (acc >= target) return i
  }
  return hist.length - 1
}

/**
 * How bright the blank paper is at every pixel. The paper's brightness is read in blocks (a high percentile, so ink
 * does not pull it down), then spread outward and smoothed, so a shadow or an uneven light is part of the map and
 * is not mistaken for ink.
 */
function paperMap(lum: Float32Array, width: number, height: number) {
  const block = Math.max(12, Math.round(Math.min(width, height) / 28))
  const gx = Math.ceil(width / block)
  const gy = Math.ceil(height / block)
  const grid = new Float32Array(gx * gy)
  const hist = new Uint32Array(256)
  const everything = new Uint32Array(256)

  for (let by = 0; by < gy; by++) {
    for (let bx = 0; bx < gx; bx++) {
      hist.fill(0)
      let count = 0
      for (let y = by * block; y < Math.min(height, (by + 1) * block); y++) {
        for (let x = bx * block; x < Math.min(width, (bx + 1) * block); x++) {
          const v = Math.min(255, lum[y * width + x] | 0)
          hist[v]++
          everything[v]++
          count++
        }
      }
      grid[by * gx + bx] = binAtFraction(hist, count, 0.9)
    }
  }

  // Ink covers part of a block, but the paper beside it is still paper: take the brightest of the neighbours.
  const spread = new Float32Array(grid.length)
  for (let by = 0; by < gy; by++) {
    for (let bx = 0; bx < gx; bx++) {
      let best = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const y = by + dy
          const x = bx + dx
          if (y >= 0 && y < gy && x >= 0 && x < gx) best = Math.max(best, grid[y * gx + x])
        }
      }
      spread[by * gx + bx] = best
    }
  }
  const smooth = new Float32Array(grid.length)
  for (let by = 0; by < gy; by++) {
    for (let bx = 0; bx < gx; bx++) {
      let sum = 0
      let n = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const y = by + dy
          const x = bx + dx
          if (y >= 0 && y < gy && x >= 0 && x < gx) {
            sum += spread[y * gx + x]
            n++
          }
        }
      }
      smooth[by * gx + bx] = sum / n
    }
  }

  // A picture that is all ink has no paper to read: never believe the paper is much darker than the page overall.
  const bright = binAtFraction(everything, width * height, 0.95)
  const floor = Math.max(8, bright * 0.5)
  for (let i = 0; i < smooth.length; i++) smooth[i] = Math.max(smooth[i], floor)

  const map = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    const fy = Math.min(gy - 1, Math.max(0, (y + 0.5) / block - 0.5))
    const y0 = Math.floor(fy)
    const y1 = Math.min(gy - 1, y0 + 1)
    const ty = fy - y0
    for (let x = 0; x < width; x++) {
      const fx = Math.min(gx - 1, Math.max(0, (x + 0.5) / block - 0.5))
      const x0 = Math.floor(fx)
      const x1 = Math.min(gx - 1, x0 + 1)
      const tx = fx - x0
      const top = smooth[y0 * gx + x0] * (1 - tx) + smooth[y0 * gx + x1] * tx
      const bottom = smooth[y1 * gx + x0] * (1 - tx) + smooth[y1 * gx + x1] * tx
      map[y * width + x] = top * (1 - ty) + bottom * ty
    }
  }
  return map
}

/**
 * The cut-off between paper and ink that best separates two groups of values in 0..1 (Otsu's method). When several
 * cut-offs are equally good (a gap between clean paper and clean ink) it returns the middle of them.
 */
function otsu(hist: Uint32Array, total: number) {
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumBelow = 0
  let below = 0
  let best = -1
  let first = 0
  let last = 0
  for (let i = 0; i < 256; i++) {
    below += hist[i]
    if (below === 0) continue
    const above = total - below
    if (above === 0) break
    sumBelow += i * hist[i]
    const meanBelow = sumBelow / below
    const meanAbove = (sum - sumBelow) / above
    const between = below * above * (meanBelow - meanAbove) ** 2
    if (between > best * (1 + 1e-9)) {
      best = between
      first = i
      last = i
    } else if (between >= best * (1 - 1e-9)) {
      last = i
    }
  }
  return ((first + last) / 2 + 1) / 256
}

interface Component {
  area: number
  minX: number
  minY: number
  maxX: number
  maxY: number
  touchesEdge: boolean
}

/** Groups the ink pixels into separate marks (a pixel touching another, even diagonally, is the same mark). */
function findMarks(mask: Uint8Array, width: number, height: number) {
  const labels = new Int32Array(width * height)
  const stack = new Int32Array(width * height)
  const marks: Component[] = []
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start]) continue
    const id = marks.length + 1
    const mark: Component = { area: 0, minX: width, minY: height, maxX: 0, maxY: 0, touchesEdge: false }
    let top = 0
    stack[top++] = start
    labels[start] = id
    while (top > 0) {
      const p = stack[--top]
      const x = p % width
      const y = (p - x) / width
      mark.area++
      if (x < mark.minX) mark.minX = x
      if (x > mark.maxX) mark.maxX = x
      if (y < mark.minY) mark.minY = y
      if (y > mark.maxY) mark.maxY = y
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) mark.touchesEdge = true
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
          const q = ny * width + nx
          if (mask[q] && !labels[q]) {
            labels[q] = id
            stack[top++] = q
          }
        }
      }
    }
    marks.push(mark)
  }
  return { labels, marks }
}

/** Shrinks RGBA with a box average that weighs each pixel by its opacity, so edges stay clean. */
function shrink(rgba: Uint8ClampedArray, width: number, height: number, outW: number, outH: number) {
  const out = new Uint8ClampedArray(outW * outH * 4)
  const sx = width / outW
  const sy = height / outH
  for (let y = 0; y < outH; y++) {
    const y0 = Math.floor(y * sy)
    const y1 = Math.max(y0 + 1, Math.min(height, Math.ceil((y + 1) * sy)))
    for (let x = 0; x < outW; x++) {
      const x0 = Math.floor(x * sx)
      const x1 = Math.max(x0 + 1, Math.min(width, Math.ceil((x + 1) * sx)))
      let a = 0
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const o = (yy * width + xx) * 4
          const w = rgba[o + 3]
          a += w
          r += rgba[o] * w
          g += rgba[o + 1] * w
          b += rgba[o + 2] * w
          n++
        }
      }
      const o = (y * outW + x) * 4
      if (a > 0) {
        out[o] = r / a
        out[o + 1] = g / a
        out[o + 2] = b / a
      }
      out[o + 3] = a / n
    }
  }
  return out
}

const EMPTY: SignatureResult = {
  rgba: new Uint8ClampedArray(4),
  width: 1,
  height: 1,
  warnings: ['no-ink'],
  inkWidth: 0,
}

export function processSignature(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  options: SignatureOptions = {},
): SignatureResult {
  const pixels = width * height
  if (width < 1 || height < 1 || rgba.length < pixels * 4) return { ...EMPTY, rgba: new Uint8ClampedArray(4) }
  const sensitivity = clamp01(options.sensitivity ?? 0.5)
  const boldness = clamp01(options.boldness ?? 0)
  const ink = options.ink ?? 'original'
  const maxWidth = options.maxWidth ?? MAX_SIGNATURE_WIDTH
  const maxHeight = options.maxHeight ?? MAX_SIGNATURE_HEIGHT

  // 1. How dark each pixel is against the paper next to it (0 = paper, 1 = black).
  const lum = luminance(rgba, pixels)
  const paper = paperMap(lum, width, height)
  const strength = new Float32Array(pixels)
  const strengthHist = new Uint32Array(256)
  for (let i = 0; i < pixels; i++) {
    const s = clamp01(1 - lum[i] / paper[i])
    strength[i] = s
    strengthHist[Math.min(255, (s * 256) | 0)]++
  }

  // 2. Where the ink is: the cut-off that splits paper from ink, nudged by the sensitivity, with soft edges.
  // The cut-off is kept a little below the best split, so thin and soft strokes are not lost; the floor keeps camera
  // noise out. The sensitivity moves both: up to half as strict, or twice as strict.
  const strictness = 2 ** ((0.5 - sensitivity) * 2)
  const cut = Math.min(
    0.8,
    Math.max(0.03, Math.min(0.65, Math.max(0.06, otsu(strengthHist, pixels) * 0.6)) * strictness),
  )
  const alpha = new Float32Array(pixels)
  const mask = new Uint8Array(pixels)
  const exponent = 1 / (1 + boldness * 1.5)
  for (let i = 0; i < pixels; i++) {
    const a = smoothstep(cut * 0.5, cut * 1.2, strength[i]) ** exponent
    alpha[i] = a
    if (a > 0.5) mask[i] = 1
  }

  // 3. Drop what is not signature: marks along the edge of the page, and dust far from the signature.
  const { labels, marks } = findMarks(mask, width, height)
  const dropped = new Uint8Array(marks.length + 1)
  marks.forEach((m, index) => {
    const w = m.maxX - m.minX + 1
    const h = m.maxY - m.minY + 1
    const edgeLine = m.touchesEdge && ((w > 0.9 * width && h < 0.15 * height) || (h > 0.9 * height && w < 0.15 * width))
    if (edgeLine) dropped[index + 1] = 1
  })
  let kept = marks.filter((_, index) => !dropped[index + 1])
  const keptArea = kept.reduce((sum, m) => sum + m.area, 0)
  const core = kept.filter((m) => m.area >= Math.max(12, keptArea * 0.02))
  if (core.length > 0) {
    const left = Math.min(...core.map((m) => m.minX))
    const top = Math.min(...core.map((m) => m.minY))
    const right = Math.max(...core.map((m) => m.maxX))
    const bottom = Math.max(...core.map((m) => m.maxY))
    const gap = 0.1 * Math.max(right - left, bottom - top) + 6
    marks.forEach((m, index) => {
      if (dropped[index + 1]) return
      const near = m.maxX >= left - gap && m.minX <= right + gap && m.maxY >= top - gap && m.minY <= bottom + gap
      if (!near) dropped[index + 1] = 1
    })
    kept = marks.filter((_, index) => !dropped[index + 1])
  }

  // The soft edge of a mark belongs to it: remove it with the mark, and clear faint haze that belongs to none.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (alpha[i] <= 0.01) continue
      let id = labels[i]
      if (!id) {
        for (let dy = -2; dy <= 2 && !id; dy++) {
          for (let dx = -2; dx <= 2 && !id; dx++) {
            const nx = x + dx
            const ny = y + dy
            if (nx >= 0 && ny >= 0 && nx < width && ny < height) id = labels[ny * width + nx]
          }
        }
      }
      if (!id || dropped[id]) alpha[i] = 0
    }
  }

  const inkArea = kept.reduce((sum, m) => sum + m.area, 0)
  if (kept.length === 0 || inkArea < Math.max(30, pixels * 0.0003)) {
    return { ...EMPTY, rgba: new Uint8ClampedArray(4) }
  }

  // 4. Crop to the ink, with a little room around it.
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] > 0.08) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const inkWidth = maxX - minX + 1
  const inkHeight = maxY - minY + 1
  // The room is kept even where the picture ends close to the ink (a tight frame): it is transparent there. So the
  // result does not depend on how loosely the signature was framed.
  const pad = Math.max(4, Math.round(0.04 * Math.max(inkWidth, inkHeight)))
  const left = minX - pad
  const top = minY - pad
  const cropW = maxX + pad + 1 - left
  const cropH = maxY + pad + 1 - top

  // 5. The ink's colour. The paper's own tint and shadow are divided out; a pixel is then paper blended with ink,
  //    and the blend is undone to get the ink alone. Faint edge pixels borrow the average ink colour.
  let inkR = 0
  let inkG = 0
  let inkB = 0
  let inkN = 0
  const normal = (o: number, i: number, c: number) => Math.min(255, (rgba[o + c] * 255) / paper[i])
  const pure = new Uint8ClampedArray(cropW * cropH * 4)
  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      const p = (y * cropW + x) * 4
      const px = left + x
      const py = top + y
      if (px < 0 || py < 0 || px >= width || py >= height) continue // beyond the picture: stays transparent
      const i = py * width + px
      const o = i * 4
      const a = alpha[i]
      if (a > 0.01) {
        pure[p] = clampByte((normal(o, i, 0) - (1 - a) * 255) / a)
        pure[p + 1] = clampByte((normal(o, i, 1) - (1 - a) * 255) / a)
        pure[p + 2] = clampByte((normal(o, i, 2) - (1 - a) * 255) / a)
        if (a > 0.8) {
          inkR += pure[p]
          inkG += pure[p + 1]
          inkB += pure[p + 2]
          inkN++
        }
      }
      pure[p + 3] = clampByte(a * 255)
    }
  }
  const average: [number, number, number] =
    inkN > 0 ? [inkR / inkN, inkG / inkN, inkB / inkN] : [INK_RGB.black[0], INK_RGB.black[1], INK_RGB.black[2]]
  const colour = ink === 'original' ? undefined : INK_RGB[ink]
  for (let p = 0; p < pure.length; p += 4) {
    const a = pure[p + 3] / 255
    if (colour) {
      pure[p] = colour[0]
      pure[p + 1] = colour[1]
      pure[p + 2] = colour[2]
    } else if (a < 0.35) {
      const mix = a / 0.35
      pure[p] = clampByte(pure[p] * mix + average[0] * (1 - mix))
      pure[p + 1] = clampByte(pure[p + 1] * mix + average[1] * (1 - mix))
      pure[p + 2] = clampByte(pure[p + 2] * mix + average[2] * (1 - mix))
    }
  }

  // 6. Shrink to the size a document needs (never enlarge).
  const scale = Math.min(1, maxWidth / cropW, maxHeight / cropH)
  const outW = Math.max(1, Math.round(cropW * scale))
  const outH = Math.max(1, Math.round(cropH * scale))
  const out = scale < 1 ? shrink(pure, cropW, cropH, outW, outH) : pure

  // 7. What to tell the person.
  const warnings: SignatureWarning[] = []
  const strong: number[] = []
  for (let i = 0; i < pixels; i++) if (alpha[i] > 0.5) strong.push(strength[i])
  strong.sort((a, b) => a - b)
  if (strong.length > 0 && strong[Math.floor(strong.length * 0.95)] < 0.25) warnings.push('faint')
  if (kept.some((m) => m.touchesEdge)) warnings.push('cut-off')
  if (inkWidth < MIN_INK_WIDTH) warnings.push('small')
  if (kept.length > 60 || inkArea / (cropW * cropH) > 0.4) warnings.push('busy')

  return { rgba: out, width: outW, height: outH, warnings, inkWidth }
}
