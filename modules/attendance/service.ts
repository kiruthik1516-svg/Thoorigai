import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { normalizeJoined } from '@/lib/supabase/relations'
import { lookupProfileNames } from '@/lib/supabase/profile-names'
import { decodeCursor, encodeCursor } from '@/lib/pagination'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { LOW_ATTENDANCE_PERCENT } from '@/lib/attendance'
import { addDaysIso } from '@/lib/dates'
import { normalizeCourseName } from '@/lib/courses/match'
import { likePattern } from '@/lib/server-data'
import {
  atRiskStudents,
  buildInsights,
  buildRegister,
  insightKey,
  type AtRiskStudent,
  type AttendanceMark,
  type MonthlyRegister,
  type StudentInsight,
  type SummaryRow,
} from '@/modules/attendance/insights'

export async function listAttendancePage(options: {
  page: number
  pageSize: number
  search: string
  sort: string
  direction: 'asc' | 'desc'
  keyset?: boolean
  cursor?: string
  /** Only the attendance this person marked (profile id). */
  markedBy?: string
  courseId?: string
  status?: 'Present' | 'Absent' | 'Exempt' | 'Late'
  /** First and last session day to include (YYYY-MM-DD). */
  from?: string
  to?: string
}) {
  const supabase = await createClient()
  const offset = (options.page - 1) * options.pageSize
  const search = (options.search ?? '')
    .trim()
    .slice(0, 100)
    .replace(/[\\%_,()]/g, ' ')
    .trim()
  // With a search the student embed must be !inner; otherwise the filter only blanks the embedded
  // student and every attendance row is still returned.
  const studentEmbed = search ? 'students!inner' : 'students'
  let query = supabase
    .from('attendance')
    .select(
      `id,student_id,course_id,session_date,status,marked_by,${studentEmbed}(register_id,name),courses(name)`,
      options.keyset ? undefined : { count: 'exact' },
    )
  const cursorSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), id: z.guid() })
  if (options.keyset && options.cursor) {
    const cursor = decodeCursor(options.cursor, cursorSchema)
    query = query.or(`session_date.lt.${cursor.date},and(session_date.eq.${cursor.date},id.lt.${cursor.id})`)
  }
  if (options.markedBy) query = query.eq('marked_by', options.markedBy)
  if (options.courseId) query = query.eq('course_id', options.courseId)
  // Exempt marks are stored as Exempt or, in older rows, Excused.
  if (options.status === 'Exempt') query = query.in('status', ['Exempt', 'Excused'])
  else if (options.status) query = query.eq('status', options.status)
  if (options.from) query = query.gte('session_date', options.from)
  if (options.to) query = query.lte('session_date', options.to)
  if (search) {
    query = query.or(`name.ilike.%${search}%,phone.ilike.%${search}%`, { referencedTable: 'students' })
  }
  const orderedQuery = options.keyset
    ? query
        .order('session_date', { ascending: false })
        .order('id', { ascending: false })
        .limit(options.pageSize + 1)
    : query
        .order('session_date', { ascending: options.direction === 'asc' })
        .order('id', { ascending: options.direction === 'asc' })
        .range(offset, offset + options.pageSize - 1)
  const { data: rawData, error, count } = await orderedQuery
  if (error) throw error
  const hasMore = Boolean(options.keyset && rawData && rawData.length > options.pageSize)
  const data = options.keyset ? (rawData ?? []).slice(0, options.pageSize) : rawData
  const markers = await lookupProfileNames(
    supabase,
    (data ?? []).map((row) => (row.marked_by ? String(row.marked_by) : null)),
  )
  return {
    totalCount: count ?? 0,
    ...(options.keyset
      ? {
          hasMore,
          nextCursor:
            hasMore && data?.length
              ? encodeCursor({ date: String(data[data.length - 1].session_date), id: String(data[data.length - 1].id) })
              : null,
        }
      : {}),
    data: (data ?? []).map((row) => {
      const student = normalizeJoined(row.students)
      const course = normalizeJoined(row.courses)
      const marker = row.marked_by ? markers.get(String(row.marked_by)) : undefined
      return {
        id: String(row.id),
        studentId: Number(student?.register_id),
        studentName: String(student?.name ?? ''),
        courseId: String(row.course_id),
        courseName: String(course?.name ?? ''),
        sessionDate: String(row.session_date),
        status: String(row.status),
        markedBy: marker?.fullName ? String(marker.fullName) : '—',
      }
    }),
  }
}

export type CourseProgress = {
  courseId: string
  enrolled: number
  marked: number
  present: number
  absent: number
  exempt: number
}

/** For one day: how many of each course's students have a mark. Courses and students match by name, as the roster does. */
export async function getMarkingProgress(
  supabase: SupabaseClient,
  courses: { id: string; name: string }[],
  date: string,
): Promise<Record<string, CourseProgress>> {
  if (courses.length === 0) return {}
  const ids = courses.map((c) => c.id)
  const [{ data: students, error: studentError }, { data: marks, error: markError }] = await Promise.all([
    supabase.from('students').select('course').limit(5000),
    supabase.from('attendance').select('course_id,status').eq('session_date', date).in('course_id', ids).limit(5000),
  ])
  if (studentError) throw studentError
  if (markError) throw markError
  const enrolledByName = new Map<string, number>()
  for (const row of students ?? []) {
    const name = normalizeCourseName(String(row.course ?? ''))
    enrolledByName.set(name, (enrolledByName.get(name) ?? 0) + 1)
  }
  const result: Record<string, CourseProgress> = {}
  for (const course of courses) {
    result[course.id] = {
      courseId: course.id,
      enrolled: enrolledByName.get(normalizeCourseName(course.name)) ?? 0,
      marked: 0,
      present: 0,
      absent: 0,
      exempt: 0,
    }
  }
  for (const mark of marks ?? []) {
    const progress = result[String(mark.course_id)]
    if (!progress) continue
    progress.marked += 1
    const status = String(mark.status)
    if (status === 'Present' || status === 'Late') progress.present += 1
    else if (status === 'Absent') progress.absent += 1
    else progress.exempt += 1
  }
  return result
}

