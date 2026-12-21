import { describe, expect, it } from 'vitest'
import {
  FULL_REGION,
  MIN_REGION,
  dragRegion,
  nudgeRegion,
  regionPixels,
  sameRegion,
  turnMatrix,
  turnRegion,
  turnedSize,
  type Handle,
  type Region,
  type Turns,
} from '@/lib/signature/crop'

const near = (a: Region, b: Region) => {
  expect(a.x).toBeCloseTo(b.x, 9)
  expect(a.y).toBeCloseTo(b.y, 9)
  expect(a.w).toBeCloseTo(b.w, 9)
  expect(a.h).toBeCloseTo(b.h, 9)
}

const frame: Region = { x: 0.2, y: 0.3, w: 0.4, h: 0.3 }

describe('dragRegion', () => {
  it('moves each edge with its handle and leaves the others', () => {
    near(dragRegion(frame, 'w', 0.1, 0.5), { x: 0.3, y: 0.3, w: 0.3, h: 0.3 })
    near(dragRegion(frame, 'e', 0.1, 0.5), { x: 0.2, y: 0.3, w: 0.5, h: 0.3 })
    near(dragRegion(frame, 'n', 0.5, 0.1), { x: 0.2, y: 0.4, w: 0.4, h: 0.2 })
    near(dragRegion(frame, 's', 0.5, 0.1), { x: 0.2, y: 0.3, w: 0.4, h: 0.4 })
  })

  it('moves two edges for a corner', () => {
    near(dragRegion(frame, 'nw', 0.1, 0.05), { x: 0.3, y: 0.35, w: 0.3, h: 0.25 })
    near(dragRegion(frame, 'ne', -0.1, 0.05), { x: 0.2, y: 0.35, w: 0.3, h: 0.25 })
    near(dragRegion(frame, 'sw', 0.1, -0.05), { x: 0.3, y: 0.3, w: 0.3, h: 0.25 })
    near(dragRegion(frame, 'se', -0.1, -0.05), { x: 0.2, y: 0.3, w: 0.3, h: 0.25 })
  })

  it('moves the whole frame without changing its size', () => {
    near(dragRegion(frame, 'move', 0.1, -0.1), { x: 0.3, y: 0.2, w: 0.4, h: 0.3 })
  })

  it('keeps the frame inside the picture', () => {
    near(dragRegion(frame, 'move', 5, 5), { x: 0.6, y: 0.7, w: 0.4, h: 0.3 })
    near(dragRegion(frame, 'move', -5, -5), { x: 0, y: 0, w: 0.4, h: 0.3 })
    near(dragRegion(frame, 'nw', -5, -5), { x: 0, y: 0, w: 0.6, h: 0.6 })
    near(dragRegion(frame, 'se', 5, 5), { x: 0.2, y: 0.3, w: 0.8, h: 0.7 })
  })

  it('does not let an edge cross the opposite one, or go below the smallest frame', () => {
    const smallest = dragRegion(frame, 'e', -5, 0)
    expect(smallest.w).toBeCloseTo(MIN_REGION, 9)
    expect(smallest.x).toBeCloseTo(0.2, 9)
    const left = dragRegion(frame, 'w', 5, 0)
    expect(left.w).toBeCloseTo(MIN_REGION, 9)
    expect(left.x + left.w).toBeCloseTo(0.6, 9)
    const top = dragRegion(frame, 'n', 0, 5)
    expect(top.h).toBeCloseTo(MIN_REGION, 9)
    expect(top.y + top.h).toBeCloseTo(0.6, 9)
    const bottom = dragRegion(frame, 's', 0, -5)
    expect(bottom.h).toBeCloseTo(MIN_REGION, 9)
  })

  it('does nothing for a drag of nothing, from any handle', () => {
    for (const handle of ['move', 'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as Handle[]) {
      near(dragRegion(frame, handle, 0, 0), frame)
    }
  })

  it('never returns something outside the picture, whatever the drag', () => {
    const handles: Handle[] = ['move', 'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
    for (const handle of handles) {
      for (const dx of [-3, -0.4, 0, 0.4, 3]) {
        for (const dy of [-3, -0.4, 0, 0.4, 3]) {
          const r = dragRegion(frame, handle, dx, dy)
          expect(r.x).toBeGreaterThanOrEqual(0)
          expect(r.y).toBeGreaterThanOrEqual(0)
          expect(r.x + r.w).toBeLessThanOrEqual(1 + 1e-9)
          expect(r.y + r.h).toBeLessThanOrEqual(1 + 1e-9)
          expect(r.w).toBeGreaterThanOrEqual(MIN_REGION - 1e-9)
          expect(r.h).toBeGreaterThanOrEqual(MIN_REGION - 1e-9)
        }
      }
    }
  })
})

describe('nudgeRegion', () => {
  it('moves the edge a handle owns with the arrow keys', () => {
    near(nudgeRegion(frame, 'e', 'right', 0.01), { x: 0.2, y: 0.3, w: 0.41, h: 0.3 })
    near(nudgeRegion(frame, 'e', 'left', 0.01), { x: 0.2, y: 0.3, w: 0.39, h: 0.3 })
    near(nudgeRegion(frame, 'n', 'up', 0.01), { x: 0.2, y: 0.29, w: 0.4, h: 0.31 })
    near(nudgeRegion(frame, 'se', 'down', 0.05), { x: 0.2, y: 0.3, w: 0.4, h: 0.35 })
  })

  it('ignores an arrow that is along the edge, not across it', () => {
    near(nudgeRegion(frame, 'e', 'up', 0.05), frame)
    near(nudgeRegion(frame, 's', 'left', 0.05), frame)
  })

  it('moves the whole frame from the move handle', () => {
    near(nudgeRegion(frame, 'move', 'left', 0.05), { x: 0.15, y: 0.3, w: 0.4, h: 0.3 })
  })
})

describe('turnRegion', () => {
  it('follows the photo a quarter turn clockwise', () => {
    // The top-left corner of the photo is the top-right once turned, so a frame there is now there.
    near(turnRegion({ x: 0, y: 0, w: 0.25, h: 0.5 }), { x: 0.5, y: 0, w: 0.5, h: 0.25 })
    near(turnRegion({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }), { x: 0.4, y: 0.1, w: 0.4, h: 0.3 })
  })

  it('is the same frame after four turns, and turns back the other way with three', () => {
    near(turnRegion(frame, 4), frame)
    near(turnRegion(turnRegion(frame, 1), 3), frame)
    near(turnRegion(frame, 0), frame)
    near(turnRegion(frame, 2), { x: 0.4, y: 0.4, w: 0.4, h: 0.3 })
    near(turnRegion(frame, -1), turnRegion(frame, 3))
  })

  it('keeps the whole picture as the whole picture', () => {
    near(turnRegion(FULL_REGION), FULL_REGION)
  })
})

describe('turned pictures', () => {
  it('swaps the size for a sideways photo', () => {
    expect(turnedSize(400, 300, 0)).toEqual({ width: 400, height: 300 })
    expect(turnedSize(400, 300, 1)).toEqual({ width: 300, height: 400 })
    expect(turnedSize(400, 300, 2)).toEqual({ width: 400, height: 300 })
    expect(turnedSize(400, 300, 3)).toEqual({ width: 300, height: 400 })
  })

  it('has a canvas matrix that puts the corners where a turn puts them', () => {
    const apply = (turns: Turns, x: number, y: number) => {
      const [a, b, c, d, e, f] = turnMatrix(turns, 400, 300)
      return [a * x + c * y + e, b * x + d * y + f]
    }
    // Clockwise: top-left goes to the top-right, and the picture is now 300 wide and 400 tall.
    expect(apply(1, 0, 0)).toEqual([300, 0])
    expect(apply(1, 400, 0)).toEqual([300, 400])
    expect(apply(1, 0, 300)).toEqual([0, 0])
    expect(apply(2, 0, 0)).toEqual([400, 300])
    expect(apply(2, 400, 300)).toEqual([0, 0])
    expect(apply(3, 0, 0)).toEqual([0, 400])
    expect(apply(3, 400, 300)).toEqual([300, 0])
    expect(apply(0, 123, 45)).toEqual([123, 45])
  })

  it('agrees with turnRegion: a frame on the photo lands on the same part once turned', () => {
    // A frame over the photo's top-left quarter, in photo pixels, mapped by the matrix, is the frame turnRegion gives.
    const [a, b, c, d, e, f] = turnMatrix(1, 400, 300)
    const corner = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f]
    const [x1, y1] = corner(0, 0)
    const [x2, y2] = corner(200, 150)
    const turned = turnRegion({ x: 0, y: 0, w: 0.5, h: 0.5 })
    expect(Math.min(x1, x2) / 300).toBeCloseTo(turned.x, 9)
    expect(Math.min(y1, y2) / 400).toBeCloseTo(turned.y, 9)
    expect(Math.abs(x2 - x1) / 300).toBeCloseTo(turned.w, 9)
    expect(Math.abs(y2 - y1) / 400).toBeCloseTo(turned.h, 9)
  })
})

describe('regionPixels and sameRegion', () => {
  it('scales a region to pixels', () => {
    expect(regionPixels({ x: 0.25, y: 0.5, w: 0.5, h: 0.25 }, 800, 400)).toEqual({
      x: 200,
      y: 200,
      width: 400,
      height: 100,
    })
  })

  it('compares regions', () => {
    expect(sameRegion(frame, { ...frame })).toBe(true)
    expect(sameRegion(frame, { ...frame, w: 0.41 })).toBe(false)
  })
})
