import { useEffect, useMemo, useState } from 'react'
import type { SignedDocument, Signatory } from '@/lib/signatories'

/**
 * Every signature on file, of any document. Empty while loading, or if it cannot be loaded: the line stays blank.
 * Pass `enabled: false` for a viewer who may not read signatures (staff), so no request is made for them.
 */
export function useAllSignatories(enabled = true): Signatory[] {
  const [signatories, setSignatories] = useState<Signatory[]>([])

  useEffect(() => {
    if (!enabled) return
    let current = true
    fetch('/api/signatures')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: Signatory[] } | null) => {
        if (current && Array.isArray(json?.data)) setSignatories(json.data)
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [enabled])

  return enabled ? signatories : []
}

/** Who may sign this kind of document. */
export function useSignatories(document: SignedDocument, enabled = true): Signatory[] {
  const all = useAllSignatories(enabled)
  return useMemo(() => all.filter((s) => s.document === document), [all, document])
}
