'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FileText, Printer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useDialog } from '@/lib/hooks/useDialog'
import { useSignatories } from '@/lib/hooks/useSignatories'
import { pdfName } from '@/lib/pdf-name'
import { signatureFor } from '@/lib/signatories'
import { AttendanceLogSheet, type AttendanceLogSheetProps } from './AttendanceLogSheet'

/** A landscape A4 sheet is 297 mm wide: 1122.5 CSS pixels. */
const SHEET_WIDTH_PX = 1123

export type AttendanceLogExportProps = Omit<AttendanceLogSheetProps, 'authorizedSignature'> & {
  /** The viewer may read signatures (admins and moderators; staff cannot), so the authorized line can be signed. */
  canSign?: boolean
}

/**
 * The "Log sheet" button of a student's attendance: opens the landscape A4 attendance log sheet in a preview, and
 * "Print / Save PDF" there prints it (the browser's Save as PDF makes the file, named after the student).
 */
export function AttendanceLogExport(props: AttendanceLogExportProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="text-xs font-semibold"
        title="Open the attendance log sheet to print or save as a PDF"
      >
        <FileText size={14} className="mr-1.5 text-emerald-600" />
        <span>Log sheet</span>
      </Button>
      {/* Mounted only while open, so the signatures are fetched only when someone looks at the sheet. */}
      {open && createPortal(<AttendanceLogDialog {...props} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

function AttendanceLogDialog({
  canSign = false,
  onClose,
  ...sheet
}: AttendanceLogExportProps & {
  onClose: () => void
}) {
  const close = useCallback(() => onClose(), [onClose])
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialog(true, close, dialogRef)

  const fileName = pdfName(sheet.student.name, 'Attendance log sheet')

  // While the preview is open the page prints as the log sheet (the button or Ctrl+P), and a saved PDF is named after it.
  useEffect(() => {
    const previousTitle = document.title
    document.title = fileName
    document.body.classList.add('printing-attendance-log')
    return () => {
      document.title = previousTitle
      document.body.classList.remove('printing-attendance-log')
    }
  }, [fileName])

  // Who signs the authorized line: the invoice signatories (the academy's authorized signatories). The first is
  // preselected, as on an invoice; '' leaves the line blank for signing by hand.
  const signatories = useSignatories('invoice', canSign)
  const [pickedSigner, setPickedSigner] = useState<string | null>(null)
  const signer = pickedSigner ?? signatories[0]?.name ?? ''
  const authorizedSignature = signatureFor(signatories, signer)

  // The preview shrinks the sheet to fit a narrow window; printing is unaffected.
  const frameRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const fit = () => setScale(Math.min(1, frame.clientWidth / SHEET_WIDTH_PX))
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="attendance-log-title"
        className="print:hidden fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex flex-col items-center justify-start p-3 sm:p-6 overflow-y-auto"
      >
        <div className="w-full max-w-[1240px] bg-slate-900 text-white rounded-t-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-800 shadow-lg sticky top-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <FileText size={18} className="text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 id="attendance-log-title" className="text-sm font-bold tracking-tight">
                Attendance log sheet
              </h3>
              <p className="text-[11px] text-slate-400 truncate">A4 landscape · {sheet.student.name}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {signatories.length > 0 && (
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                Signed by
                <select
                  value={signer}
                  onChange={(e) => setPickedSigner(e.target.value)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-white"
                >
                  {signatories.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                  <option value="">No signature</option>
                </select>
              </label>
            )}
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => window.print()}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs"
            >
              <Printer size={15} className="mr-1.5" />
              Print / Save PDF
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={close}
              className="text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Close preview"
            >
              <X size={18} />
            </Button>
          </div>
        </div>

        <div className="w-full max-w-[1240px] bg-slate-100 p-3 sm:p-6 rounded-b-2xl shadow-2xl border border-slate-700/50 mb-12">
          <div ref={frameRef} className="w-full">
            <div className="alog-preview" style={{ zoom: scale }}>
              <AttendanceLogSheet {...sheet} authorizedSignature={authorizedSignature} />
            </div>
          </div>
        </div>
      </div>

      {/* The copy the browser prints: shown only on paper, and only while the preview is open. */}
      <div className="attendance-log-print-portal">
        <AttendanceLogSheet {...sheet} authorizedSignature={authorizedSignature} />
      </div>
    </>
  )
}