export type AttendanceInsights = {
  atRisk: AtRiskStudent[]
  /** Strip, streak and trend for each student of the selected course, by `courseId:registerId`. */
  byStudent: Record<string, StudentInsight>
}

/** Students to call (low rate or a long absence streak) across every course, and the recent pattern of one course. */
export async function getAttendanceInsights(
  supabase: SupabaseClient,
  today: string,
  selectedCourseId?: string,
): Promise<AttendanceInsights> {
  const [{ data: rawMarks, error: markError }, { data: rawSummary, error: summaryError }] = await Promise.all([
    supabase
      .from('attendance')
      .select('course_id,session_date,status,students!attendance_student_id_fkey(register_id,name),courses(name)')
      .gte('session_date', addDaysIso(today, -59))
      .order('session_date', { ascending: false })
      .limit(8000),
    supabase
      .from('attendance_summary')
      .select('course_id,course_name,register_id,student_name,sessions,present_sessions,attendance_percent')
      .limit(3000),
  ])
  if (markError) throw markError
  if (summaryError) throw summaryError

  const marks: AttendanceMark[] = (rawMarks ?? []).flatMap((row) => {
    const student = normalizeJoined(row.students)
    if (!student) return []
    return [
      {
        registerId: Number(student.register_id),
        studentName: String(student.name ?? ''),
        courseId: String(row.course_id),
        courseName: String(normalizeJoined(row.courses)?.name ?? ''),
        sessionDate: String(row.session_date),
        status: String(row.status),
      },
    ]
  })
  const insights = buildInsights(marks, today)

  const summary: SummaryRow[] = (rawSummary ?? []).flatMap((row) =>
    row.course_id && row.register_id !== null
      ? [
          {
            courseId: String(row.course_id),
            courseName: String(row.course_name ?? ''),
            registerId: Number(row.register_id),
            studentName: String(row.student_name ?? ''),
            sessions: Number(row.sessions ?? 0),
            presentSessions: Number(row.present_sessions ?? 0),
            percent: Number(row.attendance_percent ?? 0),
          },
        ]
      : [],
  )

  // Phones only for the students who made the list, so the call link is there when someone needs it.
  const flagged = atRiskStudents(summary, insights, new Map(), LOW_ATTENDANCE_PERCENT)
  const phones = new Map<number, string | null>()
  if (flagged.length > 0) {
    const { data: phoneRows, error: phoneError } = await supabase
      .from('students')
      .select('register_id,phone')
      .in(
        'register_id',
        flagged.map((row) => row.registerId),
      )
    if (phoneError) throw phoneError
    for (const row of phoneRows ?? []) phones.set(Number(row.register_id), row.phone ? String(row.phone) : null)
  }

  const byStudent: Record<string, StudentInsight> = {}
  if (selectedCourseId) {
    for (const [key, insight] of insights) {
      if (key.startsWith(`${selectedCourseId}:`)) byStudent[key] = insight
    }
  }
  return {
    atRisk: atRiskStudents(summary, insights, phones, LOW_ATTENDANCE_PERCENT),
    byStudent,
  }
}

/** One course's register for a month (YYYY-MM): every enrolled student against the days a mark was made. */
export async function getMonthlyRegister(
  supabase: SupabaseClient,
  course: { id: string; name: string },
  month: string,
): Promise<MonthlyRegister> {
  const first = `${month}-01`
  const next = new Date(`${first}T00:00:00.000Z`)
  next.setUTCMonth(next.getUTCMonth() + 1)
  const [{ data: students, error: studentError }, { data: marks, error: markError }] = await Promise.all([
    supabase
      .from('students')
      .select('register_id,name')
      .ilike('course', likePattern(course.name.trim()).slice(1, -1))
      .order('name')
      .limit(1000),
    supabase
      .from('attendance')
      .select('session_date,status,students!attendance_student_id_fkey(register_id)')
      .eq('course_id', course.id)
      .gte('session_date', first)
      .lt('session_date', next.toISOString().slice(0, 10))
      .limit(10000),
  ])
  if (studentError) throw studentError
  if (markError) throw markError
  return buildRegister(
    (students ?? []).map((s) => ({ registerId: Number(s.register_id), name: String(s.name) })),
    (marks ?? []).flatMap((m) => {
      const student = normalizeJoined(m.students)
      return student
        ? [{ registerId: Number(student.register_id), sessionDate: String(m.session_date), status: String(m.status) }]
        : []
    }),
    month,
  )
}

/** The month (YYYY-MM) of a course's most recent attendance mark, or null when nothing has been marked. */
export async function latestAttendanceMonth(supabase: SupabaseClient, courseId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('attendance')
    .select('session_date')
    .eq('course_id', courseId)
    .order('session_date', { ascending: false })
    .limit(1)
  if (error) throw error
  const date = data?.[0]?.session_date
  return date ? String(date).slice(0, 7) : null
}
