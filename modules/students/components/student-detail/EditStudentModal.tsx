'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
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
  { key: 'maritalStatus', label: 'Marital status' },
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
  'mb-3 border-b border-gray-100 pb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500'
const FIELD_LABEL = 'block text-xs font-semibold text-gray-700'
const FIELD_CONTROL =
  'mt-1.5 w-full rounded-md border border-gray-200 px-3 py-2 text-sm font-normal focus:border-[var(--g1)] focus:outline-none focus:ring-2 focus:ring-[var(--g5)]'
const FIELD_HINT = 'mt-1 block text-[11px] font-normal text-gray-500'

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
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs"
    >
      <form onSubmit={save} className="my-6 w-full max-w-3xl rounded-xl border border-gray-100 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div>
            <h2 id="edit-student-title" className="text-lg font-bold text-gray-900">
              Edit student
            </h2>
            <p className="text-xs text-gray-500">TAI-{student.registerId}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 hover:bg-gray-100">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-6 px-6 py-5">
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
              {textField('maritalStatus')}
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
              <p className={`self-end pb-2 text-[11px] text-gray-500 ${canEditFee ? '' : 'md:col-span-2'}`}>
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
                  className={FIELD_CONTROL}
                />
              </label>
            </div>
          </section>
        </div>

        {error && (
          <p role="alert" className="px-6 pb-2 text-xs text-red-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3 border-t border-gray-100 px-6 py-4">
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
