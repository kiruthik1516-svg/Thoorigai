'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, UserRound, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useDialog } from '@/lib/hooks/useDialog'
import { apiErrorMessage } from '@/lib/api/error-message'
import type { Course, Student } from '@/lib/types'
import { allInCourseFee } from '@/lib/course-fee'
import { batchEndDate, normalizeClassDays } from '@/lib/batch-schedule'
import { ClassDaysPicker } from '../ClassDaysPicker'
import { money } from '@/lib/formatters'
import { latestBatchStartDate } from '@/lib/validation'

type FieldKey =
  | 'name'
  | 'phone'
  | 'altPhone'
  | 'email'
  | 'gender'
  | 'dob'
  | 'maritalStatus'
  | 'course'
  | 'batch'
  | 'batchStartDate'
  | 'batchEndDate'
  | 'country'
  | 'state'
  | 'city'
  | 'area'
  | 'studentSource'
  | 'comments'

const TEXT_FIELDS: { key: FieldKey; label: string; type?: string; required?: boolean }[] = [
  { key: 'name', label: 'Full name', required: true },
  { key: 'phone', label: 'Phone', type: 'tel', required: true },
  { key: 'altPhone', label: 'Alternate phone', type: 'tel' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'dob', label: 'Date of birth', type: 'date' },
  { key: 'batch', label: 'Batch / track name', required: true },
  { key: 'batchStartDate', label: 'Batch start date', type: 'date' },
  { key: 'batchEndDate', label: 'Batch end date', type: 'date' },
  { key: 'country', label: 'Country' },
  { key: 'state', label: 'State' },
  { key: 'city', label: 'City' },
  { key: 'area', label: 'Area' },
  { key: 'studentSource', label: 'How they found us' },
]

const SECTION_HEADING =
  'mb-3 flex items-center gap-2 border-b border-[var(--border)] pb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--mute)]'
const FIELD_LABEL = 'block text-xs font-bold text-[var(--text)]'
const FIELD_CONTROL =
  'mt-1.5 w-full rounded-full border border-[var(--border)] bg-[var(--panel)] px-3.5 py-2.5 text-xs text-[var(--text)] placeholder:text-[var(--mute)] focus:border-[var(--g1)] focus:outline-none focus:ring-1 focus:ring-[var(--g1)]'
const FIELD_HINT = 'mt-1 block text-[11px] leading-4 font-normal text-[var(--mute)]'
const MARITAL_STATUSES = ['Unspecified', 'Single', 'Married', 'Separated', 'Divorced', 'Widowed']

function initialValues(student: Student): Record<FieldKey, string> {
  return {
    name: student.name ?? '',
    phone: student.phone ?? '',
    altPhone: student.altPhone ?? '',
    email: student.email ?? '',
    gender: student.gender ?? '',
    dob: student.dob ?? '',
    maritalStatus: student.maritalStatus ?? '',
    course: student.course ?? '',
    batch: student.batch ?? '',
    batchStartDate: student.batchStartDate ?? '',
    batchEndDate: student.batchEndDate ?? '',
    country: student.country ?? '',
    state: student.state ?? '',
    city: student.city ?? '',
    area: student.area ?? '',
    studentSource: student.studentSource ?? '',
    comments: student.comments ?? '',
  }
}

/**
 * Edits a student's details. Staff edit students in their own courses; only admins see and
 * change the fee. Only changed fields are sent. Moving a student to another course sets the fee
 * to that course's fee, GST included (the database does it; admins see it and may change it).
 */
