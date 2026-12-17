'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'

export type SlidingPill = { x: number; y: number; width: number; height: number; measured: boolean; animate: boolean }

/**
 * For a segmented control or tab list whose chosen button has `aria-pressed="true"` or `aria-selected="true"`: measures that button so one highlight
 * can glide to it instead of each button switching its own background. The container must be `position: relative`.
 * Nothing glides on the first measurement; `measured` stays false until then, so the buttons can paint their own
 * highlight on the server render and the first frame.
 */
export function useSlidingPill<T extends HTMLElement>(value: string) {
  const ref = useRef<T>(null)
  const [pill, setPill] = useState<SlidingPill>({ x: 0, y: 0, width: 0, height: 0, measured: false, animate: false })

  const measure = useCallback(() => {
    const active = ref.current?.querySelector<HTMLElement>('[aria-pressed="true"], [aria-selected="true"]')
    // Nothing chosen (a custom date range, say): hide the highlight until something is.
    if (!active) {
      setPill((now) => (now.measured ? { ...now, measured: false, animate: false } : now))
      return
    }
    const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = active
    setPill((now) =>
      now.measured && now.x === x && now.y === y && now.width === width && now.height === height
        ? now
        : { x, y, width, height, measured: true, animate: now.measured },
    )
  }, [])

  useLayoutEffect(() => {
    measure()
  }, [measure, value])

  // Labels hide on small screens and fonts load late, so measure again when the control changes size.
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [measure])

  return { ref, pill }
}

/** Style for the highlight element behind the buttons. */
export function pillStyle(pill: SlidingPill): React.CSSProperties {
  return {
    width: pill.width,
    height: pill.height,
    transform: `translate(${pill.x}px, ${pill.y}px)`,
    opacity: pill.measured ? 1 : 0,
  }
}

/** The highlight's classes; it glides only after the first measurement, and not at all for reduced motion. */
export function pillClass(pill: SlidingPill, gradient = false): string {
  const fill = gradient ? 'bg-[linear-gradient(135deg,var(--g1),var(--g1b))] shadow-md' : 'bg-[var(--g1)] shadow-xs'
  return `pointer-events-none absolute left-0 top-0 rounded-full ${fill} motion-reduce:transition-none ${
    pill.animate ? 'transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.25,1,0.5,1)]' : ''
  }`
}
