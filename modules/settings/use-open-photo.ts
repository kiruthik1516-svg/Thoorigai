import { useCallback, useRef, useState } from 'react'
import type { PhotoSource } from '@/lib/signature/browser'

/** A photo that is open for framing. The id changes with every new photo, so an editor keyed by it starts afresh. */
export type OpenPhoto = { id: number; source: PhotoSource }

/** Holds the photo being framed: `open` puts a new one in (the editor lets go of the old), `close` drops it. */
export function useOpenPhoto() {
  const [photo, setPhoto] = useState<OpenPhoto | null>(null)
  const count = useRef(0)
  const open = useCallback((source: PhotoSource) => setPhoto({ id: ++count.current, source }), [])
  const close = useCallback(() => setPhoto(null), [])
  return { photo, open, close }
}
