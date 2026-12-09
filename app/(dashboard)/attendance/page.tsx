import { requirePermission } from '@/lib/auth/current-profile'
import {
  getAttendanceInsights,
  getMarkingProgress,
  getMonthlyRegister,
  latestAttendanceMonth,
  listAttendancePage,
} from '@/modules/attendance/service'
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
import Link from 'next/link'
import { formatIndiaDate, indiaToday, isIsoDate } from '@/lib/dates'

function AttendanceStatusBadge({ status }: { status: string }) {
  const exempt = status === 'Exempt' || status === 'Excused'
  const dot =
    status === 'Present'
      ? 'bg-emerald-600'
      : status === 'Absent'
        ? 'bg-rose-600'
        : status === 'Late'
          ? 'bg-amber-500'
          : 'bg-slate-400'
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {exempt ? 'Exempt' : status}
    </span>
  )
}

const RECORD_STATUSES = ['Present', 'Absent', 'Exempt', 'Late'] as const

export default async function AttendancePage({ searchParams }: PageProps<'/attendance'>) {
  const profile = await requirePermission('attendance', 'read')
  const params = await searchParams
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
  const courseId = first(params.courseId)
  const date = first(params.date)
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

  const tab = first(params.tab)
  const day = date && isIsoDate(date) ? date : indiaToday()

  // How far each of this person's classes is on the chosen day (shown until a course is opened).
  const quickIds = new Set([...assignedCourseIds, ...pinnedCourseIds])
  const progress =
    !courseId && tab !== 'analytics' && tab !== 'records'
      ? await getMarkingProgress(
          supabase,
          courses.filter((c) => quickIds.has(c.id)),
          day,
        )
      : {}

  // Analytics is only fetched when that tab is open: who to follow up, each student's pattern, the month's register.
  const analyticsOpen = tab === 'analytics'
  const insights = analyticsOpen ? await getAttendanceInsights(supabase, indiaToday(), courseId) : null
  const registerCourse = courses.find((c) => c.id === courseId)
  const requestedMonth = first(params.month)
  const validMonth = requestedMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth) ? requestedMonth : null
  // Without a chosen month, open the register on the latest month that has marks rather than an empty current one.
  const month =
    validMonth ??
    (analyticsOpen && registerCourse ? await latestAttendanceMonth(supabase, registerCourse.id) : null) ??
    indiaToday().slice(0, 7)
  const register = analyticsOpen && registerCourse ? await getMonthlyRegister(supabase, registerCourse, month) : null

  let roster: { registerId: number; name: string; status: string | null }[] = []
  if (courseId) {
    const selectedCourse = courses.find((course) => course.id === courseId)
    if (selectedCourse) {
      const [{ data: students, error: studentError }, { data: records, error: attendanceError }] = await Promise.all([
        supabase
          .from('students')
          .select('id,register_id,name')
          // Same rule as the database (case-insensitive name match), and no silent 100-student cap.
          .ilike('course', likePattern(selectedCourse.name.trim()).slice(1, -1))
          .order('name')
          .order('register_id')
          .limit(1000),
        supabase
          .from('attendance')
          .select('student_id,status,students!attendance_student_id_fkey(register_id)')
          .eq('course_id', courseId)
          .eq('session_date', day)
          .limit(1000),
      ])
      if (studentError) throw studentError
      if (attendanceError) throw attendanceError
      const statusByRegister = new Map(
        (records ?? []).map((record) => [
          Number((Array.isArray(record.students) ? record.students[0] : record.students)?.register_id),
          String(record.status),
        ]),
      )
      roster = (students ?? []).map((student) => ({
        registerId: Number(student.register_id),
        name: String(student.name),
        status: statusByRegister.get(Number(student.register_id)) ?? null,
      }))
    }
  }

  const query = parseCursorListQuery(await searchParams)
  // Records show what the signed-in person marked. Admins and moderators can switch to everyone's.
  const canSeeEveryone = profile.role === 'admin' || profile.role === 'moderator'
  const scope = canSeeEveryone && params.scope === 'all' ? 'all' : 'mine'
  const recordCourse = first(params.rc)
  const recordStatus = RECORD_STATUSES.find((value) => value === first(params.rs))
  const recordFrom = first(params.from)
  const recordTo = first(params.to)
  const filters = {
    courseId: recordCourse && courses.some((c) => c.id === recordCourse) ? recordCourse : undefined,
    status: recordStatus,
    from: recordFrom && isIsoDate(recordFrom) ? recordFrom : undefined,
    to: recordTo && isIsoDate(recordTo) ? recordTo : undefined,
  }
  const result = await listAttendancePage({
    ...query,
    sort: 'session_date',
    direction: 'desc',
    keyset: true,
    cursor: query.cursor,
    markedBy: scope === 'mine' ? profile.id : undefined,
    ...filters,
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

  const filterParams: Record<string, string> = {
    tab: 'records',
    ...(scope === 'all' ? { scope: 'all' } : {}),
    ...(filters.courseId ? { rc: filters.courseId } : {}),
    ...(filters.status ? { rs: filters.status } : {}),
    ...(filters.from ? { from: filters.from } : {}),
    ...(filters.to ? { to: filters.to } : {}),
  }
  const filtering = Boolean(filters.courseId || filters.status || filters.from || filters.to)

  const recordsSection = (
    <>
      <form
        action="/attendance"
        method="get"
        aria-label="Filter attendance records"
        className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/90 bg-white p-4"
      >
        <input type="hidden" name="tab" value="records" />
        {scope === 'all' && <input type="hidden" name="scope" value="all" />}
        {query.search && <input type="hidden" name="search" value={query.search} />}
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Course
          <select
            name="rc"
            defaultValue={filters.courseId ?? ''}
            className="min-h-10 min-w-48 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium"
          >
            <option value="">All courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Status
          <select
            name="rs"
            defaultValue={filters.status ?? ''}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium"
          >
            <option value="">Any status</option>
            {RECORD_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          From
          <input
            type="date"
            name="from"
            defaultValue={filters.from ?? ''}
            max={indiaToday()}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium"
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          To
          <input
            type="date"
            name="to"
            defaultValue={filters.to ?? ''}
            max={indiaToday()}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium"
          />
        </label>
        <button type="submit" className="btn-primary min-h-10 rounded-xl px-5 text-sm font-semibold cursor-pointer">
          Apply
        </button>
        {filtering && (
          <Link
            href={`/attendance?tab=records${scope === 'all' ? '&scope=all' : ''}`}
            className="inline-flex min-h-10 items-center text-sm font-semibold text-slate-700 hover:underline"
          >
            Clear filters
          </Link>
        )}
      </form>

      <RecordList
        headingLevel="h2"
        title="Attendance records"
        description={
          scope === 'mine'
            ? 'The attendance you marked, by student and course session.'
            : 'Attendance logs by student and course session, from everyone on the team.'
        }
        extraParams={filterParams}
        basePath="/attendance"
        page={query.page}
        pageSize={query.pageSize}
        keyset
        cursor={query.cursor}
        previousCursor={query.previousCursor}
        nextCursor={result.nextCursor}
        search={query.search}
      >
        <thead>
          <tr>
            <th>Student</th>
            <th>Course</th>
            <th>Date</th>
            <th>Status</th>
            <th>Marked by</th>
          </tr>
        </thead>
        <tbody>
          {result.data.map((row) => (
            <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
              <td>
                <Link href={`/students/${row.studentId}`} className="font-medium text-slate-900 hover:underline">
                  {row.studentName}
                </Link>
                <span className="ml-2 font-mono text-xs text-slate-500">#{row.studentId}</span>
              </td>
              <td className="text-slate-800">{row.courseName}</td>
              <td className="text-slate-700">{formatIndiaDate(row.sessionDate, { weekday: true })}</td>
              <td>
                <AttendanceStatusBadge status={row.status} />
              </td>
              <td className="text-slate-600 text-xs">{row.markedBy}</td>
            </tr>
          ))}
          {result.data.length === 0 && (
            <tr>
              <td colSpan={5} className="text-center py-6 text-slate-500">
                {filtering
                  ? 'No attendance records match these filters.'
                  : scope === 'mine'
                    ? 'You have not marked any attendance that matches.'
                    : 'No attendance records match this search.'}
              </td>
            </tr>
          )}
        </tbody>
      </RecordList>
    </>
  )

  // Views report every column as nullable; rows without a course or student are not reportable.
  const courseRows: CourseSummaryRow[] = (courseReports ?? []).flatMap((row) =>
    row.course_id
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
      selectedDate={day}
      roster={roster}
      courseReports={courseRows}
      studentReports={studentRows}
      courseCategoryMap={courseCategoryMap}
      assignedCourseIds={assignedCourseIds}
      pinnedCourseIds={pinnedCourseIds}
      recordsSection={recordsSection}
      recordsScope={canSeeEveryone ? scope : null}
      progress={progress}
      atRisk={insights?.atRisk ?? []}
      insights={insights?.byStudent ?? {}}
      register={register}
      insightsLoaded={!analyticsOpen || insights !== null}
    />
  )
}
