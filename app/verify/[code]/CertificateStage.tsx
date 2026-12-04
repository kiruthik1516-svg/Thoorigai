'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/** The certificate artwork is drawn at 620 x 877 px (A4 portrait). */
const ARTWORK_WIDTH = 620

/**
 * Shows the server-rendered certificate scaled to the width available, and puts a full-size copy straight under
 * <body> for printing: the `.cert-print-root` print rules in globals.css then print only that copy, on one A4 page.
 */
export function CertificateStage({ children, label }: { children: React.ReactNode; label: string }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [printTarget, setPrintTarget] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const fit = () => stage.style.setProperty('--cert-scale', String(Math.min(1, stage.clientWidth / ARTWORK_WIDTH)))
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  useEffect(() => setPrintTarget(document.body), [])

  return (
    <>
      <div
        ref={stageRef}
        role="img"
        aria-label={label}
        // Until the first measurement, the scale is guessed from the viewport: the stage is the viewport less the
        // page padding (40px), at most 620px, and about 547px in the two-column layout from lg up.
        className="relative mx-auto aspect-[620/877] w-full max-w-[620px] overflow-hidden rounded-[6px] shadow-[0_24px_60px_-28px_rgba(14,28,61,0.45)] [--cert-scale:0.516] min-[390px]:[--cert-scale:0.565] min-[414px]:[--cert-scale:0.6] min-[480px]:[--cert-scale:0.71] sm:[--cert-scale:0.967] min-[660px]:[--cert-scale:1] lg:[--cert-scale:0.88] print:hidden"
      >
        <div className="absolute left-0 top-0 origin-top-left scale-(--cert-scale)" aria-hidden="true">
          {children}
        </div>
      </div>
      {printTarget && createPortal(<div className="cert-print-root">{children}</div>, printTarget)}
    </>
  )
}
