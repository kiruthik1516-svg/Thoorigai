// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

const paintPixels = vi.hoisted(() => vi.fn())
vi.mock('@/lib/signature/browser', () => ({ paintPixels }))

import { PhotoCropper } from '@/modules/settings/components/PhotoCropper'
import { FULL_REGION, type Region } from '@/lib/signature/crop'

const picture = { rgba: new Uint8ClampedArray(4 * 4 * 4).fill(255), width: 4, height: 4 }
const handle = (name: string) => screen.getByRole('button', { name: `Crop frame, ${name}` })
const middle = () => screen.getByRole('button', { name: 'Move the crop frame' })
const lastRegion = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.calls.at(-1)![0] as Region

/** The picture is 400 x 200 on the screen; jsdom has no layout, so say so. */
function size(width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  })
}

beforeEach(() => {
  paintPixels.mockClear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('PhotoCropper', () => {
  it('paints the picture, and again when it changes', () => {
    const { rerender } = render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={() => {}} />)
    expect(paintPixels).toHaveBeenCalledTimes(1)
    expect(paintPixels.mock.calls[0][1]).toBe(picture)
    // Moving the frame does not repaint the picture.
    rerender(<PhotoCropper picture={picture} region={{ x: 0.1, y: 0.1, w: 0.5, h: 0.5 }} onChange={() => {}} />)
    expect(paintPixels).toHaveBeenCalledTimes(1)
    const other = { ...picture }
    rerender(<PhotoCropper picture={other} region={FULL_REGION} onChange={() => {}} />)
    expect(paintPixels).toHaveBeenCalledTimes(2)
  })

  it('has a named control for each of the eight handles and the middle', () => {
    render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={() => {}} />)
    for (const name of [
      'top left corner',
      'top right corner',
      'bottom left corner',
      'bottom right corner',
      'top edge',
      'bottom edge',
      'left edge',
      'right edge',
    ]) {
      expect(handle(name)).toBeInTheDocument()
    }
    expect(middle()).toBeInTheDocument()
  })

  it('puts the frame where the region says', () => {
    render(<PhotoCropper picture={picture} region={{ x: 0.1, y: 0.2, w: 0.5, h: 0.25 }} onChange={() => {}} />)
    expect(screen.getByRole('group', { name: 'Crop frame' })).toHaveStyle({
      left: '10.000%',
      top: '20.000%',
      width: '50.000%',
      height: '25.000%',
    })
  })

  describe('with the keyboard', () => {
    it('moves the edge a little, or a lot with Shift', () => {
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={onChange} />)
      fireEvent.keyDown(handle('right edge'), { key: 'ArrowLeft' })
      expect(lastRegion(onChange).w).toBeCloseTo(0.99)
      fireEvent.keyDown(handle('right edge'), { key: 'ArrowLeft', shiftKey: true })
      expect(lastRegion(onChange).w).toBeCloseTo(0.95)
    })

    it('moves the whole frame from the middle', () => {
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={{ x: 0.2, y: 0.2, w: 0.4, h: 0.4 }} onChange={onChange} />)
      fireEvent.keyDown(middle(), { key: 'ArrowDown', shiftKey: true })
      expect(lastRegion(onChange)).toMatchObject({ x: 0.2, w: 0.4, h: 0.4 })
      expect(lastRegion(onChange).y).toBeCloseTo(0.25)
    })

    it('ignores other keys, and does not scroll the page for an arrow', () => {
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={onChange} />)
      expect(fireEvent.keyDown(handle('top edge'), { key: 'Enter' })).toBe(true)
      expect(fireEvent.keyDown(handle('top edge'), { key: 'a' })).toBe(true)
      expect(onChange).not.toHaveBeenCalled()
      expect(fireEvent.keyDown(handle('top edge'), { key: 'ArrowDown' })).toBe(false) // default prevented
      expect(onChange).toHaveBeenCalledTimes(1)
    })
  })

  describe('with a pointer', () => {
    it('drags an edge by the share of the frame it travelled', () => {
      size(400, 200)
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={onChange} />)
      fireEvent.pointerDown(handle('right edge'), { clientX: 400, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(handle('right edge'), { clientX: 300, clientY: 100, pointerId: 1 })
      expect(lastRegion(onChange)).toMatchObject({ x: 0, y: 0, h: 1 })
      expect(lastRegion(onChange).w).toBeCloseTo(0.75)
    })

    it('drags a corner in both directions, and the middle moves the frame', () => {
      size(400, 200)
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={{ x: 0.1, y: 0.1, w: 0.5, h: 0.5 }} onChange={onChange} />)
      fireEvent.pointerDown(handle('bottom right corner'), { clientX: 240, clientY: 120, pointerId: 1 })
      fireEvent.pointerMove(handle('bottom right corner'), { clientX: 280, clientY: 140, pointerId: 1 })
      expect(lastRegion(onChange).w).toBeCloseTo(0.6)
      expect(lastRegion(onChange).h).toBeCloseTo(0.6)
      fireEvent.pointerUp(handle('bottom right corner'), { pointerId: 1 })

      fireEvent.pointerDown(middle(), { clientX: 100, clientY: 50, pointerId: 2 })
      fireEvent.pointerMove(middle(), { clientX: 140, clientY: 70, pointerId: 2 })
      expect(lastRegion(onChange)).toMatchObject({ w: 0.5, h: 0.5 })
      expect(lastRegion(onChange).x).toBeCloseTo(0.2)
      expect(lastRegion(onChange).y).toBeCloseTo(0.2)
    })

    it('keeps the frame inside the picture however far it is dragged', () => {
      size(400, 200)
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={onChange} />)
      fireEvent.pointerDown(handle('bottom right corner'), { clientX: 400, clientY: 200, pointerId: 1 })
      fireEvent.pointerMove(handle('bottom right corner'), { clientX: 2000, clientY: 900, pointerId: 1 })
      expect(lastRegion(onChange)).toEqual(FULL_REGION)
    })

    it('measures from where the drag began, not from the last move', () => {
      size(400, 200)
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={onChange} />)
      fireEvent.pointerDown(handle('left edge'), { clientX: 0, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(handle('left edge'), { clientX: 100, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(handle('left edge'), { clientX: 200, clientY: 100, pointerId: 1 })
      expect(lastRegion(onChange).x).toBeCloseTo(0.5)
    })

    it('stops following the pointer once it is released or cancelled', () => {
      size(400, 200)
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={onChange} />)
      fireEvent.pointerDown(handle('top edge'), { clientX: 200, clientY: 0, pointerId: 1 })
      fireEvent.pointerMove(handle('top edge'), { clientX: 200, clientY: 20, pointerId: 1 })
      expect(onChange).toHaveBeenCalledTimes(1)
      fireEvent.pointerUp(handle('top edge'), { pointerId: 1 })
      fireEvent.pointerMove(handle('top edge'), { clientX: 200, clientY: 60, pointerId: 1 })
      expect(onChange).toHaveBeenCalledTimes(1)

      fireEvent.pointerDown(handle('top edge'), { clientX: 200, clientY: 0, pointerId: 1 })
      fireEvent.pointerCancel(handle('top edge'), { pointerId: 1 })
      fireEvent.pointerMove(handle('top edge'), { clientX: 200, clientY: 60, pointerId: 1 })
      expect(onChange).toHaveBeenCalledTimes(1)
    })

    it('ignores a move that never began with a press', () => {
      size(400, 200)
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={onChange} />)
      fireEvent.pointerMove(handle('top edge'), { clientX: 200, clientY: 60, pointerId: 1 })
      expect(onChange).not.toHaveBeenCalled()
    })

    it('does nothing while the picture has no size on the screen yet', () => {
      size(0, 0)
      const onChange = vi.fn()
      render(<PhotoCropper picture={picture} region={FULL_REGION} onChange={onChange} />)
      fireEvent.pointerDown(handle('right edge'), { clientX: 400, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(handle('right edge'), { clientX: 300, clientY: 100, pointerId: 1 })
      expect(onChange).not.toHaveBeenCalled()
    })
  })
})
