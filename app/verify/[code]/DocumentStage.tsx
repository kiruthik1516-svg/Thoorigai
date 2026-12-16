'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  children: React.ReactNode
  label: string
  /** The size the document is drawn at, in CSS pixels. */
  width: number
  height: number
  /** The widest it is shown on screen. */
  maxWidth: number
  /** The `--cert-scale` to assume at each viewport width until the first measurement. */
  scaleGuess: string
}

/**
 * Shows a server-rendered document scaled to the width available, and puts a full-size copy straight under
 * <body> for printing: the `.cert-print-root` print rules then print only that copy, on one page.
 */
export function DocumentStage({ children, label, width, height, maxWidth, scaleGuess }: Props) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [printTarget, setPrintTarget] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const fit = () => stage.style.setProperty('--cert-scale', String(stage.clientWidth / width))
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [width])

  useEffect(() => setPrintTarget(document.body), [])

  return (
    <>
      <div
        ref={stageRef}
        role="img"
        aria-label={label}
        style={{ aspectRatio: `${width} / ${height}`, maxWidth }}
        className={`relative mx-auto w-full overflow-hidden rounded-[6px] shadow-[0_24px_60px_-28px_rgba(14,28,61,0.45)] print:hidden ${scaleGuess}`}
      >
        <div className="absolute left-0 top-0 origin-top-left scale-(--cert-scale)" aria-hidden="true">
          {children}
        </div>
      </div>
      {printTarget && createPortal(<div className="cert-print-root">{children}</div>, printTarget)}
    </>
  )
}
