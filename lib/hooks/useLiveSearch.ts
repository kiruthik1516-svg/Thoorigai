'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/** How long typing pauses before the server is asked, so a fast typist does not send a request per key. */
export const LIVE_SEARCH_DELAY_MS = 250

/**
 * A search box for a list the server filters: it searches as the user types.
 *
 * `applied` is the term the list on screen was loaded with. `apply` loads the list for a new term and
 * is told the term it replaces.
 */
export function useLiveSearch(applied: string, apply: (term: string, previous: string) => void) {
  const [value, setValue] = useState(applied)
  const latestApply = useRef(apply)
  // The term last asked for, and the asked-for terms whose results have not arrived yet.
  const sent = useRef(applied)
  const pending = useRef<string[]>([])

  useEffect(() => {
    latestApply.current = apply
  })

  const mark = useCallback((term: string) => {
    const previous = sent.current
    if (term !== previous) pending.current.push(term)
    sent.current = term
    return previous
  }, [])

  // Results for the user's own typing leave the box alone. A search changed from outside it (Back,
  // Reset, a link) is shown in the box.
  useEffect(() => {
    const index = pending.current.indexOf(applied)
    if (index !== -1) {
      pending.current.splice(0, index + 1)
      return
    }
    pending.current = []
    sent.current = applied
    setValue(applied)
  }, [applied])

  useEffect(() => {
    const term = value.trim()
    if (term === sent.current) return
    const timer = setTimeout(() => {
      if (term !== sent.current) latestApply.current(term, mark(term))
    }, LIVE_SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [value, mark])

  /** Search now, without waiting for the pause (Enter, or the clear button). */
  const submit = useCallback(
    (next: string) => {
      setValue(next)
      const term = next.trim()
      latestApply.current(term, mark(term))
    },
    [mark],
  )

  /** Set the box when the caller loads the list itself (a filter form, "clear all"). */
  const settle = useCallback(
    (next: string) => {
      setValue(next)
      mark(next.trim())
    },
    [mark],
  )

  return { value, setValue, submit, settle }
}
