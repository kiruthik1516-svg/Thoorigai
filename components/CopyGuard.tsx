'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { isCopyProtected } from '@/lib/copy-guard'

/** Where copying always works: form fields, and anything marked as meant to be copied. */
const COPYABLE = 'input, textarea, [contenteditable="true"], [data-allow-copy]'

/**
 * Stops casual copying of records: text on protected screens cannot be selected or copied. This is a
 * deterrent only. Who can see a record at all is decided by the user's role on the server.
 */
export function CopyGuard() {
  const pathname = usePathname()

  useEffect(() => {
    document.body.toggleAttribute('data-no-copy', isCopyProtected(pathname))
    return () => document.body.removeAttribute('data-no-copy')
  }, [pathname])

  useEffect(() => {
    const block = (event: Event) => {
      const node = event.target
      const element = node instanceof Element ? node : node instanceof Node ? node.parentElement : null
      if (!element || element.closest(COPYABLE) || !element.closest('[data-no-copy]')) return
      event.preventDefault()
    }
    document.addEventListener('copy', block)
    document.addEventListener('cut', block)
    return () => {
      document.removeEventListener('copy', block)
      document.removeEventListener('cut', block)
    }
  }, [])

  return null
}
