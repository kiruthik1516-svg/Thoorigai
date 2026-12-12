import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { InternalError } from '@/lib/http/errors'
import type { DashboardSummary } from '@/modules/dashboard/types'
import { listPayments } from '@/lib/server-data'
import { indiaToday } from '@/lib/dates'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { attendancePercent, isLowAttendance, tallyAttendance } from '@/lib/attendance'
import { buildCategoryMix, type CategoryMixRow } from '@/modules/dashboard/category-mix'

function safeInteger(value: unknown): number {
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new InternalError('Dashboard summary returned invalid totals.')
  return parsed
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_dashboard_summary')
  if (error) throw new InternalError('Unable to load dashboard summary.')
  if (!data || typeof data !== 'object') throw new InternalError('Dashboard summary is unavailable.')
  const summary = data as Record<string, unknown>
  const courseMix = Array.isArray(summary.courseMix)
    ? summary.courseMix.map((entry) => {
        if (!entry || typeof entry !== 'object') throw new InternalError('Dashboard course mix is invalid.')
        const row = entry as Record<string, unknown>
        return { course: String(row.course), studentCount: safeInteger(row.studentCount) }
      })
    : []
  return {
    studentCount: safeInteger(summary.studentCount),
    revenuePaise: safeInteger(summary.revenuePaise),
    gstCollectedPaise: summary.gstCollectedPaise === undefined ? undefined : safeInteger(summary.gstCollectedPaise),
    outstandingPaise: safeInteger(summary.outstandingPaise),
    eligibleCount: safeInteger(summary.eligibleCount),
    monthlyRevenuePaise: safeInteger(summary.monthlyRevenuePaise),
    courseMix,
  }
}

export async function getDashboardSummaryForPeriod(startDate: string, endDate: string): Promise<DashboardSummary> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_dashboard_summary_for_period', {
    p_start_date: startDate,
    p_end_date: endDate,
  })
  if (error) throw new InternalError('Unable to load the date-range report.')
  if (!data || typeof data !== 'object') throw new InternalError('Date-range report is unavailable.')
  const summary = data as Record<string, unknown>
  const courseMix = Array.isArray(summary.courseMix)
    ? summary.courseMix.map((entry) => {
        if (!entry || typeof entry !== 'object') throw new InternalError('Report course mix is invalid.')
        const row = entry as Record<string, unknown>
        return { course: String(row.course), studentCount: safeInteger(row.studentCount) }
      })
    : []
  return {
    studentCount: safeInteger(summary.studentCount),
    revenuePaise: safeInteger(summary.revenuePaise),
    gstCollectedPaise: summary.gstCollectedPaise === undefined ? undefined : safeInteger(summary.gstCollectedPaise),
    outstandingPaise: safeInteger(summary.outstandingPaise),
    eligibleCount: safeInteger(summary.eligibleCount),
    monthlyRevenuePaise: safeInteger(summary.monthlyRevenuePaise),
    courseMix,
  }
}

/** What the "Needs attention" panel needs beyond the student list (see modules/dashboard/attention.ts). */
export async function getAttentionInputs(): Promise<{
  certifiedRegisterIds: Set<number>
  markedToday: number
  lastMarkedDate: string | null
}> {
  const supabase = await createClient()
  const check = <T extends { error: unknown }>(result: T): T => {
    if (result.error) throw result.error
    return result
  }
  const [certified, today, last] = await Promise.all([
    // Matched on the register number: the dashboard's student list does not carry row ids.
    fetchAllRows<{ student_register_id: number | null }>((from, to) =>
      supabase.from('certificates').select('student_register_id').is('revoked_at', null).order('id').range(from, to),
    ),
    supabase
      .from('attendance')
      .select('id', { count: 'exact', head: true })
      .eq('session_date', indiaToday())
      .then(check),
    supabase.from('attendance').select('session_date').order('session_date', { ascending: false }).limit(1).then(check),
  ])
  return {
    certifiedRegisterIds: new Set(
      certified.flatMap((row) => (row.student_register_id == null ? [] : [Number(row.student_register_id)])),
    ),
    markedToday: today.count ?? 0,
    lastMarkedDate: last.data?.[0]?.session_date ? String(last.data[0].session_date) : null,
  }
}

export async function getRecentPayments() {
  const supabase = await createClient()
  return listPayments(supabase, { page: 1, pageSize: 5 })
}

export type StaffDashboardData = {
  totalStudents: number
  activeStudents: number
  todayAttendance: {
    totalMarked: number
    present: number
    absent: number
    rate: number
  }
  materialsCount: number
  assessmentCount: number
  recentAssessments: Array<{
    id: string
    title: string
    courseId: string
    courseName: string
    maxScore: number
    assessmentDate: string
  }>
  lowAttendanceStudents: Array<{
    id: string
    registerId: number
    name: string
    course: string
    phone: string | null
    totalSessions: number
    presentSessions: number
    rate: number
  }>
  categoryMix: CategoryMixRow[]
}

