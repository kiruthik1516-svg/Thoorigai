'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarDays, ClipboardCheck, FolderOpen, Plus, Users } from 'lucide-react'
import type { StaffDashboardData } from '@/modules/dashboard/service'
import { getTimeBasedGreeting, greetWithName } from '@/lib/greeting'
import { DailyUpdatePrompt } from '@/modules/daily-updates/components/DailyUpdatePrompt'
import type { UpdatePrompt } from '@/modules/daily-updates/days'
import { KpiCard } from '@/components/ui/KpiCard'
import { ModernTable } from '@/components/ui/ModernTable'
import { TodayAttendanceSummary } from './TodayAttendanceSummary'
import { AttendanceWatchlistCard } from './AttendanceWatchlistCard'
import { CourseMixPanel } from './CourseMixPanel'
import { QuickLinks } from './QuickLinks'
import { CourseViewToggle } from '@/components/shared/CourseViewToggle'
import { PinCoursesHint } from '@/components/shared/PinCoursesHint'
import type { CourseView } from '@/lib/course-view'
import { formatIndiaDate } from '@/lib/dates'

export function StaffDashboardView({
  data,
  canCreateStudent = true,
  updatePrompt = null,
  userName = null,
  courseSwitch = null,
}: {
  data: StaffDashboardData
  canCreateStudent?: boolean
  /** A missing daily update to remind the person about. */
  updatePrompt?: UpdatePrompt | null
  /** First name of the signed-in person, for the greeting. */
  userName?: string | null
  /** Which courses the figures cover; null when there is nothing to switch between. */
  courseSwitch?: { view: CourseView; hasCourses: boolean } | null
}) {
  const router = useRouter()
  const [greetingData, setGreetingData] = useState(() => getTimeBasedGreeting())

  useEffect(() => {
    setGreetingData(getTimeBasedGreeting())
  }, [])

  const {
    totalStudents,
    todayAttendance,
    materialsCount,
    assessmentCount,
    recentAssessments,
    lowAttendanceStudents,
    categoryMix = [],
  } = data
  const marked = todayAttendance.totalMarked > 0
  const mine = courseSwitch?.view === 'mine'

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">
            {greetingData.formattedDate}
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-heading)]">
            {greetWithName(greetingData.greeting, userName)}
          </h1>
          <p className="text-sm text-[var(--mute)] mt-1">{greetingData.subcopy}</p>
        </div>
        {canCreateStudent && (
          <Link href="/students/new" className="btn-primary self-start sm:self-auto" style={{ textDecoration: 'none' }}>
            <Plus size={16} />
            <span>Add student</span>
          </Link>
        )}
      </div>

      <DailyUpdatePrompt prompt={updatePrompt} />

      {courseSwitch &&
        (courseSwitch.hasCourses ? (
          <CourseViewToggle value={courseSwitch.view} onChange={(view) => router.push(`/?courses=${view}`)} />
        ) : (
          <PinCoursesHint />
        ))}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Enrolled students"
          value={totalStudents}
          subtitle={mine ? 'In your courses' : 'On the register'}
          icon={<Users size={18} />}
        />
        <KpiCard
          title="Attendance today"
          value={marked ? `${todayAttendance.rate}%` : '—'}
          subtitle={
            marked ? `${todayAttendance.present} present, ${todayAttendance.absent} absent` : 'Not marked yet today'
          }
          icon={<CalendarDays size={18} />}
        />
        <KpiCard
          title="Assessments"
          value={assessmentCount}
          subtitle="Conducted so far"
          icon={<ClipboardCheck size={18} />}
        />
        <KpiCard
          title="Study materials"
          value={materialsCount}
          subtitle="Uploaded to courses"
          icon={<FolderOpen size={18} />}
        />
      </div>

      <QuickLinks
        items={[
          { href: '/attendance', label: 'Mark attendance', Icon: CalendarDays },
          { href: '/assessments', label: 'Assessments', Icon: ClipboardCheck },
          { href: '/materials', label: 'Course materials', Icon: FolderOpen },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <TodayAttendanceSummary
          present={todayAttendance.present}
          absent={todayAttendance.absent}
          totalMarked={todayAttendance.totalMarked}
          rate={todayAttendance.rate}
          linkHref="/attendance"
          linkLabel="Open attendance"
        />
        <AttendanceWatchlistCard students={lowAttendanceStudents} />
      </div>

      <section className="panel overflow-hidden">
        <div className="panel-header">
          <h2>Recent assessments</h2>
          <Link href="/assessments" className="tap-link text-xs font-semibold text-[var(--g1)] hover:underline">
            View all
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
            rows={recentAssessments.map((a) => ({
              id: a.id,
              onClick: () => router.push('/assessments'),
              title: 'Open assessments',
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
                <span key="score" className="font-bold text-[var(--text-heading)] tabular-nums block text-right">
                  {a.maxScore}
                </span>,
              ],
            }))}
            emptyMessage="No assessments conducted yet."
          />
        </div>
      </section>

      <CourseMixPanel rows={categoryMix} coursesLink={false} />
    </div>
  )
}