export function EditStudentModal({
  student,
  courses,
  canEditFee,
  gstRate = 18,
  hasCertificate = false,
  onClose,
}: {
  student: Student
  courses: Course[]
  canEditFee: boolean
  gstRate?: number
  /** The student holds a certificate that has not been revoked. */
  hasCertificate?: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialog(true, onClose, dialogRef)
  const [values, setValues] = useState(() => initialValues(student))
  const [fee, setFee] = useState(String(student.total || ''))
  const originalClassDays = normalizeClassDays(student.classDays)
  const [classDays, setClassDays] = useState<number[]>(originalClassDays)
  const classDaysChanged = classDays.join() !== originalClassDays.join()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The end date follows the start date and the course until someone types one in (then it is theirs until cleared).
  const [endTouched, setEndTouched] = useState(false)

  const set = (key: FieldKey, value: string) => setValues((current) => ({ ...current, [key]: value }))
  const nameChanged = values.name.trim() !== (student.name ?? '').trim()

  const sameCourse = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const courseChanged = !sameCourse(values.course, student.course ?? '')
  const newCourse = courseChanged ? courses.find((c) => c.name === values.course) : undefined
  const newCourseFee = newCourse ? allInCourseFee(newCourse, gstRate) : 0

  const courseDuration = courses.find((c) => sameCourse(c.name, values.course))?.duration
  const estimatedEnd = batchEndDate(values.batchStartDate, courseDuration, classDays)
  // New class days move the end date only when it is still the automatic one (the database leaves a hand-set date alone).
  const originalDuration = courses.find((c) => sameCourse(c.name, student.course ?? ''))?.duration
  const endWasAutomatic =
    Boolean(student.batchEndDate) &&
    student.batchEndDate === batchEndDate(student.batchStartDate, originalDuration, originalClassDays)
  const scheduleMoved =
    values.batchStartDate !== (student.batchStartDate ?? '') || courseChanged || (classDaysChanged && endWasAutomatic)
  const shownEnd = endTouched ? values.batchEndDate : scheduleMoved ? (estimatedEnd ?? '') : values.batchEndDate

  const changeCourse = (name: string) => {
    set('course', name)
    if (!canEditFee) return
    // The fee follows the course; going back to the current course restores the current fee.
    if (sameCourse(name, student.course ?? '')) {
      setFee(String(student.total || ''))
      return
    }
    const match = courses.find((c) => c.name === name)
    const nextFee = match ? allInCourseFee(match, gstRate) : 0
    if (nextFee > 0) setFee(String(nextFee))
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    const original = initialValues(student)
    const changes: Record<string, unknown> = {}
    for (const key of Object.keys(values) as FieldKey[]) {
      if (key === 'batchEndDate') continue
      if (values[key] !== original[key]) changes[key] = values[key].trim() === '' ? null : values[key].trim()
    }
    // Sent only when typed in; otherwise the database works it out from the start date and course.
    if (endTouched) changes.batchEndDate = values.batchEndDate.trim() === '' ? null : values.batchEndDate.trim()
    if (classDaysChanged) changes.classDays = classDays
    if (canEditFee && Number(fee) !== student.total) {
      const nextFee = Number(fee)
      if (!Number.isInteger(nextFee) || nextFee <= 0) {
        setError('Enter the fee as a whole number of rupees above zero.')
        return
      }
      changes.total = nextFee
    }
    if (Object.keys(changes).length === 0) {
      onClose()
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/students?registerId=${student.registerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      })
      if (!res.ok) throw new Error(apiErrorMessage(await res.json().catch(() => null), 'Could not save the changes.'))
      onClose()
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the changes.')
    } finally {
      setSaving(false)
    }
  }

  const maritalStatus = values.maritalStatus || 'Unspecified'
  const maritalStatusOptions = MARITAL_STATUSES.includes(maritalStatus)
    ? MARITAL_STATUSES
    : [maritalStatus, ...MARITAL_STATUSES]

  const textField = (key: FieldKey, extra = '') => {
    const field = TEXT_FIELDS.find((f) => f.key === key)
    if (!field) return null
    const isEnd = key === 'batchEndDate'
    return (
      <label key={key} className={`${FIELD_LABEL} ${extra}`}>
        {field.label}
        {field.required && <span className="text-red-500"> *</span>}
        <input
          type={field.type ?? 'text'}
          required={field.required}
          max={key === 'batchStartDate' ? latestBatchStartDate() : undefined}
          value={isEnd ? shownEnd : values[key]}
          onChange={(e) => {
            if (isEnd) setEndTouched(true)
            set(key, e.target.value)
          }}
          className={FIELD_CONTROL}
        />
      </label>
    )
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-student-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 backdrop-blur-xs sm:p-4"
    >
      <form
        onSubmit={save}
        className="my-auto flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[26px] border border-[var(--border)] bg-[var(--card)] shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--panel)] text-[var(--g1)]">
              <UserRound size={17} aria-hidden="true" />
            </div>
            <div>
              <h2 id="edit-student-title" className="text-lg font-bold text-[var(--text)]">
                Edit student
              </h2>
              <p className="mt-0.5 font-mono text-[11px] text-[var(--mute)]">TAI-{student.registerId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-[var(--mute)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--text)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          <section>
            <h3 className={SECTION_HEADING}>Personal</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {textField('name')}
              <label className={FIELD_LABEL}>
                Gender
                <select value={values.gender} onChange={(e) => set('gender', e.target.value)} className={FIELD_CONTROL}>
                  <option value="">Not recorded</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Others">Others</option>
                </select>
              </label>
              {textField('phone')}
              {textField('altPhone')}
              {textField('email', 'md:col-span-2')}
              {textField('dob')}
              <div>
                <span className="mb-1.5 block text-xs font-bold text-[var(--text)]">Marital status</span>
                <div role="radiogroup" aria-label="Marital status" className="grid grid-cols-3 gap-2">
                  {maritalStatusOptions.map((status) => {
                    const selected = maritalStatus === status
                    return (
                      <button
                        key={status}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => set('maritalStatus', status)}
                        className={`min-h-10 rounded-[12px] border px-2 text-xs font-semibold transition-all ${
                          selected
                            ? 'border-[var(--g1)] bg-[var(--g4)] text-[var(--g1b)] ring-1 ring-[var(--g1)]'
                            : 'border-[var(--border)] bg-[var(--panel)] text-[var(--mute)] hover:border-[var(--g5)] hover:text-[var(--text)]'
                        }`}
                      >
                        {status}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
            {hasCertificate && nameChanged && (
              <p
                data-testid="certificate-name-warning"
                className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
              >
                This student&apos;s certificate still shows &ldquo;{student.name}&rdquo;. After saving, an admin needs
                to revoke it and issue a new one.
              </p>
            )}
          </section>

          <section>
            <h3 className={SECTION_HEADING}>Course &amp; batch</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className={FIELD_LABEL}>
                Course <span className="text-red-500">*</span>
                <select
                  required
                  value={values.course}
                  onChange={(e) => changeCourse(e.target.value)}
                  className={FIELD_CONTROL}
                >
                  {!courses.some((c) => c.name === values.course) && (
                    <option value={values.course}>{values.course}</option>
                  )}
                  {courses.map((course) => (
                    <option key={course.id} value={course.name}>
                      {course.name}
                    </option>
                  ))}
                </select>
                {courseChanged && (
                  <span className={FIELD_HINT}>
                    {canEditFee
                      ? "Fee set to the new course's fee, GST included. Change it if this student pays a different fee."
                      : !student.moneyHidden && newCourseFee > 0
                        ? `The fee becomes ${money(newCourseFee)}, the new course's fee with GST included.`
                        : "The fee changes to the new course's fee."}
                  </span>
                )}
              </label>

              {canEditFee && (
                <label className={FIELD_LABEL}>
                  Tuition fee (₹) <span className="text-red-500">*</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={fee}
                    onChange={(e) => setFee(e.target.value)}
                    className={FIELD_CONTROL}
                  />
                  <span className={FIELD_HINT}>
                    Cannot be lower than the ₹{student.paid.toLocaleString('en-IN')} already paid.
                  </span>
                </label>
              )}

              {textField('batch')}
              {textField('batchStartDate')}
              {textField('batchEndDate')}
              <p className={`self-end pb-2 text-[11px] text-[var(--mute)] ${canEditFee ? '' : 'md:col-span-2'}`}>
                {estimatedEnd
                  ? `The end date follows the course length (${courseDuration}) and the class days. Change it to extend or shorten this batch; clear it to go back to automatic.`
                  : 'The course length is not known, so enter the end date if you want one.'}
              </p>

              <div className="md:col-span-2">
                <span className="mb-1.5 block text-xs font-semibold text-gray-700">Class days</span>
                <ClassDaysPicker value={classDays} onChange={setClassDays} />
                <span className="mt-1.5 block text-[11px] font-normal text-gray-500">
                  The automatic end date counts back to the last class day. A date typed in above is kept as it is.
                </span>
              </div>
            </div>
          </section>

          <section>
            <h3 className={SECTION_HEADING}>Location &amp; notes</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {textField('country')}
              {textField('state')}
              {textField('city')}
              {textField('area')}
              {textField('studentSource', 'md:col-span-2')}
              <label className={`${FIELD_LABEL} md:col-span-2`}>
                Comments
                <textarea
                  rows={3}
                  value={values.comments}
                  onChange={(e) => set('comments', e.target.value)}
                  className="mt-1.5 w-full rounded-[14px] border border-[var(--border)] bg-[var(--panel)] px-3.5 py-2.5 text-xs text-[var(--text)] placeholder:text-[var(--mute)] focus:border-[var(--g1)] focus:outline-none focus:ring-1 focus:ring-[var(--g1)]"
                />
              </label>
            </div>
          </section>
        </div>

        {error && (
          <div role="alert" className="mx-5 mb-3 flex items-start gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-[#b53c37] sm:mx-6">
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div className="flex shrink-0 justify-end gap-3 border-t border-[var(--border)] px-5 py-4 sm:px-6">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </div>
  )
}
