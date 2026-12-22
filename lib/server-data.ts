import type { SupabaseClient } from '@supabase/supabase-js'
import type { Payment, PaymentPart, Student } from '@/lib/types'
import { captureError } from '@/lib/errorReporting'
import { normalizeJoined } from '@/lib/supabase/relations'
import { pagePagination } from '@/lib/pagination'
import { selectStudents } from '@/lib/supabase/students'
import { paiseToRupees } from '@/lib/money'
import { decodeCursor, encodeCursor } from '@/lib/pagination'
import { z } from 'zod'
import { formatIndiaDate, indiaToday, isIsoDate } from '@/lib/dates'
import { endedBefore } from '@/lib/batch-schedule'

export function studentFromRow(row: Record<string, unknown>): Student {
  const total = paiseToRupees(Number(row.total ?? 0))
  const paid = paiseToRupees(Number(row.paid ?? 0))
  return {
    registerId: Number(row.register_id),
    name: String(row.name),
    course: String(row.course),
    batch: String(row.batch),
    batchStartDate: row.batch_start_date ? String(row.batch_start_date).slice(0, 10) : undefined,
    batchEndDate: row.batch_end_date ? String(row.batch_end_date).slice(0, 10) : undefined,
    classDays: Array.isArray(row.class_days) ? row.class_days.map(Number) : undefined,
    total,
    paid,
    phone: String(row.phone ?? ''),
    status: paid >= total ? 'Fully Paid' : 'Pending',
    gender: row.gender === 'Male' || row.gender === 'Female' || row.gender === 'Others' ? row.gender : undefined,
    dob: row.dob ? String(row.dob) : undefined,
    altPhone: row.alt_phone ? String(row.alt_phone) : undefined,
    maritalStatus: row.marital_status ? String(row.marital_status) : undefined,
    email: row.email ? String(row.email) : undefined,
    country: row.country ? String(row.country) : undefined,
    state: row.state ? String(row.state) : undefined,
    city: row.city ? String(row.city) : undefined,
    area: row.area ? String(row.area) : undefined,
    studentSource: row.lead_source ? String(row.lead_source) : undefined,
    /** Free-form admin comments */
    comments: row.comments ? String(row.comments) : undefined,
    /** Tags (Python, Java, Marketing, etc.) */
    knowledgeTags: Array.isArray(row.knowledge_tags) ? row.knowledge_tags : undefined,
    createdAt: row.created_at ? String(row.created_at) : undefined,
  }
}

/**
 * Staff do not see money (fees, paid amounts or paid status). Blank those fields on the server so
 * they never reach the page; screens check moneyHidden to leave the columns out.
 */
export function withoutMoney(student: Student): Student {
  return { ...student, total: 0, paid: 0, status: 'Pending', moneyHidden: true }
}

