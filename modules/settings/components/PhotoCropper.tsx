'use client'

import { useEffect, useRef } from 'react'
import { dragRegion, nudgeRegion, type Direction, type Handle, type Region } from '@/lib/signature/crop'
import { paintPixels, type Pixels } from '@/lib/signature/browser'

const HANDLES: { handle: Exclude<Handle, 'move'>; label: string; place: string; mark: string }[] = [
  {
    handle: 'nw',
    label: 'top left corner',
    place: '-left-3.5 -top-3.5 h-7 w-7 cursor-nwse-resize',
    mark: 'h-3 w-3 rounded-full',
  },
  {
    handle: 'ne',
    label: 'top right corner',
    place: '-right-3.5 -top-3.5 h-7 w-7 cursor-nesw-resize',
    mark: 'h-3 w-3 rounded-full',
  },
  {
    handle: 'sw',
    label: 'bottom left corner',
    place: '-bottom-3.5 -left-3.5 h-7 w-7 cursor-nesw-resize',
    mark: 'h-3 w-3 rounded-full',
  },
  {
    handle: 'se',
    label: 'bottom right corner',
    place: '-bottom-3.5 -right-3.5 h-7 w-7 cursor-nwse-resize',
    mark: 'h-3 w-3 rounded-full',
  },
  {
    handle: 'n',
    label: 'top edge',
    place: 'left-4 right-4 -top-3 h-6 cursor-ns-resize',
    mark: 'h-1.5 w-8 rounded-full',
  },
  {
    handle: 's',
    label: 'bottom edge',
    place: 'left-4 right-4 -bottom-3 h-6 cursor-ns-resize',
    mark: 'h-1.5 w-8 rounded-full',
  },
  {
    handle: 'w',
    label: 'left edge',
    place: 'top-4 bottom-4 -left-3 w-6 cursor-ew-resize',
    mark: 'h-8 w-1.5 rounded-full',
  },
  {
    handle: 'e',
    label: 'right edge',
    place: 'top-4 bottom-4 -right-3 w-6 cursor-ew-resize',
    mark: 'h-8 w-1.5 rounded-full',
  },
]

const KEYS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
}

type Drag = { handle: Handle; start: Region; x: number; y: number; width: number; height: number }

/**
 * The photo with a frame on it: drag a corner or an edge to choose the part that holds the signature, or the middle
 * to move the frame. A handle also answers the arrow keys (Shift for bigger steps), so it works without a pointer.
 * The frame is a region in fractions of the picture shown (see lib/signature/crop.ts).
 */
export function PhotoCropper({
  picture,
  region,
  onChange,
}: {
  picture: Pixels
  region: Region
  onChange: (region: Region) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)

  useEffect(() => {
    if (canvas.current) paintPixels(canvas.current, picture)
  }, [picture])

  const begin = (handle: Handle) => (event: React.PointerEvent<HTMLElement>) => {
    const box = frame.current?.getBoundingClientRect()
    if (!box || !box.width || !box.height) return
    drag.current = {
      handle,
      start: region,
      x: event.clientX,
      y: event.clientY,
      width: box.width,
      height: box.height,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
  }
  const move = (event: React.PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d) return
    onChange(dragRegion(d.start, d.handle, (event.clientX - d.x) / d.width, (event.clientY - d.y) / d.height))
  }
  const end = (event: React.PointerEvent<HTMLElement>) => {
    if (!drag.current) return
    drag.current = null
    event.currentTarget.releasePointerCapture?.(event.pointerId)
  }
  const press = (handle: Handle) => (event: React.KeyboardEvent<HTMLElement>) => {
    const direction = KEYS[event.key]
    if (!direction) return
    event.preventDefault()
    onChange(nudgeRegion(region, handle, direction, event.shiftKey ? 0.05 : 0.01))
  }
  const grab = (handle: Handle) => ({
    onPointerDown: begin(handle),
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown: press(handle),
  })

  const percent = (v: number) => `${(v * 100).toFixed(3)}%`

  return (
    // Room round the photo so the handles on its edge are not cut off.
    <div className="inline-block max-w-full p-3.5">
      <div ref={frame} className="relative inline-block max-w-full select-none align-top leading-none">
        <canvas ref={canvas} className="block h-auto max-h-72 w-auto max-w-full rounded-sm" aria-hidden="true" />

        {/* What is left out is dimmed. */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-sm" aria-hidden="true">
          <div
            className="absolute shadow-[0_0_0_9999px_rgba(15,23,42,0.55)]"
            style={{
              left: percent(region.x),
              top: percent(region.y),
              width: percent(region.w),
              height: percent(region.h),
            }}
          />
        </div>

        <div
          role="group"
          aria-label="Crop frame"
          className="absolute border-2 border-white outline outline-1 outline-slate-900/40"
          style={{
            left: percent(region.x),
            top: percent(region.y),
            width: percent(region.w),
            height: percent(region.h),
          }}
        >
          <button
            type="button"
            aria-label="Move the crop frame"
            className="absolute inset-0 cursor-move touch-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--g1)]"
            {...grab('move')}
          />
          {HANDLES.map((item) => (
            <button
              key={item.handle}
              type="button"
              aria-label={`Crop frame, ${item.label}`}
              className={`absolute flex touch-none items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--g1)] ${item.place}`}
              {...grab(item.handle)}
            >
              <span className={`block bg-white shadow-[0_0_0_1.5px_rgba(15,23,42,0.6)] ${item.mark}`} />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
