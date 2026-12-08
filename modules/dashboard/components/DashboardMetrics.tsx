'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  Clock,
  FolderOpen,
  GraduationCap,
  Phone,
  Plus,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react'
import { money } from '@/lib/formatters'
import { paiseToRupees } from '@/lib/money'
import type { Course, CourseCategory, Payment, Student } from '@/lib/types'
import type { DashboardSummary } from '@/modules/dashboard/types'
import type { StaffDashboardData } from '@/modules/dashboard/service'
import { getTimeBasedGreeting, greetWithName } from '@/lib/greeting'
import { formatIndiaDate } from '@/lib/dates'
import { KpiCard } from '@/components/ui/KpiCard'
import { buildCategoryMix } from '@/modules/dashboard/category-mix'
import { CourseMixPanel } from './CourseMixPanel'
import { QuickLinks } from './QuickLinks'
import { PillButton } from '@/components/ui/PillButton'
import { ModernTable } from '@/components/ui/ModernTable'
import { TodayAttendanceSummary } from './TodayAttendanceSummary'
import { AttendanceWatchlistCard } from './AttendanceWatchlistCard'
import { NeedsAttentionPanel } from './NeedsAttentionPanel'
import { InvoiceLink, invoiceHref } from '@/components/shared/InvoiceLink'
import type { AttentionItem } from '@/modules/dashboard/attention'