/** The academic figures for every course the caller can see, or only for `onlyCourses` (a staff member's own). */
export async function getStaffDashboardData(onlyCourses?: { id: string; name: string }[]): Promise<StaffDashboardData> {
  const supabase = await createClient()
  const today = indiaToday()

  type StudentRow = { id: string; register_id: number; name: string; course: string; phone: string | null }
  type SummaryRow = {
    student_id: string | null
    course_name: string | null
    sessions: number | null
    present_sessions: number | null
  }
  const check = <T extends { error: unknown }>(result: T): T => {
    if (result.error) throw result.error
    return result
  }

  const courseIds = onlyCourses?.map((course) => course.id)
  const courseNames = onlyCourses && new Set(onlyCourses.map((course) => course.name.trim().toLowerCase()))
  let assessmentQuery = supabase
    .from('assessments')
    .select('id, title, course_id, max_score, assessment_date, courses(name)', { count: 'exact' })
  let materialsQuery = supabase.from('course_materials').select('*', { count: 'exact', head: true })
  if (courseIds) {
    assessmentQuery = assessmentQuery.in('course_id', courseIds)
    materialsQuery = materialsQuery.in('course_id', courseIds)
  }

  // Unpaged selects stop at the API row cap (1000), so students and attendance totals are read in
  // pages; attendance comes pre-aggregated from attendance_summary (one row per student and course).
  const [allStudents, summaryRows, todayResult, assessmentResult, materialsResult, categoriesResult, coursesResult] =
    await Promise.all([
      fetchAllRows<StudentRow>((from, to) =>
        supabase.from('students').select('id, register_id, name, course, phone').order('register_id').range(from, to),
      ),
      fetchAllRows<SummaryRow>((from, to) =>
        supabase
          .from('attendance_summary')
          .select('student_id, course_name, sessions, present_sessions')
          .order('student_id')
          .order('course_id')
          .range(from, to),
      ),
      supabase.from('attendance').select('id, status, course_id, student_id').eq('session_date', today).then(check),
      assessmentQuery
        .order('assessment_date', { ascending: false })
        .order('id', { ascending: false })
        .limit(6)
        .then(check),
      materialsQuery.then(check),
      supabase.from('course_categories').select('id, name, duration').order('name').then(check),
      supabase.from('courses').select('id, name, duration, category_id').then(check),
    ])
  const students = courseNames
    ? allStudents.filter((s) => courseNames.has(String(s.course).trim().toLowerCase()))
    : allStudents
  const todayAttendance = (todayResult.data ?? []).filter(
    (row) => !courseIds || courseIds.includes(String(row.course_id)),
  )
  const assessments = assessmentResult.data ?? []
  const assessmentCount = assessmentResult.count
  const materialsCount = materialsResult.count
  const coursesData = (coursesResult.data ?? []).filter((c) => !courseIds || courseIds.includes(String(c.id)))
  // With a limit, categories that hold none of those courses would only add empty rows.
  const categoriesData = (categoriesResult.data ?? []).filter(
    (category) => !courseIds || coursesData.some((c) => String(c.category_id) === String(category.id)),
  )
  const studentCount = students.length

  // Attendance from a course a student has left says nothing about the one they are on now.
  const courseKey = (name: unknown) =>
    String(name ?? '')
      .trim()
      .toLowerCase()
  const currentCourse = new Map(students.map((s) => [String(s.id), courseKey(s.course)]))
  const studentAttendanceMap = new Map<string, { total: number; present: number }>()
  for (const row of summaryRows) {
    const sId = String(row.student_id)
    if (currentCourse.get(sId) !== courseKey(row.course_name)) continue
    const current = studentAttendanceMap.get(sId) || { total: 0, present: 0 }
    current.total += Number(row.sessions)
    current.present += Number(row.present_sessions)
    studentAttendanceMap.set(sId, current)
  }

  const lowAttendanceStudents = students
    .map((s) => {
      const stats = studentAttendanceMap.get(String(s.id))
      const rate = attendancePercent({ counted: stats?.total ?? 0, attended: stats?.present ?? 0 })
      return {
        id: String(s.id),
        registerId: Number(s.register_id),
        name: String(s.name),
        course: String(s.course),
        phone: s.phone ? String(s.phone) : null,
        totalSessions: stats?.total ?? 0,
        presentSessions: stats?.present ?? 0,
        rate: rate ?? 100,
      }
    })
    .filter((s) => isLowAttendance({ counted: s.totalSessions, attended: s.presentSessions }))
    .sort((a, b) => a.rate - b.rate)
    .slice(0, 10)

  // Today: Late counts as present and Exempt is left out, as everywhere else.
  const todayTally = tallyAttendance(todayAttendance.map((a) => a.status))
  const todayPresent = todayTally.attended
  const todayAbsent = todayTally.counted - todayTally.attended
  const todayTotal = todayTally.counted
  const todayRate = attendancePercent(todayTally) ?? 0

  const mappedAssessments = (assessments ?? []).map((a) => ({
    id: String(a.id),
    title: String(a.title),
    courseId: String(a.course_id),
    courseName: String(a.courses?.name ?? 'Course'),
    maxScore: Number(a.max_score),
    assessmentDate: String(a.assessment_date),
  }))

  const categoryMix = buildCategoryMix({
    categories: categoriesData.map((c) => ({ id: String(c.id), name: String(c.name), duration: c.duration })),
    courses: coursesData.map((c) => ({
      name: String(c.name),
      categoryId: c.category_id ? String(c.category_id) : null,
    })),
    studentCourses: students.map((s) => s.course),
  })

  return {
    totalStudents: studentCount,
    activeStudents: students.length,
    todayAttendance: {
      totalMarked: todayTotal,
      present: todayPresent,
      absent: todayAbsent,
      rate: todayRate,
    },
    materialsCount: materialsCount ?? 0,
    assessmentCount: assessmentCount ?? 0,
    recentAssessments: mappedAssessments,
    lowAttendanceStudents,
    categoryMix,
  }
}
