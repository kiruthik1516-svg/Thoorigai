'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FileText, Printer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useDialog } from '@/lib/hooks/useDialog'
import { useAllSignatories } from '@/lib/hooks/useSignatories'
import { useTeam } from '@/lib/hooks/useTeam'
import { roleLabels } from '@/lib/auth/permissions'
import { pdfName } from '@/lib/pdf-name'
import { logSheetSignature } from '@/lib/signatories'
import { authorizedSigners } from '@/lib/team'
import { AttendanceLogSheet, type AttendanceLogSheetProps } from './AttendanceLogSheet'

/** A landscape A4 sheet is 297 mm wide: 1122.5 CSS pixels. */
const SHEET_WIDTH_PX = 1123

export type AttendanceLogExportProps = Omit<
  AttendanceLogSheetProps,
  'mentorName' | 'mentorSignature' | 'authorizedName' | 'authorizedSignature'
> & {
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

  // Anyone on the team can be the mentor (the person exporting is preselected). Only an admin can be the authorized
  // signatory: the exporting admin is preselected, else an admin whose signature is on file. '' leaves a name off.
  // Each prints the signature they saved in their settings (when an admin allowed it on log sheets), else an older
  // one on file under their name (invoice signature first, then certificate).
  const team = useTeam()
  const admins = authorizedSigners(team.people)
  const signatories = useAllSignatories(canSign)
  const [pickedMentor, setPickedMentor] = useState<string | null>(null)
  const [pickedAuthorizer, setPickedAuthorizer] = useState<string | null>(null)

  const mentorId = pickedMentor ?? team.people.find((p) => p.id === team.me)?.id ?? ''
  const authorizerId =
    pickedAuthorizer ??
    (admins.find((p) => p.id === team.me) ?? admins.find((p) => logSheetSignature(signatories, p)))?.id ??
    ''
  const mentor = team.people.find((p) => p.id === mentorId)
  const authorizer = admins.find((p) => p.id === authorizerId)
  const mentorName = mentor?.name
  const authorizedName = authorizer?.name
  const mentorSignature = logSheetSignature(signatories, mentor)
  const authorizedSignature = logSheetSignature(signatories, authorizer)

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
            {team.people.length > 0 && (
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                Mentor
                <select
                  value={mentorId}
                  onChange={(e) => setPickedMentor(e.target.value)}
                  className="max-w-60 rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-white"
                >
                  <option value="">No name</option>
                  {team.people.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name} ({roleLabels[person.role]})
                    </option>
                  ))}
                </select>
              </label>
            )}
            {admins.length > 0 && (
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                Authorized (admin)
                <select
                  value={authorizerId}
                  onChange={(e) => setPickedAuthorizer(e.target.value)}
                  className="max-w-60 rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-white"
                >
                  <option value="">No name</option>
                  {admins.map((admin) => (
                    <option key={admin.id} value={admin.id}>
                      {admin.name}
                    </option>
                  ))}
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
              <AttendanceLogSheet
                {...sheet}
                mentorName={mentorName}
                mentorSignature={mentorSignature}
                authorizedName={authorizedName}
                authorizedSignature={authorizedSignature}
              />
            </div>
          </div>
        </div>
      </div>

      {/* The copy the browser prints: shown only on paper, and only while the preview is open. */}
      <div className="attendance-log-print-portal">
        <AttendanceLogSheet
          {...sheet}
          mentorName={mentorName}
          mentorSignature={mentorSignature}
          authorizedName={authorizedName}
          authorizedSignature={authorizedSignature}
        />
      </div>
    </>
  )
}
