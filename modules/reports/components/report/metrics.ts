import type { ChartConfig } from '@/components/ui/chart'
import type { Course, CourseCategory, Payment, Student } from '@/lib/types'
import { paiseToRupees, rupeesToPaise } from '@/lib/money'
import { isoDateInIndia } from '@/lib/dates'
import { ALL_PAYMENT_METHODS, PAYMENT_METHODS, normalizePaymentMethod } from '@/lib/payment-methods'

const MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
}

const PAYMENT_METHOD_FILLS = ['var(--g1)', 'var(--g2)', 'var(--g3)', 'var(--g1b)', 'var(--g2b)', 'var(--g5)']

/** Parses '15 Sep 2026', '2026-09-18', '14-Sep-2026' and similar; unknown values become the epoch. */
export function parseDate(dateString?: string): Date {
  if (!dateString) return new Date(0)
  const direct = new Date(dateString)
  if (!isNaN(direct.getTime()) && !dateString.includes(' ') && !dateString.includes('-')) {
    return direct
  }
  if (dateString.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    return direct
  }
  const parts = dateString.replace(/[-/]/g, ' ').trim().split(/\s+/)
  if (parts.length === 3) {
    const monthIndex = MONTHS[parts[1].toLowerCase().slice(0, 3)]
    if (monthIndex !== undefined) {
      return new Date(parseInt(parts[2], 10), monthIndex, parseInt(parts[0], 10))
    }
    if (parts[0].length === 4) {
      return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10))
    }
  }
  return isNaN(direct.getTime()) ? new Date(0) : direct
}

function countBy<T>(items: T[], key: (item: T) => string, weight: (item: T) => number = () => 1) {
  return items.reduce<Record<string, number>>((acc, item) => {
    const k = key(item)
    acc[k] = (acc[k] ?? 0) + weight(item)
    return acc
  }, {})
}

/** YYYY-MM-DD of a parsed date in the browser's calendar (parseDate builds local dates). */
function localIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** Ranges up to this many days are charted per day; longer ones per month. */
const MAX_DAILY_POINTS = 62

export type VelocityPoint = { date: string; fullDate: string; amount: number }

/**
 * Money received per day (or per month for long ranges) across the whole selected window, so
 * days without payments show as zero instead of being skipped and joined by a smooth line.
 */
export function buildVelocity(
  payments: { day: string; amount: number }[],
  startDate: string,
  endDate: string,
): VelocityPoint[] {
  if (payments.length === 0) return []
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  const first = toUtc(startDate)
  const last = toUtc(endDate)
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first) return []
  const dayCount = Math.round((last - first) / 86_400_000) + 1

  if (dayCount <= MAX_DAILY_POINTS) {
    const byDay = countBy(
      payments,
      (p) => p.day,
      (p) => p.amount,
    )
    return Array.from({ length: dayCount }, (_, i) => {
      const d = new Date(first + i * 86_400_000)
      const iso = d.toISOString().slice(0, 10)
      const label = `${d.getUTCDate()} ${SHORT_MONTHS[d.getUTCMonth()]}`
      return { date: label, fullDate: `${label} ${d.getUTCFullYear()}`, amount: byDay[iso] ?? 0 }
    })
  }

  const byMonth = countBy(
    payments,
    (p) => p.day.slice(0, 7),
    (p) => p.amount,
  )
  const points: VelocityPoint[] = []
  const cursor = new Date(first)
  cursor.setUTCDate(1)
  while (cursor.getTime() <= last) {
    const key = cursor.toISOString().slice(0, 7)
    const label = `${SHORT_MONTHS[cursor.getUTCMonth()]} ${cursor.getUTCFullYear()}`
    points.push({ date: SHORT_MONTHS[cursor.getUTCMonth()], fullDate: label, amount: byMonth[key] ?? 0 })
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  return points
}

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

export type ReportMetricsInput = {
  students: Student[]
  payments: Payment[]
  categories: CourseCategory[]
  courses: Course[]
  /** YYYY-MM-DD, inclusive. */
  startDate: string
  /** YYYY-MM-DD, inclusive. */
  endDate: string
}

