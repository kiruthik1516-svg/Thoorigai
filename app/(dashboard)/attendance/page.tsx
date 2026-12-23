import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { listAttendancePage } from '@/modules/attendance/service'
import { parseCursorListQuery } from '@/modules/shared/list-query'
import { RecordList } from '@/modules/shared/components/RecordList'
import { createClient } from '@/lib/supabase/server'
import { likePattern } from '@/lib/server-data'
import { getCachedCourseOptions, listCourseCategories } from '@/modules/courses/service'
import {
  AttendanceClientView,
  type CourseSummaryRow,
  type StudentSummaryRow,
} from '@/modules/attendance/components/AttendanceClientView'
import type { RosterStudent } from '@/modules/attendance/components/AttendanceMarking'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { getMyCourses } from '@/modules/courses/my-courses'
import { COURSE_VIEW_COOKIE, parseCourseView, resolveCourseView } from '@/lib/course-view'
import { formatIndiaDate, indiaToday } from '@/lib/dates'
import { fullWeekdayName, isBatchEnded, isClassDay } from '@/lib/batch-schedule'
import { lookupProfileNames } from '@/lib/supabase/profile-names'
import { getClassClosures } from '@/modules/calendar/service'
import { closureOn } from '@/modules/calendar/closures'

function AttendanceStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'Present':
      return <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">Present</span>
    case 'Absent':
      return <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">Absent</span>
    case 'Exempt':
    case 'Excused':
      return <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">Exempt</span>
    case 'Late':
      return <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">Late</span>
    default:
      return <span className="text-xs text-slate-600 font-medium">{status}</span>
  }
}

export const metadata: Metadata = { title: 'Attendance' }