/** LIKE pattern for user text: escapes %, _ and \ so they match literally (F-36). */
export function likePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, (match) => `\\${match}`)}%`
}

/** Course name from an embedded `students(course)` join, which PostgREST returns as an object or a one-item array. */
/** The search text as a register number, or null: a phone number is too big for that column. */
function asRegisterNumber(text: string): number | null {
  return /^\d{1,9}$/.test(text) ? Number(text) : null
}

function joinedStudentCourse(students: unknown): string | undefined {
  const joined = Array.isArray(students) ? students[0] : students
  if (!joined || typeof joined !== 'object') return undefined
  const course = (joined as { course?: unknown }).course
  return course ? String(course) : undefined
}

/**
 * The embedded `payment_parts(position, method, amount, transaction_id)` of a payment row, in order, amounts
 * in rupees. Undefined when the row was selected without them.
 */
function partsFromRow(raw: unknown): PaymentPart[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  return raw
    .filter((part): part is Record<string, unknown> => Boolean(part) && typeof part === 'object')
    .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
    .map((part) => ({
      method: String(part.method),
      amount: paiseToRupees(Number(part.amount ?? 0)),
      ...(part.transaction_id ? { transactionId: String(part.transaction_id) } : {}),
    }))
}

/** What a payment select must ask for to know how it was paid. */
export const PAYMENT_PARTS_SELECT = 'payment_parts ( position, method, amount, transaction_id )'

export function paymentFromRow(row: Record<string, unknown>): Payment {
  const amount = paiseToRupees(Number(row.amount ?? 0))
  const cgst = paiseToRupees(Number(row.cgst ?? 0))
  const sgst = paiseToRupees(Number(row.sgst ?? 0))
  const gstRate = Number(row.gst_rate ?? row.gstRate ?? 0)
  // F-07: the stored flag decides the invoice maths; never re-derive it from the course today.
  const gstInclusive = Boolean(row.gst_inclusive)
  const amountPaise = Number(row.amount ?? 0)
  const gstPaise = Number(row.cgst ?? 0) + Number(row.sgst ?? 0)
  const taxablePaise =
    row.taxable_value != null ? Number(row.taxable_value) : gstInclusive ? amountPaise - gstPaise : amountPaise
  const totalPaise =
    row.grand_total != null ? Number(row.grand_total) : gstInclusive ? amountPaise : amountPaise + gstPaise
  const base: Payment = {
    gstInclusive,
    taxableValue: paiseToRupees(taxablePaise),
    grandTotal: paiseToRupees(totalPaise),
    id: String(row.id),
    student: String(row.student_name ?? row.student ?? ''),
    method: String(row.method),
    parts: partsFromRow(row.payment_parts),
    date: formatIndiaDate((row.payment_date ?? row.date) ? String(row.payment_date ?? row.date) : new Date()),
    // ISO date (YYYY-MM-DD) for forms and printing; `date` above is the display form.
    paymentDate: row.payment_date ? String(row.payment_date).slice(0, 10) : undefined,
    amount,
    invoice: String(row.invoice ?? ''),
    studentId: Number(row.student_register_id ?? row.student_id),
    course: joinedStudentCourse(row.students),
    verification_code: row.verification_code ? String(row.verification_code) : undefined,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : undefined,
    cancelReason: row.cancel_reason ? String(row.cancel_reason) : undefined,
    paymentType: row.payment_type ? String(row.payment_type) : undefined,
    instanceNumber:
      row.instance_number !== undefined && row.instance_number !== null ? Number(row.instance_number) : undefined,
    instance:
      row.instance_number !== undefined && row.instance_number !== null ? Number(row.instance_number) : undefined,
  }
  if (
    cgst > 0 ||
    sgst > 0 ||
    row.transaction_id !== undefined ||
    row.custom_note !== undefined ||
    row.payment_type !== undefined ||
    row.instance_number !== undefined ||
    gstRate > 0
  ) {
    return {
      ...base,
      cgst,
      sgst,
      gstRate: gstRate > 0 ? gstRate : undefined,
      transactionId: row.transaction_id ? String(row.transaction_id) : undefined,
      customNote: row.custom_note ? String(row.custom_note) : undefined,
      paymentType: row.payment_type ? String(row.payment_type) : undefined,
      instanceNumber:
        row.instance_number !== undefined && row.instance_number !== null ? Number(row.instance_number) : undefined,
      instance:
        row.instance_number !== undefined && row.instance_number !== null ? Number(row.instance_number) : undefined,
    }
  }
  return base
}

export type StudentPaymentFilter = 'paid' | 'due'
/** 'current' is running plus upcoming: everyone whose batch has not ended. */
export type StudentBatchFilter = 'current' | 'running' | 'upcoming' | 'ended' | 'all'
export type StudentCertificateFilter = 'eligible' | 'certified' | 'not-eligible'
const NO_STUDENT_ID = '00000000-0000-0000-0000-000000000000'

export async function listStudents(
  supabaseClient: SupabaseClient,
  options: {
    page?: number
    pageSize?: number
    search?: string
    sort?: 'register_id' | 'name' | 'created_at'
    direction?: 'asc' | 'desc'
    categoryId?: string
    course?: string
    /** Limit to students of these courses (a staff member's own), on top of any other filter. */
    onlyCourses?: string[]
    /** Fee status: everything paid ('paid') or a balance still due ('due'). Managers only. */
    payment?: StudentPaymentFilter
    /** Certificate state: finished and paid in full with none issued, holding one, or not yet paid. Managers only. */
    certificate?: StudentCertificateFilter
    /** Which batches to list: not yet ended (running and upcoming), only running, only upcoming, only ended, or all. */
    batchStatus?: StudentBatchFilter
    /** Today in India (YYYY-MM-DD), for the batch status; defaults to now. */
    today?: string
    /** Admins and moderators: include total, paid and status (staff cannot read them). */
    withFees?: boolean
  } = {},
) {
  const page = options.page ?? 1
  const pageSize = options.pageSize ?? 25
  const pagination = pagePagination(page, pageSize)

  const search = options.search?.trim().slice(0, 100)
  const safeSearch = search ? search.replace(/[\\%_,()]/g, ' ').trim() : ''

  // Looked up once; each query below is built from them (a builder is used up by its first await).
  let courseNames: string[] | null = null
  if (options.course && options.course.trim()) {
    const courseQueryVal = options.course.trim().slice(0, 160)
    // F-36: never interpolate the filter into .or(); each lookup passes it as a single value.
    const [{ data: byId }, { data: byName }] = await Promise.all([
      supabaseClient.from('courses').select('id, name').eq('id', courseQueryVal),
      supabaseClient.from('courses').select('id, name').ilike('name', likePattern(courseQueryVal)),
    ])
    const courseTerms = new Set<string>([courseQueryVal])
    for (const mc of [...(byId ?? []), ...(byName ?? [])]) {
      if (mc.name) courseTerms.add(mc.name)
      if (mc.id) courseTerms.add(mc.id)
    }
    courseNames = Array.from(courseTerms)
  } else if (options.categoryId && options.categoryId.trim()) {
    const { data: coursesInCategory, error: catError } = await supabaseClient
      .from('courses')
      .select('name')
      .eq('category_id', options.categoryId.trim())
    if (catError) throw catError
    const names = (coursesInCategory ?? []).map((c) => c.name)
    courseNames = names.length > 0 ? names : ['__no_matching_course__']
  }

  // Fee-based filters need the fee columns, which only managers read; for anyone else they are ignored.
  let certified: string[] = []
  if (options.withFees && (options.certificate === 'certified' || options.certificate === 'eligible')) {
    const { data: held, error: heldError } = await supabaseClient
      .from('certificates')
      .select('student_id')
      .is('revoked_at', null)
    if (heldError) throw heldError
    certified = Array.from(new Set((held ?? []).map((row) => String(row.student_id))))
  }

  const today = options.today && isIsoDate(options.today) ? options.today : indiaToday()

  // Every filter except the batch status, so the ended count can match what is on screen.
  const filtered = (count?: 'exact') => {
    let query = selectStudents(supabaseClient, { withFees: options.withFees ?? false, count })
    if (safeSearch) {
      const number = asRegisterNumber(safeSearch)
      const registerId = number === null ? '' : `,register_id.eq.${number}`
      query = query.or(`name.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%${registerId}`)
    }
    if (courseNames) query = query.in('course', courseNames)
    if (options.onlyCourses) query = query.in('course', options.onlyCourses)
    if (options.withFees) {
      if (options.payment === 'paid') query = query.eq('status', 'Fully Paid')
      if (options.payment === 'due') query = query.eq('status', 'Pending')
      if (options.certificate === 'not-eligible') {
        query = query.eq('status', 'Pending')
      } else if (options.certificate === 'certified') {
        query = certified.length > 0 ? query.in('id', certified) : query.eq('id', NO_STUDENT_ID)
      } else if (options.certificate === 'eligible') {
        // Finished means the end date has passed (the dashboard's "to certify" rule); none recorded is not finished.
        query = query.eq('status', 'Fully Paid').lt('batch_end_date', today)
        // ids are UUIDs read from the database, so they are safe to list in the filter.
        if (certified.length > 0) query = query.not('id', 'in', `(${certified.join(',')})`)
      }
    }
    return query
  }

  // Batch status, judged on the day given (India time): an ended batch is past its end date and the grace period.
  const cutoff = endedBefore(today)
  const batchStatus = options.batchStatus ?? 'all'
  let query = filtered('exact')
  if (batchStatus === 'ended') {
    query = query.lt('batch_end_date', cutoff)
  } else if (batchStatus !== 'all') {
    // Not ended: no end date known, or the end date plus the grace period is still ahead.
    query = query.or(`batch_end_date.is.null,batch_end_date.gte.${cutoff}`)
    if (batchStatus === 'running') query = query.lte('batch_start_date', today)
    if (batchStatus === 'upcoming') query = query.gt('batch_start_date', today)
  }

  // How many ended students the current view leaves out, so the page can offer them.
  const endedHidden = async () => {
    if (batchStatus === 'ended' || batchStatus === 'all') return 0
    const { count, error } = await filtered('exact').lt('batch_end_date', cutoff).range(0, 0)
    if (error) throw error
    return count ?? 0
  }

  const [{ data, error, count }, hiddenEnded] = await Promise.all([
    query
      .order(options.sort ?? 'register_id', { ascending: options.direction === 'asc' })
      // F-36: unique tiebreaker so offset pages never repeat or skip rows.
      .order('register_id', { ascending: options.direction === 'asc' })
      .range(pagination.offset, pagination.offset + pagination.limit - 1),
    endedHidden(),
  ])

  if (error) throw error
  return {
    endedHidden: hiddenEnded,
    data: (data ?? []).map(studentFromRow),
    count: data?.length ?? 0,
    page,
    pageSize,
    totalCount: count ?? 0,
  }
}

export async function listPayments(
  supabaseClient: SupabaseClient,
  options: {
    page?: number
    pageSize?: number
    search?: string
    studentId?: number
    date?: string
    startDate?: string
    endDate?: string
    sort?: 'payment_date' | 'amount' | 'invoice'
    direction?: 'asc' | 'desc'
    keyset?: boolean
    cursor?: string
  } = {},
) {
  const page = options.page ?? 1
  const pageSize = options.pageSize ?? 25
  const pagination = pagePagination(page, pageSize)

  let query = supabaseClient.from('payments').select(
    `
      id, student_id, student_register_id, method, amount, invoice, payment_date,
      transaction_id, custom_note, payment_type, instance_number, gst_rate, cgst, sgst,
      gst_inclusive, taxable_value, grand_total, cancelled_at, cancel_reason,
      students!payments_student_id_fkey ( id, name, course ),
      ${PAYMENT_PARTS_SELECT}
    `,
    options.keyset ? undefined : { count: 'exact' },
  )
  const paymentCursorSchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  })
  if (options.keyset && options.cursor) {
    const cursor = decodeCursor(options.cursor, paymentCursorSchema)
    query = query.or(`payment_date.lt.${cursor.date},and(payment_date.eq.${cursor.date},id.lt.${cursor.id})`)
  }
  if (options.studentId !== undefined) query = query.eq('student_register_id', options.studentId)
  if (options.date && /^\d{4}-\d{2}-\d{2}$/.test(options.date)) {
    query = query.eq('payment_date', options.date)
  } else {
    const rawFrom = options.startDate && /^\d{4}-\d{2}-\d{2}$/.test(options.startDate) ? options.startDate : undefined
    const rawTo = options.endDate && /^\d{4}-\d{2}-\d{2}$/.test(options.endDate) ? options.endDate : undefined
    const fromDate = rawFrom && rawTo && rawFrom > rawTo ? rawTo : rawFrom
    const toDate = rawFrom && rawTo && rawFrom > rawTo ? rawFrom : rawTo
    if (fromDate) query = query.gte('payment_date', fromDate)
    if (toDate) query = query.lte('payment_date', toDate)
  }
  const search = options.search?.trim().slice(0, 100)
  if (search) {
    const safeSearch = search.replace(/[\\%_,()]/g, ' ').trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(safeSearch)) query = query.eq('payment_date', safeSearch)
    else {
      const matchingStudentIds: number[] = []
      const number = asRegisterNumber(safeSearch)
      if (number !== null) matchingStudentIds.push(number)
      const { data: students, error: studentSearchError } = await supabaseClient
        .from('students')
        .select('register_id')
        .or(`name.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%`)
        .limit(100)
      if (studentSearchError) throw studentSearchError
      matchingStudentIds.push(...(students ?? []).map((student) => Number(student.register_id)))
      const studentFilter = matchingStudentIds.length
        ? `,student_register_id.in.(${[...new Set(matchingStudentIds)].join(',')})`
        : ''
      query = query.or(`invoice.ilike.%${safeSearch}%${studentFilter}`)
    }
  }
  const orderedQuery = options.keyset
    ? query
        .order('payment_date', { ascending: false })
        .order('id', { ascending: false })
        .limit(pageSize + 1)
    : query
        .order(options.sort ?? 'payment_date', { ascending: options.direction === 'asc' })
        // Unique tiebreaker so same-day payments never repeat or skip between pages.
        .order('id', { ascending: options.direction === 'asc' })
        .range(pagination.offset, pagination.offset + pagination.limit - 1)
  const { data: rawData, error, count } = await orderedQuery

  if (error) throw error
  const hasMore = Boolean(options.keyset && rawData && rawData.length > pageSize)
  const data = options.keyset ? (rawData ?? []).slice(0, pageSize) : rawData
  const paymentIds = (data ?? []).map((row) => String(row.id))
  const { data: documents, error: documentError } = paymentIds.length
    ? await supabaseClient
        .from('verifiable_documents')
        .select('reference_id,verification_code')
        .eq('doc_type', 'invoice')
        .in('reference_id', paymentIds)
    : { data: [], error: null }
  if (documentError) throw documentError
  const verificationCodes = new Map(
    (documents ?? []).map((document) => [document.reference_id, document.verification_code]),
  )
  return {
    data: (data ?? []).map((row) => {
      const student = normalizeJoined(row.students)
      return paymentFromRow({
        ...row,
        student_name: student?.name,
        verification_code: verificationCodes.get(String(row.id)),
      })
    }),
    count: data?.length ?? 0,
    page,
    pageSize,
    totalCount: count ?? 0,
    ...(options.keyset
      ? {
          hasMore,
          nextCursor:
            hasMore && data?.length
              ? encodeCursor({ date: String(data[data.length - 1].payment_date), id: String(data[data.length - 1].id) })
              : null,
        }
      : {}),
  }
}

export type CertificateRow = {
  id: string
  certificate_id: string
  student_id: string
  student_register_id: number
  course_name: string
  student_name: string
  start_date?: string
  end_date?: string
  issue_date: string
  skills?: string[]
  director_name?: string
  trainer_name?: string
  custom_note?: string
  issued_at: string
  verification_code?: string
  revoked_at?: string | null
  revoke_reason?: string | null
}

export async function listCertificates(
  supabaseClient: SupabaseClient,
  options: {
    page?: number
    pageSize?: number
    search?: string
    sort?: 'issue_date' | 'student_name' | 'certificate_id'
    direction?: 'asc' | 'desc'
    categoryId?: string
    course?: string
  } = {},
) {
  const page = options.page ?? 1
  const pageSize = options.pageSize ?? 25
  const pagination = pagePagination(page, pageSize)
  let query = supabaseClient.from('certificates').select('*', { count: 'exact' })
  if (options.search) {
    const safeSearch = options.search
      .trim()
      .slice(0, 100)
      .replace(/[\\%_,()]/g, ' ')
    query = query.or(
      `certificate_id.ilike.%${safeSearch}%,student_name.ilike.%${safeSearch}%,course_name.ilike.%${safeSearch}%,student_register_id.eq.${asRegisterNumber(safeSearch) ?? -1}`,
    )
  }

  if (options.course && options.course.trim()) {
    query = query.eq('course_name', options.course.trim())
  } else if (options.categoryId && options.categoryId.trim()) {
    const { data: coursesInCategory } = await supabaseClient
      .from('courses')
      .select('name')
      .eq('category_id', options.categoryId.trim())
    const names = (coursesInCategory ?? []).map((c) => c.name)
    if (names.length > 0) {
      query = query.in('course_name', names)
    } else {
      query = query.eq('course_name', '__no_matching_course__')
    }
  }

  const { data, error, count } = await query
    .order(options.sort ?? 'issue_date', { ascending: options.direction === 'asc' })
    .order('id', { ascending: options.direction === 'asc' })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (error) {
    await captureError(error, { function: 'listCertificates' })
    throw error
  }

  const certificateIds = (data ?? []).map((row) => String(row.id))
  const { data: documents, error: documentError } = certificateIds.length
    ? await supabaseClient
        .from('verifiable_documents')
        .select('reference_id,verification_code')
        .eq('doc_type', 'certificate')
        .in('reference_id', certificateIds)
    : { data: [], error: null }
  if (documentError) throw documentError
  const verificationCodes = new Map(
    (documents ?? []).map((document) => [document.reference_id, document.verification_code]),
  )

  const mappedData = (data ?? []).map((row) => ({
    ...row,
    verification_code: verificationCodes.get(String(row.id)),
  }))

  return {
    data: mappedData as CertificateRow[],
    count: mappedData.length,
    page,
    pageSize,
    totalCount: count ?? 0,
  }
}