export function DashboardMetrics({
  summary,
  students = [],
  recentPayments = [],
  categories = [],
  courses = [],
  pendingUsers = [],
  academicData = null,
  attentionItems = [],
  canCreateStudent = false,
  canRecordPayment = false,
  userName = null,
}: {
  summary: DashboardSummary
  students?: Student[]
  recentPayments?: Payment[]
  categories?: CourseCategory[]
  courses?: Course[]
  pendingUsers?: Array<{ id: string; fullName: string; createdAt?: string }>
  academicData?: StaffDashboardData | null
  /** The "Needs attention" panel (modules/dashboard/attention.ts). */
  attentionItems?: AttentionItem[]
  canCreateStudent?: boolean
  /** Shows the Make payment button (admins and moderators). */
  canRecordPayment?: boolean
  /** First name of the signed-in person, for the greeting. */
  userName?: string | null
}) {
  const router = useRouter()
  const [greetingData, setGreetingData] = useState(() => getTimeBasedGreeting())
  const [activeView, setActiveView] = useState<'financial' | 'staff'>('financial')

  useEffect(() => {
    setGreetingData(getTimeBasedGreeting())
    try {
      const saved = localStorage.getItem('admin_dashboard_active_view')
      if (saved === 'financial' || saved === 'staff') {
        setActiveView(saved)
      }
    } catch {
      // Storage access blocked or unavailable
    }
  }, [])

  const handleViewChange = (view: 'financial' | 'staff') => {
    setActiveView(view)
    try {
      localStorage.setItem('admin_dashboard_active_view', view)
    } catch {
      // Storage access blocked or unavailable
    }
  }

  const revenue = paiseToRupees(summary.revenuePaise)
  const outstanding = paiseToRupees(summary.outstandingPaise)
  const totalFees = students.length > 0 ? students.reduce((s, x) => s + x.total, 0) : revenue + outstanding
  const studentCount = summary.studentCount || students.length
  const eligibleCount = summary.eligibleCount
  const pendingCount =
    students.length > 0
      ? students.filter((s) => s.status === 'Pending').length
      : Math.max(0, studentCount - eligibleCount)
  const collectionRate = totalFees > 0 ? Math.round((revenue / totalFees) * 100) : 0
  const avgFee = studentCount > 0 ? Math.round(totalFees / studentCount) : 0

  const financialMetrics = [
    // Row 1: Financial Performance
    {
      label: 'Revenue collected',
      value: money(revenue),
      sub:
        summary.gstCollectedPaise === undefined
          ? 'Total collected to date'
          : `Total collected to date · GST ${money(paiseToRupees(summary.gstCollectedPaise))}`,
      Icon: CircleDollarSign,
      iconClass: 'icon-green',
    },
    {
      label: 'Total course fees',
      value: money(totalFees),
      sub: 'Across all students',
      Icon: Wallet,
      iconClass: 'icon-navy',
    },
    {
      label: 'Outstanding balance',
      value: money(outstanding),
      sub: 'Pending collection',
      Icon: ArrowDownRight,
      iconClass: 'icon-amber',
    },
    {
      label: 'Collection rate',
      value: `${collectionRate}%`,
      sub: `${money(revenue)} of ${money(totalFees)}`,
      Icon: TrendingUp,
      iconClass: 'icon-blue',
    },

    // Row 2: Operational Health & Demographics
    {
      label: 'Total students',
      value: String(studentCount),
      sub: 'On the register',
      Icon: Users,
      iconClass: 'icon-blue',
    },
    {
      label: 'Certificate eligible',
      value: String(eligibleCount),
      sub: '100% fees cleared',
      Icon: ShieldCheck,
      iconClass: 'icon-green',
    },
    {
      label: 'Pending dues',
      value: String(pendingCount),
      sub: 'Students with balance',
      Icon: Clock,
      iconClass: 'icon-amber',
    },
    {
      label: 'Average course fee',
      value: money(avgFee),
      sub: 'Per enrolled student',
      Icon: GraduationCap,
      iconClass: 'icon-navy',
    },
  ]

  const today = academicData?.todayAttendance
  const marked = (today?.totalMarked ?? 0) > 0
  const staffMetrics = [
    {
      label: 'Enrolled students',
      value: String(academicData?.totalStudents ?? studentCount),
      sub: 'Active registered learners',
      Icon: Users,
      iconClass: 'icon-blue',
    },
    {
      label: 'Present today',
      value: marked ? String(today?.present ?? 0) : '—',
      sub: marked
        ? `${today?.totalMarked ?? 0} ${today?.totalMarked === 1 ? 'student' : 'students'} marked today`
        : 'Not marked yet today',
      Icon: UserCheck,
      iconClass: 'icon-green',
    },
    {
      label: 'Attendance rate today',
      value: marked ? `${today?.rate ?? 0}%` : '—',
      sub: marked ? 'Present of those marked' : 'Not marked yet today',
      Icon: CheckCircle2,
      iconClass: 'icon-navy',
    },
    {
      label: 'Attendance watchlist',
      value: String(academicData?.lowAttendanceStudents?.length ?? 0),
      sub: 'Students below 75%',
      Icon: AlertTriangle,
      iconClass: 'icon-amber',
    },
  ]

  // The staff query reads courses fresh; the cached course list can be up to an hour behind a course edit.
  const courseMix =
    academicData?.categoryMix ??
    buildCategoryMix({ categories, courses, studentCourses: students.map((s) => s.course) })

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">
            {greetingData.formattedDate}
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-heading)]">
            {greetWithName(greetingData.greeting, userName)}
          </h1>
          <p className="text-sm text-[var(--mute)] mt-1">{greetingData.subcopy}</p>
        </div>
        {(canRecordPayment || canCreateStudent) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {canRecordPayment && (
              <Link href="/invoices/record" className="btn-secondary" style={{ textDecoration: 'none' }}>
                <Wallet size={16} />
                <span>Make payment</span>
              </Link>
            )}
            {canCreateStudent && (
              <Link href="/students/new" className="btn-primary" style={{ textDecoration: 'none' }}>
                <Plus size={16} />
                <span>Add student</span>
              </Link>
            )}
          </div>
        )}
      </div>

      {pendingUsers.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 p-4 sm:p-5 rounded-[22px] border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-3.5">
            <div className="h-10 w-10 shrink-0 rounded-full bg-[var(--g4)] text-[var(--g1)] flex items-center justify-center">
              <UserCheck size={20} aria-hidden="true" />
            </div>
            <div>
              <p className="font-bold text-sm text-[var(--text-heading)]">
                {pendingUsers.length} {pendingUsers.length === 1 ? 'person is' : 'people are'} waiting for access
              </p>
              <p className="text-xs text-[var(--mute)] mt-0.5">
                {pendingUsers
                  .map((u) => u.fullName)
                  .slice(0, 3)
                  .join(', ')}
                {pendingUsers.length > 3 ? ` and ${pendingUsers.length - 3} more` : ''} signed up and need approval
                before they can use the portal.
              </p>
            </div>
          </div>
          <Link
            href="/settings/users?filter=pending"
            className="inline-flex min-h-10 items-center justify-center gap-2 px-4 py-2 rounded-full text-white text-xs font-semibold shrink-0 shadow-sm"
            style={{ background: 'linear-gradient(135deg, var(--g1) 0%, var(--g1b) 100%)', textDecoration: 'none' }}
          >
            Review and approve <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      )}

      <NeedsAttentionPanel items={attentionItems} />

      <div
        role="tablist"
        aria-label="Dashboard view"
        className="mb-6 inline-flex max-w-full self-start items-center rounded-full border border-[var(--border)] bg-[var(--card)] p-1 shadow-[var(--shadow-card)]"
      >
        {(
          [
            { view: 'financial', label: 'Fees and enrolment', Icon: CircleDollarSign, badge: 0 },
            {
              view: 'staff',
              label: 'Attendance and results',
              Icon: GraduationCap,
              badge: academicData?.lowAttendanceStudents.length ?? 0,
            },
          ] as const
        ).map(({ view, label, Icon, badge }) => {
          const active = activeView === view
          return (
            <button
              key={view}
              type="button"
              role="tab"
              id={`admin-dashboard-toggle-${view}`}
              aria-selected={active}
              aria-controls={`admin-${view}-panel`}
              onClick={() => handleViewChange(view)}
              className={`inline-flex min-h-10 items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                active ? 'text-white shadow-md' : 'text-[var(--mute)] hover:text-[var(--text)]'
              }`}
              style={{ background: active ? 'linear-gradient(135deg, var(--g1), var(--g1b))' : 'transparent' }}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{label}</span>
              {badge > 0 && (
                <span
                  className="ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold border"
                  style={{
                    background: active ? 'rgba(255,255,255,0.25)' : 'var(--g4)',
                    color: active ? '#fff' : 'var(--g1)',
                    borderColor: active ? 'rgba(255,255,255,0.3)' : 'var(--g5)',
                  }}
                  aria-label={`${badge} below 75%`}
                >
                  {badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {activeView === 'financial' && (
        <div id="admin-financial-panel" role="tabpanel" aria-labelledby="admin-dashboard-toggle-financial">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            {financialMetrics.map(({ label, value, sub, Icon }) => (
              <KpiCard key={label} title={label} value={value} subtitle={sub} icon={<Icon size={18} />} />
            ))}
          </div>

          <CourseMixPanel rows={courseMix} />

          <section className="panel mt-6 overflow-hidden">
            <div className="panel-header">
              <div>
                <h2>Recent payments</h2>
                <p className="text-xs text-[var(--mute)] mt-0.5">The five latest receipts</p>
              </div>
              <Link href="/invoices" className="tap-link text-xs font-semibold text-[var(--g1)] hover:underline">
                View all
              </Link>
            </div>
            <div className="p-4 pt-1 overflow-hidden">
              <ModernTable
                label="Recent payments"
                columns={[
                  { header: 'Invoice', align: 'left', className: 'w-[25%]' },
                  { header: 'Student', align: 'left', className: 'w-[35%]' },
                  { header: 'Date', align: 'left', className: 'w-[20%]' },
                  { header: 'Amount', align: 'right', className: 'w-[20%]' },
                ]}
                rows={recentPayments.map((payment) => ({
                  id: payment.id,
                  onClick: () => router.push(invoiceHref(payment.invoice)),
                  title: `Open invoice ${payment.invoice}`,
                  cells: [
                    <InvoiceLink key="inv" invoice={payment.invoice} />,
                    <span
                      key="stu"
                      className="block max-w-[28ch] truncate font-medium text-[var(--text-heading)]"
                      title={payment.student}
                    >
                      {payment.student}
                    </span>,
                    <span key="date" className="text-xs text-[var(--mute)] font-medium">
                      {payment.date}
                    </span>,
                    <span
                      key="amt"
                      className="font-bold text-[var(--text-heading)] tabular-nums text-sm block text-right"
                    >
                      ₹{payment.amount.toLocaleString('en-IN')}
                    </span>,
                  ],
                }))}
                emptyMessage="No payments recorded yet."
              />
            </div>
          </section>
        </div>
      )}

      {activeView === 'staff' && (
        <div id="admin-staff-panel" role="tabpanel" aria-labelledby="admin-dashboard-toggle-staff">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            {staffMetrics.map(({ label, value, sub, Icon }) => (
              <KpiCard key={label} title={label} value={value} subtitle={sub} icon={<Icon size={18} />} />
            ))}
          </div>

          <div className="mb-6">
            <QuickLinks
              items={[
                { href: '/attendance', label: 'Mark or view attendance', Icon: CalendarDays },
                {
                  href: '/assessments',
                  label: `Assessments${academicData?.assessmentCount ? ` (${academicData.assessmentCount})` : ''}`,
                  Icon: ClipboardCheck,
                },
                {
                  href: '/materials',
                  label: `Learning materials${academicData?.materialsCount ? ` (${academicData.materialsCount})` : ''}`,
                  Icon: FolderOpen,
                },
              ]}
            />
          </div>

          {academicData ? (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch mb-6">
                <TodayAttendanceSummary
                  present={academicData.todayAttendance.present}
                  absent={academicData.todayAttendance.absent}
                  totalMarked={academicData.todayAttendance.totalMarked}
                  rate={academicData.todayAttendance.rate}
                  linkHref="/attendance"
                  linkLabel="Open attendance"
                />
                <AttendanceWatchlistCard students={academicData.lowAttendanceStudents} />
              </div>

              <section className="panel mb-6 overflow-hidden">
                <div className="panel-header">
                  <h2>Recent assessments</h2>
                  <Link href="/assessments" className="tap-link text-xs font-semibold text-[var(--g1)] hover:underline">
                    View all{academicData.assessmentCount ? ` (${academicData.assessmentCount})` : ''}
                  </Link>
                </div>
                <div className="p-4 pt-1 overflow-hidden">
                  <ModernTable
                    label="Recent assessments"
                    columns={[
                      { header: 'Assessment', align: 'left', className: 'w-[36%]' },
                      { header: 'Course', align: 'left', className: 'w-[28%]' },
                      { header: 'Date', align: 'left', className: 'w-[18%]' },
                      { header: 'Out of', align: 'right', className: 'w-[18%]' },
                    ]}
                    rows={academicData.recentAssessments.map((a) => ({
                      id: a.id,
                      onClick: () => router.push('/assessments'),
                      title: `Open assessments`,
                      cells: [
                        <span key="title" className="font-semibold text-[var(--text-heading)]">
                          {a.title}
                        </span>,
                        <span key="course" className="text-xs font-medium text-[var(--mute)]">
                          {a.courseName}
                        </span>,
                        <span key="date" className="text-xs text-[var(--mute)] font-medium">
                          {formatIndiaDate(a.assessmentDate)}
                        </span>,
                        <span
                          key="score"
                          className="font-bold text-[var(--text-heading)] tabular-nums block text-right"
                        >
                          {a.maxScore}
                        </span>,
                      ],
                    }))}
                    emptyMessage="No assessments conducted yet."
                  />
                </div>
              </section>
            </>
          ) : (
            <div className="panel p-8 text-center text-sm text-[var(--mute)]">
              Attendance and results could not be loaded. Refresh the page to try again.
            </div>
          )}
        </div>
      )}
    </>
  )
}
