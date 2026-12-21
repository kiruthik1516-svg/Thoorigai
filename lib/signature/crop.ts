/**
 * Choosing the part of a photo that holds the signature: the crop frame the person drags, and turning a sideways
 * photo upright. Pure geometry, so it is tested without a browser; reading the pixels is in ./browser.ts.
 *
 * A region is in fractions of the picture as it is turned (0 to 1 across and down), so it means the same thing at
 * any size: the small preview that is dragged on and the full-size photo it is cut from.
 */

export interface Region {
  x: number
  y: number
  w: number
  h: number
}

/** How many quarter turns clockwise the photo is turned. */
export type Turns = 0 | 1 | 2 | 3

export type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export type Direction = 'left' | 'right' | 'up' | 'down'

export const FULL_REGION: Region = { x: 0, y: 0, w: 1, h: 1 }

/** The smallest frame, as a fraction of the picture each way: small enough to isolate a signature, big enough to grab. */
export const MIN_REGION = 0.06

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** The frame moved by a handle's drag of (dx, dy) picture fractions, kept inside the picture and above the minimum. */
export function dragRegion(start: Region, handle: Handle, dx: number, dy: number, min = MIN_REGION): Region {
  if (handle === 'move') {
    return { ...start, x: clamp(start.x + dx, 0, 1 - start.w), y: clamp(start.y + dy, 0, 1 - start.h) }
  }
  let left = start.x
  let top = start.y
  let right = start.x + start.w
  let bottom = start.y + start.h
  if (handle.includes('w')) left = clamp(start.x + dx, 0, right - min)
  if (handle.includes('e')) right = clamp(right + dx, left + min, 1)
  if (handle.includes('n')) top = clamp(start.y + dy, 0, bottom - min)
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + min, 1)
  return { x: left, y: top, w: right - left, h: bottom - top }
}

/** The frame after an arrow key on a handle: the edges that handle owns move by `step`. */
export function nudgeRegion(region: Region, handle: Handle, direction: Direction, step: number): Region {
  const dx = direction === 'left' ? -step : direction === 'right' ? step : 0
  const dy = direction === 'up' ? -step : direction === 'down' ? step : 0
  return dragRegion(region, handle, dx, dy)
}

/** The same frame after the photo is turned a quarter turn clockwise (so it stays on the same part of the photo). */
export function turnRegion(region: Region, times = 1): Region {
  let r = region
  for (let i = 0; i < ((times % 4) + 4) % 4; i++) r = { x: 1 - (r.y + r.h), y: r.x, w: r.h, h: r.w }
  return r
}

/** The size of a picture once it is turned. */
export function turnedSize(width: number, height: number, turns: Turns): { width: number; height: number } {
  return turns % 2 === 1 ? { width: height, height: width } : { width, height }
}

/**
 * The canvas matrix [a, b, c, d, e, f] that carries a (width x height) picture to where it lies once turned: a point
 * (x, y) goes to (a*x + c*y + e, b*x + d*y + f).
 */
export function turnMatrix(
  turns: Turns,
  width: number,
  height: number,
): [number, number, number, number, number, number] {
  switch (turns) {
    case 1:
      return [0, 1, -1, 0, height, 0]
    case 2:
      return [-1, 0, 0, -1, width, height]
    case 3:
      return [0, -1, 1, 0, 0, width]
    default:
      return [1, 0, 0, 1, 0, 0]
  }
}

/** A region in the pixels of a turned picture that is `width` x `height`. */
export function regionPixels(region: Region, width: number, height: number) {
  return { x: region.x * width, y: region.y * height, width: region.w * width, height: region.h * height }
}

export function sameRegion(a: Region, b: Region) {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
}