export default async function AttendancePage({ searchParams }: PageProps<'/attendance'>) {
  const profile = await requirePermission('attendance', 'read')
  const params = await searchParams
  const courseId = Array.isArray(params.courseId) ? params.courseId[0] : params.courseId
  const date = Array.isArray(params.date) ? params.date[0] : params.date
  const supabase = await createClient()
  const [courseOptions, categories] = await Promise.all([getCachedCourseOptions(), listCourseCategories()])
  const courses = courseOptions.map((course) => ({
    id: course.id,
    name: course.name,
    categoryId: course.categoryId,
    categoryName: course.categoryName,
    duration: course.duration,
  }))
  const courseCategoryMap: Record<string, string | null | undefined> = Object.fromEntries(
    courses.map((c) => [c.id, c.categoryName]),
  )

  // Quick select: the courses this person is assigned to, plus any they pinned.
  const [{ data: assignedRows, error: assignedError }, { data: pinRows, error: pinError }] = await Promise.all([
    supabase.from('course_trainers').select('course_id').eq('trainer_id', profile.id),
    supabase.from('user_pinned_courses').select('course_id').eq('user_id', profile.id),
  ])
  if (assignedError) throw assignedError
  if (pinError) throw pinError
  const assignedCourseIds = (assignedRows ?? []).map((row) => String(row.course_id))
  const pinnedCourseIds = (pinRows ?? []).map((row) => String(row.course_id))

  // Staff open on the summary of their own courses, and find them first in the course list.
  const myCourses = await getMyCourses()
  const myCourseIds = (myCourses ?? []).map((course) => course.id)
  const courseView = resolveCourseView({
    hasCourses: myCourseIds.length > 0,
    asked: parseCourseView(params.courses),
    saved: parseCourseView((await cookies()).get(COURSE_VIEW_COOKIE)?.value),
  })

  // Students whose batch ended more than the grace period before the session are left out unless asked for.
  const showEnded = params.ended === '1'
  let roster: RosterStudent[] = []
  let notStarted: { registerId: number; name: string; startsOn: string }[] = []
  let endedHidden = 0
  let offDayHidden = 0
  // A day the calendar closes classes: nobody is expected, so unmarked students are left off the roster and only an
  // admin can mark anyway (a make-up class). Marks that are already there stay on the list.
  let closure: { title: string; canMarkAnyway: boolean; markingAnyway: boolean } | null = null
  let closedHidden = 0
  if (courseId && date) {
    const selectedCourse = courses.find((course) => course.id === courseId)
    if (selectedCourse) {
      const [{ data: students, error: studentError }, { data: records, error: attendanceError }] = await Promise.all([
        supabase
          .from('students')
          .select('id,register_id,name,batch_start_date,batch_end_date,class_days')
          // Same rule as the database (case-insensitive name match), and no silent 100-student cap.
          .ilike('course', likePattern(selectedCourse.name.trim()).slice(1, -1))
          .order('name')
          .order('register_id')
          .limit(1000),
        supabase
          .from('attendance')
          .select('student_id,status,marked_by,students!attendance_student_id_fkey(register_id)')
          .eq('course_id', courseId)
          .eq('session_date', date)
          .limit(1000),
      ])
      if (studentError) throw studentError
      if (attendanceError) throw attendanceError
      const recordByRegister = new Map(
        (records ?? []).map((record) => [
          Number((Array.isArray(record.students) ? record.students[0] : record.students)?.register_id),
          record,
        ]),
      )
      // Marks made by other people are labelled, and changing one asks first.
      const otherMarkers = (records ?? []).map((record) => record.marked_by).filter((id) => id !== profile.id)
      const markerNames = await lookupProfileNames(supabase, otherMarkers)
      const everyone = (students ?? []).map((student) => {
        const record = recordByRegister.get(Number(student.register_id))
        const startsOn = student.batch_start_date ? String(student.batch_start_date).slice(0, 10) : null
        return {
          registerId: Number(student.register_id),
          name: String(student.name),
          status: record ? String(record.status) : null,
          markedBy:
            record?.marked_by && record.marked_by !== profile.id
              ? markerNames.get(String(record.marked_by))?.fullName || 'Someone else'
              : undefined,
          startsOn: startsOn && date < startsOn ? startsOn : undefined,
          // Judged on the session date, so marking an earlier day still lists who was in the batch then.
          // Flagged as soon as the end date has passed, even inside the grace window below: the row stays
          // on the roster and fully markable, just labelled "Batch ended" instead of looking like any other.
          endedOn:
            student.batch_end_date && date >= String(student.batch_end_date).slice(0, 10)
              ? String(student.batch_end_date).slice(0, 10)
              : undefined,
          // Only past the grace window is a student left off the roster by default (shown via the toggle).
          pastGrace: isBatchEnded(student.batch_end_date, date),
          // A student who does not attend on this weekday (Saturday for a Monday–Friday course) is not expected.
          offDay: !isClassDay(date, Array.isArray(student.class_days) ? student.class_days.map(Number) : null),
        }
      })
      // Someone already marked that day stays on the list, so a record is never hidden.
      notStarted = everyone.flatMap(({ registerId, name, startsOn, status }) =>
        startsOn && !status ? [{ registerId, name, startsOn }] : [],
      )
      const joined = everyone.filter((student) => !student.startsOn || student.status)
      const hidden = joined.filter((student) => (student.pastGrace || student.offDay) && !student.status)
      endedHidden = hidden.filter((student) => student.pastGrace).length
      offDayHidden = hidden.filter((student) => !student.pastGrace).length
      roster = showEnded ? joined : joined.filter((student) => !hidden.includes(student))

      // If the calendar cannot be read the day is treated as open: marking is not held up by a failed lookup.
      const closed = closureOn(await getClassClosures(date, date).catch(() => []), date)
      if (closed) {
        const canMarkAnyway = profile.role === 'admin'
        const markingAnyway = canMarkAnyway && params.anyway === '1'
        closure = { title: closed.title, canMarkAnyway, markingAnyway }
        if (!markingAnyway) {
          closedHidden = roster.filter((student) => !student.status).length
          roster = roster.filter((student) => student.status)
          // The closed day explains who is missing; the ended and off-day counts would only confuse it.
          endedHidden = 0
          offDayHidden = 0
        }
      }
    }
  }

  const query = parseCursorListQuery(await searchParams)
  // Records show what the signed-in person marked. Admins and moderators can switch to everyone's.
  const canSeeEveryone = profile.role === 'admin' || profile.role === 'moderator'
  const scope = canSeeEveryone && params.scope === 'all' ? 'all' : 'mine'
  const statusParam = Array.isArray(params.status) ? params.status[0] : params.status
  const recordStatus =
    statusParam === 'Present' || statusParam === 'Absent' || statusParam === 'Exempt' ? statusParam : undefined
  const result = await listAttendancePage({
    ...query,
    status: recordStatus,
    sort: 'session_date',
    direction: 'desc',
    keyset: true,
    cursor: query.cursor,
    markedBy: scope === 'mine' ? profile.id : undefined,
  })

  const { data: courseReports, error: reportError } = await supabase
    .from('attendance_course_summary')
    .select('course_id,course_name,students,sessions,present_sessions,attendance_percent')
    .order('course_name')
    .limit(100)
  if (reportError) throw reportError

  const { data: studentReports, error: studentReportError } = await supabase
    .from('attendance_summary')
    .select('course_id,course_name,register_id,student_name,sessions,present_sessions,attendance_percent')
    .eq('course_id', courseId ?? '')
    .order('student_name')
    .limit(100)
  if (studentReportError) throw studentReportError

  const recordsSection = (
    <RecordList
      headingLevel="h2"
      eyebrow="ATTENDANCE"
      title="Attendance records"
      description={
        scope === 'mine'
          ? 'The attendance you marked, by student and course session.'
          : 'Attendance logs by student and course session, from everyone on the team.'
      }
      extraParams={{ tab: 'records', ...(scope === 'all' ? { scope: 'all' } : {}) }}
      statusOptions={['Present', 'Absent', 'Exempt']}
      statusFilter={recordStatus ?? ''}
      shownCount={result.data.length}
      basePath="/attendance"
      page={query.page}
      pageSize={query.pageSize}
      keyset
      cursor={query.cursor}
      previousCursor={query.previousCursor}
      nextCursor={result.nextCursor}
      search={query.search}
    >
      <thead className="bg-[var(--panel)] border-b border-[var(--border)] text-[var(--mute)] font-bold uppercase tracking-wider text-[11px]">
        <tr>
          <th className="py-3 px-4">Student</th>
          <th className="py-3 px-4 hidden md:table-cell">Course</th>
          <th className="py-3 px-4">Date</th>
          <th className="py-3 px-4">Status</th>
          <th className="py-3 px-4 hidden sm:table-cell">Marked by</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--border)]">
        {result.data.map((row) => (
          <tr key={row.id} className="hover:bg-[var(--panel)] transition-colors">
            <td className="py-3 px-4">
              <Link
                href={`/students/${row.studentId}`}
                className="font-bold text-[var(--text-heading)] hover:text-[var(--g1)] hover:underline"
              >
                {row.studentName}
              </Link>
              <div className="font-mono text-[11px] text-[var(--mute)]">#{row.studentId}</div>
              {/* Phones: the course column is hidden, so it shows here. */}
              <div className="md:hidden text-[11px] text-[var(--mute)] leading-snug">{row.courseName}</div>
            </td>
            <td className="py-3 px-4 hidden md:table-cell font-medium text-[var(--text)]">{row.courseName}</td>
            <td className="py-3 px-4 tabular-nums text-[var(--text)] whitespace-nowrap">
              {formatIndiaDate(row.sessionDate)}
            </td>
            <td className="py-3 px-4">
              <AttendanceStatusBadge status={row.status} />
            </td>
            <td className="py-3 px-4 hidden sm:table-cell text-[var(--mute)]">{row.markedBy}</td>
          </tr>
        ))}
        {result.data.length === 0 && (
          <tr>
            <td colSpan={5} className="text-center py-10 text-[var(--mute)]">
              {scope === 'mine'
                ? 'You have not marked any attendance that matches.'
                : 'No attendance records match this search.'}
            </td>
          </tr>
        )}
      </tbody>
    </RecordList>
  )

  // Views report every column as nullable; rows without a course or student are not reportable.
  const courseRows: CourseSummaryRow[] = (courseReports ?? []).flatMap((row) =>
    row.course_id && (courseView === 'all' || myCourseIds.includes(row.course_id))
      ? [
          {
            course_id: row.course_id,
            course_name: row.course_name ?? '',
            students: row.students ?? 0,
            sessions: row.sessions ?? 0,
            present_sessions: row.present_sessions ?? 0,
            attendance_percent: row.attendance_percent ?? 0,
          },
        ]
      : [],
  )
  const studentRows: StudentSummaryRow[] = (studentReports ?? []).flatMap((row) =>
    row.course_id && row.register_id !== null
      ? [
          {
            course_id: row.course_id,
            course_name: row.course_name ?? '',
            register_id: row.register_id,
            student_name: row.student_name ?? '',
            sessions: row.sessions ?? 0,
            present_sessions: row.present_sessions ?? 0,
            attendance_percent: row.attendance_percent ?? 0,
          },
        ]
      : [],
  )

  return (
    <AttendanceClientView
      courses={courses}
      categories={categories}
      selectedCourseId={courseId}
      selectedDate={date ?? indiaToday()}
      roster={roster}
      notStarted={notStarted}
      endedHidden={endedHidden}
      offDayHidden={offDayHidden}
      offDayName={fullWeekdayName(date ?? indiaToday())}
      closure={closure}
      closedHidden={closedHidden}
      showEnded={showEnded}
      courseReports={courseRows}
      studentReports={studentRows}
      courseCategoryMap={courseCategoryMap}
      assignedCourseIds={assignedCourseIds}
      pinnedCourseIds={pinnedCourseIds}
      myCourseIds={myCourseIds}
      courseSwitch={myCourses && { view: courseView, hasCourses: myCourseIds.length > 0 }}
      recordsSection={recordsSection}
      recordsScope={canSeeEveryone ? scope : null}
    />
  )
}