export function computeReportMetrics({
  students: allStudents,
  payments,
  categories,
  courses,
  startDate,
  endDate,
}: ReportMetricsInput) {
  // Payment dates are calendar days (India); compare them as YYYY-MM-DD so the browser's own
  // time zone can never move a payment into the next or previous day.
  const paymentDay = (p: Payment) =>
    p.paymentDate && /^\d{4}-\d{2}-\d{2}$/.test(p.paymentDate) ? p.paymentDate : localIsoDate(parseDate(p.date))

  // Revenue and method totals use the selected period; balances are as of the end date.
  const periodPayments = payments.filter((p) => {
    const day = paymentDay(p)
    return !p.cancelledAt && day >= startDate && day <= endDate
  })
  // The cohort is everyone enrolled on or before the end date; balances are as of that date.
  const students = allStudents.filter((s) => !s.createdAt || isoDateInIndia(new Date(s.createdAt)) <= endDate)
  const paidPerStudent = payments
    .filter((p) => !p.cancelledAt && paymentDay(p) <= endDate)
    .reduce<Record<number, number>>((map, p) => {
      map[p.studentId] = (map[p.studentId] || 0) + p.amount
      return map
    }, {})
  // A student with no payment by the end date had paid nothing then (not today's amount).
  const paidAsOfEnd = (s: Student) => paidPerStudent[s.registerId] ?? 0
  const fullyPaidAsOfEnd = (s: Student) => s.total > 0 && paidAsOfEnd(s) >= s.total

  const courseCategory = new Map<string, { id: string; name: string }>()
  courses.forEach((c) => {
    if (c.categoryId && c.categoryName) {
      courseCategory.set(c.name.trim().toLowerCase(), { id: c.categoryId, name: c.categoryName })
    }
  })
  const categoryStats = categories.map((category) => {
    const members = students.filter((s) => courseCategory.get(s.course.trim().toLowerCase())?.id === category.id)
    const totalFees = members.reduce((sum, s) => sum + s.total, 0)
    const collected = members.reduce((sum, s) => sum + paidAsOfEnd(s), 0)
    return {
      ...category,
      studentCount: members.length,
      totalFees,
      collected,
      outstanding: Math.max(0, totalFees - collected),
      collectionRate: percent(collected, totalFees),
      enrollmentShare: percent(members.length, students.length),
    }
  })

  const revenue = periodPayments.reduce((sum, p) => sum + p.amount, 0)
  // F-18: GST is reported separately from fee revenue (summed in paise to avoid float drift).
  const gstCollected = paiseToRupees(
    periodPayments.reduce((sum, p) => sum + rupeesToPaise(p.cgst ?? 0) + rupeesToPaise(p.sgst ?? 0), 0),
  )
  const totalFees = students.reduce((sum, s) => sum + s.total, 0)
  const totalPaid = students.reduce((sum, s) => sum + paidAsOfEnd(s), 0)
  const outstanding = students.reduce((sum, s) => sum + Math.max(0, s.total - paidAsOfEnd(s)), 0)

  // Every method is listed (₹0 when unused in the period) so the chart always shows all the ways
  // a fee can be paid; legacy spellings such as "Online Transfer" fold into their method.
  const methodTotals = countBy(
    periodPayments,
    (p) => normalizePaymentMethod(p.method),
    (p) => p.amount,
  )
  const methodCounts = countBy(periodPayments, (p) => normalizePaymentMethod(p.method))
  const listedMethods: string[] = [...PAYMENT_METHODS]
  if (methodTotals.Other) listedMethods.push('Other')
  const paymentChartData = listedMethods
    .map((method) => ({ method, amount: methodTotals[method] ?? 0, count: methodCounts[method] ?? 0 }))
    .sort(
      (a, b) =>
        b.amount - a.amount ||
        ALL_PAYMENT_METHODS.indexOf(a.method as never) - ALL_PAYMENT_METHODS.indexOf(b.method as never),
    )
    .map((item, index) => ({
      key: item.method.toLowerCase().replace(/[^a-z0-9]/g, '_'),
      ...item,
      fill: PAYMENT_METHOD_FILLS[index % PAYMENT_METHOD_FILLS.length],
    }))
  const paymentChartConfig: ChartConfig = { amount: { label: 'Revenue (₹)' } }
  paymentChartData.forEach((item) => {
    paymentChartConfig[item.key] = { label: item.method, color: item.fill }
  })

  const acquisitionChannels = Object.entries(countBy(students, (s) => s.studentSource || 'Direct Walk-in'))
    .sort((a, b) => b[1] - a[1])
    .map(([channel, count]) => ({ channel, students: count, sharePct: percent(count, students.length) }))

  const velocity = buildVelocity(
    periodPayments.map((p) => ({ day: paymentDay(p), amount: p.amount })),
    startDate,
    endDate,
  )

  const femaleStudents = students.filter((s) => s.gender === 'Female')
  const maleStudents = students.filter((s) => s.gender === 'Male')
  const otherStudents = students.filter((s) => s.gender === 'Others')
  const unspecifiedStudents = students.filter((s) => !s.gender)

  return {
    periodPayments,
    categoryStats,
    revenue,
    gstCollected,
    totalFees,
    totalPaid,
    outstanding,
    collectionRate: percent(totalPaid, totalFees),
    averageFee: students.length > 0 ? Math.round(totalFees / students.length) : 0,
    fullyPaid: students.filter(fullyPaidAsOfEnd).length,
    pending: students.filter((s) => !fullyPaidAsOfEnd(s)).length,
    studentCount: students.length,
    /** Each student in the cohort with what they had paid by the end date. */
    cohort: students.map((student) => ({
      student,
      paid: paidAsOfEnd(student),
      balance: Math.max(0, student.total - paidAsOfEnd(student)),
      fullyPaid: fullyPaidAsOfEnd(student),
    })),
    courseCounts: countBy(students, (s) => s.course),
    paymentChartData,
    paymentChartConfig,
    acquisitionChannels,
    velocity,
    gender: {
      femaleStudents,
      maleStudents,
      otherStudents,
      femalePct: percent(femaleStudents.length, students.length),
      malePct: percent(maleStudents.length, students.length),
      otherPct: percent(otherStudents.length, students.length),
      unspecifiedStudents,
      unspecifiedPct: percent(unspecifiedStudents.length, students.length),
    },
  }
}

export type ReportMetrics = ReturnType<typeof computeReportMetrics>
export type CategoryStat = ReportMetrics['categoryStats'][number]
