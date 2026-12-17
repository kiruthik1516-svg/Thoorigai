'use client'

import { useLayoutEffect, useRef, useState } from 'react'

/** The choice that is currently picked, however the control marks it. */
const CHOSEN = "[aria-current='true'], [aria-current='page'], [aria-pressed='true'], [aria-selected='true']"

/** A link that was just clicked and is waiting for the server to confirm it as the new pick. */
const PENDING = '[data-pending]'
/** If the server never confirms (an error, a cancelled visit), the highlight returns to the real pick after this. */
const PENDING_TIMEOUT_MS = 8000

type Box = { x: number; y: number; width: number; height: number; placed: boolean; animate: boolean }

/**
 * Drop-in glide for any row of choices, in server or client components alike. Give the row the class `glide`
 * (`glide glide-solid` for a flat green instead of the gradient), put this as its first child, and mark the picked
 * choice with `aria-current`, `aria-pressed` or `aria-selected`. The choices keep no fill of their own: until this
 * has measured them, globals.css paints the picked one, then hands over to the highlight, which slides to each new pick.
 * A link that loads a new page moves the highlight the moment it is clicked, without waiting for the server's answer.
 */
export function GlideHighlight() {
  const ref = useRef<HTMLSpanElement>(null)
  const [box, setBox] = useState<Box>({ x: 0, y: 0, width: 0, height: 0, placed: false, animate: false })

  useLayoutEffect(() => {
    const host = ref.current?.parentElement
    if (!host) return

    let timer: number | undefined
    const clearPending = () => {
      window.clearTimeout(timer)
      host.querySelectorAll(PENDING).forEach((el) => el.removeAttribute('data-pending'))
    }

    const measure = () => {
      const chosen = host.querySelector<HTMLElement>(PENDING) ?? host.querySelector<HTMLElement>(CHOSEN)
      if (!chosen) {
        host.removeAttribute('data-glide-ready')
        setBox((now) => (now.placed ? { ...now, placed: false, animate: false } : now))
        return
      }
      const h = host.getBoundingClientRect()
      const c = chosen.getBoundingClientRect()
      // Measured against the row's own padding box, so a row that scrolls sideways keeps the highlight in step.
      const x = Math.round(c.left - h.left - host.clientLeft + host.scrollLeft)
      const y = Math.round(c.top - h.top - host.clientTop + host.scrollTop)
      const width = Math.round(c.width)
      const height = Math.round(c.height)
      host.setAttribute('data-glide-ready', '')
      setBox((now) =>
        now.placed && now.x === x && now.y === y && now.width === width && now.height === height
          ? now
          : { x, y, width, height, placed: true, animate: now.placed },
      )
    }

    measure()
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(host)
    // A server-rendered row changes its marks without re-rendering this component, so watch for them.
    // Once the real mark arrives the click is confirmed, so the waiting one is let go.
    const marks = new MutationObserver((records) => {
      if (records.some((r) => r.attributeName !== 'data-pending')) clearPending()
      measure()
    })
    marks.observe(host, {
      attributes: true,
      subtree: true,
      attributeFilter: ['aria-current', 'aria-pressed', 'aria-selected', 'data-pending'],
    })

    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]')
      if (!link || !host.contains(link) || !host.hasAttribute('data-glide-ready')) return
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (link.target === '_blank' || link.hasAttribute('download') || link.matches(CHOSEN)) return
      const to = new URL(link.href, window.location.href)
      if (to.origin !== window.location.origin) return
      if (to.pathname === window.location.pathname && to.search === window.location.search) return
      clearPending()
      link.setAttribute('data-pending', '')
      timer = window.setTimeout(clearPending, PENDING_TIMEOUT_MS)
    }
    host.addEventListener('click', onClick)

    return () => {
      window.clearTimeout(timer)
      host.removeEventListener('click', onClick)
      resize?.disconnect()
      marks.disconnect()
      host.removeAttribute('data-glide-ready')
    }
  }, [])

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`glide-highlight pointer-events-none absolute left-0 top-0 rounded-full motion-reduce:transition-none ${
        box.animate ? 'transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.25,1,0.5,1)]' : ''
      }`}
      style={{
        width: box.width,
        height: box.height,
        transform: `translate(${box.x}px, ${box.y}px)`,
        opacity: box.placed ? 1 : 0,
      }}
    />
  )
}
