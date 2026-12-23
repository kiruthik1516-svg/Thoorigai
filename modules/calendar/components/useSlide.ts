'use client'

import { useEffect, type RefObject } from 'react'

/** Which way the calendar just moved, and a number that changes every time so the same direction can play again. */
export type Slide = { dir: 'next' | 'prev'; id: number }

const CLASSES = ['cal-slide-next', 'cal-slide-prev']

/**
 * Plays the slide-in (see calendar.css) on an element each time `slide` changes. The element stays mounted, so its
 * measuring and focus are untouched: the class comes off, the browser is made to notice, and it goes on again.
 */
export function useSlide(ref: RefObject<HTMLElement | null>, slide: Slide | null | undefined) {
  useEffect(() => {
    const element = ref.current
    if (!element || !slide) return
    element.classList.remove(...CLASSES)
    void element.offsetWidth // reading the layout makes the browser see the class come off before it goes on
    element.classList.add(`cal-slide-${slide.dir}`)
    const done = () => element.classList.remove(...CLASSES)
    element.addEventListener('animationend', done, { once: true })
    return () => element.removeEventListener('animationend', done)
  }, [ref, slide])
}
