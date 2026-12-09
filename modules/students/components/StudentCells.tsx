import { formatIndiaDate } from '@/lib/dates'
import { batchSchedule } from '@/lib/batch-schedule'
import type { Student } from '@/lib/types'
import { courseLabel } from '@/modules/students/course-label'

/** The course a student is on: the full course name first, then the plan and its length. */
export function CourseCell({
  student,
  durationByCourse,
}: {
  student: Pick<Student, 'course' | 'batch'>
  durationByCourse: ReadonlyMap<string, string | undefined>
}) {
  const { title, plan } = courseLabel(student, durationByCourse)
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span className="font-medium text-slate-900 leading-snug">{title}</span>
      {plan && <span className="text-xs text-slate-500 leading-snug">{plan}</span>}
    </div>
  )
}

const STATE_STYLE = {
  upcoming: { text: 'text-sky-700', bar: 'bg-sky-500' },
  running: { text: 'text-emerald-700', bar: 'bg-emerald-500' },
  ended: { text: 'text-slate-500', bar: 'bg-slate-400' },
} as const

/** When the batch started, and how far through the course it is. */
export function BatchStartCell({
  student,
  durationByCourse,
  today,
}: {
  student: Pick<Student, 'course' | 'batchStartDate' | 'batchEndDate' | 'classDays'>
  durationByCourse: ReadonlyMap<string, string | undefined>
  today: string
}) {
  if (!student.batchStartDate) return <span className="text-xs text-slate-400">—</span>
  const schedule = batchSchedule(
    student.batchStartDate,
    durationByCourse.get(student.course.trim().toLowerCase()),
    today,
    student.batchEndDate,
    student.classDays,
  )
  const style = schedule ? STATE_STYLE[schedule.state] : null
  return (
    <div className="flex min-w-[8.5rem] flex-col gap-1">
      <span className="text-sm text-slate-800 tabular-nums">{formatIndiaDate(student.batchStartDate)}</span>
      {schedule && style && (
        <>
          {schedule.percent !== null && (
            <span className="block h-1 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
              <span className={`block h-full rounded-full ${style.bar}`} style={{ width: `${schedule.percent}%` }} />
            </span>
          )}
          <span className={`text-[11px] font-semibold ${style.text}`}>
            {schedule.label}
            {schedule.endDate && schedule.state !== 'ended' ? ` · ends ${formatIndiaDate(schedule.endDate)}` : ''}
          </span>
        </>
      )}
    </div>
  )
}
