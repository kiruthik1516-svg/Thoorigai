import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { normalizeJoined } from '@/lib/supabase/relations'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { selectStudents } from '@/lib/supabase/students'
import { studentFromRow, paymentFromRow, withoutMoney, PAYMENT_PARTS_SELECT } from '@/lib/server-data'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import type { Student, Payment } from '@/lib/types'
import { isPassingScore } from '@/lib/grading'

/** Every student the caller can see. Staff never receive fees, paid amounts or paid status. */
export async function getAllStudents(): Promise<Student[]> {
  const [{ role }, supabase] = await Promise.all([getCurrentProfile(), createClient()])
  const withFees = can(role, 'payments', 'read')
  const rows = await fetchAllRows<Record<string, unknown>>((from, to) =>
    selectStudents(supabase, { withFees }).order('register_id', { ascending: true }).range(from, to),
  )
  const students = rows.map(studentFromRow)
  return withFees ? students : students.map(withoutMoney)
}

/** Every payment that counts (cancelled invoices are left out). Admin only through RLS. */
export async function getAllPayments(): Promise<Payment[]> {
  const supabase = await createClient()
  const rows = await fetchAllRows<Record<string, unknown>>((from, to) =>
    supabase
      .from('payments')
      .select(
        `
          id, student_id, student_register_id, method, amount, invoice, payment_date,
          transaction_id, custom_note, payment_type, instance_number, gst_rate, cgst, sgst,
          gst_inclusive, taxable_value, grand_total, cancelled_at,
          students!payments_student_id_fkey ( id, name, course ),
          ${PAYMENT_PARTS_SELECT}
        `,
      )
      .is('cancelled_at', null)
      .order('payment_date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to),
  )
  return rows.map((row) => {
    const student = normalizeJoined(row.students as Record<string, unknown> | Record<string, unknown>[] | null)
    return paymentFromRow({ ...row, student_name: student?.name })
  })
}

export type AttendanceReportItem = {
  id: string
  sessionDate: string
  status: 'Present' | 'Absent' | 'Exempt' | 'Late' | 'Excused'
  studentId: string
  studentName: string
  studentRegisterId: number
  courseId: string
  courseName: string
}

export type AssessmentReportItem = {
  id: string
  title: string
  courseId: string
  courseName: string
  maxScore: number
  assessmentDate: string
  resultsCount: number
  /** Average raw mark, out of maxScore (0 when nothing is graded). */
  avgScore: number
  /** Average as a share of maxScore, 0–100 and unrounded; null when nothing is graded or maxScore is 0. */
  avgPercent: number | null
  passCount: number
  failCount: number
}

/** One student's graded result; the assessment's title, course and max score are in assessmentRecords. */
export type ResultReportItem = {
  id: string
  assessmentId: string
  studentId: string
  studentName: string
  studentRegisterId: number
  score: number
}

export type AcademicReportData = {
  attendanceRecords: AttendanceReportItem[]
  assessmentRecords: AssessmentReportItem[]
  /** Graded results for the assessments in assessmentRecords. */
  resultRecords: ResultReportItem[]
}

type AttendanceRow = {
  id: string
  session_date: string
  status: string
  course_id: string
  student_id: string
  students: unknown
  courses: unknown
}
type AssessmentRow = {
  id: string
  title: string
  max_score: number
  assessment_date: string
  course_id: string
  courses: unknown
}
type ResultRow = { id: string; assessment_id: string; student_id: string; score: number; students: unknown }

/**
 * Attendance and assessment data for the reports. Every row is read (in pages), so long date
 * ranges are complete; optional bounds keep the payload to the period being viewed.
 */
export async function getStaffAcademicReportData(
  range: { startDate?: string; endDate?: string } = {},
): Promise<AcademicReportData> {
  const supabase = await createClient()

  const [attendanceRows, assessmentRows, resultRows] = await Promise.all([
    fetchAllRows<AttendanceRow>((from, to) => {
      let query = supabase
        .from('attendance')
        .select('id, session_date, status, course_id, student_id, students(register_id, name), courses(name)')
      if (range.startDate) query = query.gte('session_date', range.startDate)
      if (range.endDate) query = query.lte('session_date', range.endDate)
      return query.order('session_date', { ascending: false }).order('id', { ascending: false }).range(from, to)
    }),
    fetchAllRows<AssessmentRow>((from, to) => {
      let query = supabase.from('assessments').select('id, title, max_score, assessment_date, course_id, courses(name)')
      if (range.startDate) query = query.gte('assessment_date', range.startDate)
      if (range.endDate) query = query.lte('assessment_date', range.endDate)
      return query.order('assessment_date', { ascending: false }).order('id', { ascending: false }).range(from, to)
    }),
    // Only results whose assessment falls in the window (inner join, filtered on the assessment's date).
    fetchAllRows<ResultRow>((from, to) => {
      let query = supabase
        .from('assessment_results')
        .select('id, assessment_id, student_id, score, assessments!inner(assessment_date), students(register_id, name)')
      if (range.startDate) query = query.gte('assessments.assessment_date', range.startDate)
      if (range.endDate) query = query.lte('assessments.assessment_date', range.endDate)
      return query.order('id').range(from, to)
    }),
  ])

  const resultsByAssessment = new Map<string, number[]>()
  for (const res of resultRows) {
    const aId = String(res.assessment_id)
    const list = resultsByAssessment.get(aId) || []
    list.push(Number(res.score))
    resultsByAssessment.set(aId, list)
  }

  const assessmentRecords: AssessmentReportItem[] = assessmentRows.map((row) => {
    const course = normalizeJoined(row.courses as { name?: string } | { name?: string }[] | null)
    const scores = resultsByAssessment.get(String(row.id)) || []
    const resultsCount = scores.length
    const maxScore = Number(row.max_score)
    const mean = resultsCount > 0 ? scores.reduce((a, b) => a + b, 0) / resultsCount : 0
    const avgScore = Math.round(mean * 10) / 10
    const avgPercent = resultsCount > 0 && maxScore > 0 ? (mean / maxScore) * 100 : null
    const passCount = scores.filter((s) => isPassingScore(s, maxScore)).length
    return {
      id: String(row.id),
      title: String(row.title),
      courseId: String(row.course_id),
      courseName: String(course?.name ?? 'Course'),
      maxScore,
      assessmentDate: String(row.assessment_date),
      resultsCount,
      avgScore,
      avgPercent,
      passCount,
      failCount: resultsCount - passCount,
    }
  })

  const attendanceRecords: AttendanceReportItem[] = attendanceRows.map((row) => {
    const student = normalizeJoined(
      row.students as { register_id?: number; name?: string } | { register_id?: number; name?: string }[] | null,
    )
    const course = normalizeJoined(row.courses as { name?: string } | { name?: string }[] | null)
    return {
      id: String(row.id),
      sessionDate: String(row.session_date),
      status: (row.status === 'Excused' ? 'Exempt' : row.status) as AttendanceReportItem['status'],
      studentId: String(row.student_id),
      studentName: String(student?.name ?? 'Unknown'),
      studentRegisterId: Number(student?.register_id ?? 0),
      courseId: String(row.course_id),
      courseName: String(course?.name ?? 'Course'),
    }
  })

  const resultRecords: ResultReportItem[] = resultRows.map((row) => {
    const student = normalizeJoined(
      row.students as { register_id?: number; name?: string } | { register_id?: number; name?: string }[] | null,
    )
    return {
      id: String(row.id),
      assessmentId: String(row.assessment_id),
      studentId: String(row.student_id),
      studentName: String(student?.name ?? 'Unknown'),
      studentRegisterId: Number(student?.register_id ?? 0),
      score: Number(row.score),
    }
  })

  return { attendanceRecords, assessmentRecords, resultRecords }
}
