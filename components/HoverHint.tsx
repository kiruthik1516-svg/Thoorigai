'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const DELAY_MS = 200
const GAP = 8

type Hint = { text: string; anchor: DOMRect }

/**
 * Draws every `title` hint in the theme's own style. The browser's built-in box cannot be styled, so
 * the attribute is set aside while the pointer is over the element and put back when it leaves.
 */
export function HoverHint() {
  const [hint, setHint] = useState<Hint | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let target: Element | null = null
    let text = ''
    let timer: number | undefined

    const hide = () => {
      window.clearTimeout(timer)
      setHint(null)
    }
    const release = () => {
      hide()
      // A title that reappeared while hovering is newer than the one set aside.
      if (target && !target.hasAttribute('title')) target.setAttribute('title', text)
      target = null
    }
    const over = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !(event.target instanceof Element)) return
      const next = event.target.closest('[title]')
      if (target?.contains(event.target) && (!next || next.contains(target))) return
      release()
      const title = next?.getAttribute('title')
      if (!next || !title || next.tagName === 'IFRAME') return
      target = next
      text = title
      next.removeAttribute('title')
      timer = window.setTimeout(() => setHint({ text: title, anchor: next.getBoundingClientRect() }), DELAY_MS)
    }
    const out = (event: PointerEvent) => {
      if (!target) return
      if (event.relatedTarget instanceof Node && target.contains(event.relatedTarget)) return
      release()
    }

    document.addEventListener('pointerover', over)
    document.addEventListener('pointerout', out)
    // A click, a key or a scroll dismisses the hint without bringing the browser's own box back.
    document.addEventListener('pointerdown', hide)
    document.addEventListener('keydown', hide)
    document.addEventListener('scroll', hide, true)
    return () => {
      release()
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointerout', out)
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('keydown', hide)
      document.removeEventListener('scroll', hide, true)
    }
  }, [])

  // Centred under the element, kept inside the window, and above it when there is no room below.
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box || !hint) return
    const { width, height } = box.getBoundingClientRect()
    const centred = hint.anchor.left + hint.anchor.width / 2 - width / 2
    const below = hint.anchor.bottom + GAP
    box.style.left = `${Math.max(GAP, Math.min(centred, window.innerWidth - width - GAP))}px`
    box.style.top = `${below + height > window.innerHeight - GAP ? hint.anchor.top - height - GAP : below}px`
    box.style.visibility = 'visible'
  }, [hint])

  if (!hint) return null
  return (
    <div
      ref={boxRef}
      role="tooltip"
      className="pointer-events-none fixed z-[1000] w-max max-w-[18rem] rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] shadow-lg"
      style={{ left: 0, top: 0, visibility: 'hidden' }}
    >
      {hint.text}
    </div>
  )
}
