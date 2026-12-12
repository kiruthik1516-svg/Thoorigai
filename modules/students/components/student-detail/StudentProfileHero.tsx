import type { Student } from '@/lib/types'
import { studentInitials } from './model'
import { CircleDollarSign } from 'lucide-react'
import Link from 'next/link'
import { knownPhone, money } from '@/lib/formatters'
import { Status } from '@/components/Status'
import { CategoryBadge } from '@/components/CategoryBadge'
import { formatIndiaDate, indiaToday } from '@/lib/dates'
import { DEFAULT_CLASS_DAYS, batchSchedule, formatClassDays, normalizeClassDays } from '@/lib/batch-schedule'
import { courseLabel } from '@/modules/students/course-label'

export function StudentProfileHero({
  student,
  balance,
  categoryName,
  courseDuration,
  isStaff,
  canRecordPayment,
}: {
  student: Student
  balance: number
  categoryName?: string | null
  courseDuration?: string
  isStaff: boolean
  canRecordPayment: boolean
}) {
  const { title, plan } = courseLabel(student, new Map([[student.course.trim().toLowerCase(), courseDuration]]))
  const schedule = batchSchedule(
    student.batchStartDate,
    courseDuration,
    indiaToday(),
    student.batchEndDate,
    student.classDays,
  )
  const location = [student.area, student.city, student.state].filter(Boolean).join(', ')
  const gender = [student.gender, student.maritalStatus].filter(Boolean).join(' · ')
  const hasPhone = knownPhone(student.phone)
  const hasAltPhone = knownPhone(student.altPhone)
  // Tags that only repeat the course name add nothing next to the course name.
  const tags = (student.knowledgeTags ?? []).filter((tag) => {
    const t = tag.trim().toLowerCase()
    return t && t !== title.trim().toLowerCase() && t !== student.course.trim().toLowerCase()
  })
  // Details with a value get a column; the rest are named once in a single quiet line, not shown as empty cells.
  const missing = [
    !hasAltPhone && 'alternate phone',
    !student.email && 'email',
    !student.dob && 'date of birth',
    !location && 'location',
  ].filter(Boolean)
  const subtitle = [
    plan,
    student.batchStartDate
      ? `Batch started ${formatIndiaDate(student.batchStartDate)}${schedule ? ` · ${schedule.label}` : ''}${
          schedule?.endDate && schedule.state !== 'ended' ? ` · ends ${formatIndiaDate(schedule.endDate)}` : ''
        }`
      : null,
    // Monday–Friday is the norm; a different schedule (Saturday classes) is worth saying.
    student.classDays && normalizeClassDays(student.classDays).join() !== DEFAULT_CLASS_DAYS.join()
      ? `${formatClassDays(student.classDays)} classes`
      : null,
  ].filter(Boolean)

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-2xl bg-slate-900 text-white font-extrabold text-xl flex items-center justify-center shrink-0 shadow-xs tracking-wider">
            {studentInitials(student.name)}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="min-w-0 text-2xl font-bold text-slate-900 tracking-tight leading-tight [overflow-wrap:anywhere]">
                {student.name}
              </h1>
              {!student.moneyHidden && <Status status={student.status} />}
            </div>

            <div className="flex items-center gap-2 flex-wrap text-sm mt-1.5">
              <span className="font-mono text-xs font-bold text-slate-500">TAI-{student.registerId}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="font-semibold text-slate-800">{title}</span>
              {categoryName && <CategoryBadge categoryName={categoryName} />}
            </div>
            {subtitle.length > 0 && <p className="text-xs text-slate-500 mt-1">{subtitle.join(' · ')}</p>}
          </div>
        </div>

        {!isStaff && canRecordPayment && balance > 0 && (
          <Link
            href={`/invoices/record?studentId=${student.registerId}`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 shadow-xs transition-colors shrink-0"
          >
            <CircleDollarSign size={16} />
            <span>Record Payment</span>
            <span className="bg-emerald-700 px-1.5 py-0.5 rounded text-[11px]">Due {money(balance)}</span>
          </Link>
        )}
      </div>

      {/* Contact and personal details: only what is filled in, in a few columns. */}
      <dl className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-4 text-sm">
        <Detail label="Phone">
          {hasPhone ? (
            <a href={`tel:+91${student.phone}`} className="tap-link justify-start! font-mono hover:text-[var(--g1)]">
              +91 {student.phone}
            </a>
          ) : (
            <span className="text-slate-500 font-normal">Not added</span>
          )}
        </Detail>
        {hasAltPhone && (
          <Detail label="Alternate phone">
            <a href={`tel:+91${student.altPhone}`} className="tap-link justify-start! font-mono hover:text-[var(--g1)]">
              +91 {student.altPhone}
            </a>
          </Detail>
        )}
        {student.email && (
          <Detail label="Email">
            <a href={`mailto:${student.email}`} className="hover:text-[var(--g1)] truncate block" title={student.email}>
              {student.email}
            </a>
          </Detail>
        )}
        {student.dob && <Detail label="Date of birth">{student.dob}</Detail>}
        {location && (
          <Detail label="Location">
            <span className="truncate block" title={location}>
              {location}
            </span>
          </Detail>
        )}
        {gender && <Detail label="Gender / status">{gender}</Detail>}
        {!isStaff && (
          <Detail label="Source">
            <span className="truncate block" title={student.studentSource || 'Direct Walk-in'}>
              {student.studentSource || 'Direct Walk-in'}
            </span>
          </Detail>
        )}
      </dl>
      {missing.length > 0 && <p className="mt-3 text-xs text-slate-400">Not added: {missing.join(', ')}</p>}

      {(tags.length > 0 || student.comments) && (
        <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col gap-4 text-sm">
          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 mr-1">Skills</span>
              {tags.map((tag) => (
                <span key={tag} className="px-2 py-0.5 rounded-md text-xs bg-slate-100 text-slate-700 font-medium">
                  {tag}
                </span>
              ))}
            </div>
          )}
          {student.comments && (
            <div>
              <span className="text-xs font-medium text-slate-500 block mb-1">Counselor remarks</span>
              <p className="text-slate-700 border-l-2 border-slate-200 pl-3">{student.comments}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500 mb-0.5">{label}</dt>
      <dd className="font-semibold text-slate-900 m-0">{children}</dd>
    </div>
  )
}
