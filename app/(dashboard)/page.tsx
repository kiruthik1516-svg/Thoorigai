import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { requirePermission } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import {
  getAttentionInputs,
  getDashboardSummary,
  getRecentPayments,
  getStaffDashboardData,
} from '@/modules/dashboard/service'
import { buildAttentionItems } from '@/modules/dashboard/attention'
import { addDaysIso, indiaToday } from '@/lib/dates'
import { getMyUpdateDates, getTeamDay } from '@/modules/daily-updates/service'
import { attentionDay, summarizeTeamDay, updatePrompt } from '@/modules/daily-updates/days'
import { getWorkingCalendar } from '@/modules/calendar/service'
import { NO_WORKING_CALENDAR, leaveOn, type WorkingCalendar } from '@/modules/calendar/working'
import { getAllStudents } from '@/modules/reports/service'
import { firstNameOf } from '@/lib/greeting'
import { DashboardMetrics } from '@/modules/dashboard/components/DashboardMetrics'
import { StaffDashboardView } from '@/modules/dashboard/components/StaffDashboardView'
import { getCachedCourseOptions, listCourseCategories } from '@/modules/courses/service'
import { getMyCourses } from '@/modules/courses/my-courses'
import { COURSE_VIEW_COOKIE, parseCourseView, resolveCourseView } from '@/lib/course-view'

import { createClient } from '@/lib/supabase/server'

/**
 * The holidays, closures and leave of the last two weeks, for the last working day and the update nudge.
 * A helper: if the calendar cannot be read, only Sunday is a day off and nobody is on leave.
 */
const loadWorkingCalendar = (today: string) =>
  getWorkingCalendar(addDaysIso(today, -14), today).catch(() => NO_WORKING_CALENDAR)

/** The nudge about the person's own missing daily update; a helper, so a failure only hides it. */
async function loadUpdatePrompt(now: Date, joinedOn: string | null, userId: string, working: WorkingCalendar) {
  const today = indiaToday(now)
  const yesterday = addDaysIso(today, -1)
  const posted = await getMyUpdateDates([yesterday, today]).catch(() => null)
  // No nudge about a holiday, or about a day the calendar has this person on leave.
  const myLeave = [yesterday, today].filter((day) => leaveOn(working, day).includes(userId))
  return posted ? updatePrompt(posted, now, joinedOn, working.offDays, myLeave) : null
}

export const metadata: Metadata = { title: 'Dashboard' }

export default async function DashboardPage({ searchParams }: PageProps<'/'>) {
  const profile = await requirePermission('reports', 'read')
  const now = new Date()

  // If staff, serve the Academic & Classroom Operations Dashboard (no financial data fetched or leaked)
  if (profile.role === 'staff') {
    const [params, cookieStore, myCourses, working] = await Promise.all([
      searchParams,
      cookies(),
      getMyCourses(),
      loadWorkingCalendar(indiaToday(now)),
    ])
    const courseView = resolveCourseView({
      hasCourses: Boolean(myCourses?.length),
      asked: parseCourseView(params.courses),
      saved: parseCourseView(cookieStore.get(COURSE_VIEW_COOKIE)?.value),
    })
    const [staffData, prompt] = await Promise.all([
      getStaffDashboardData(courseView === 'mine' ? (myCourses ?? undefined) : undefined),
      loadUpdatePrompt(now, profile.joinedOn, profile.id, working),
    ])
    return (
      <StaffDashboardView
        data={staffData}
        canCreateStudent={can(profile.role, 'students', 'create')}
        updatePrompt={prompt}
        userName={firstNameOf(profile.fullName)}
        courseSwitch={myCourses && { view: courseView, hasCourses: myCourses.length > 0 }}
      />
    )
  }

  // Admin Executive Dashboard
  const [supabase, working] = await Promise.all([createClient(), loadWorkingCalendar(indiaToday(now))])
  const updatesDay = attentionDay(now, working.offDays)
  const [
    summary,
    payments,
    students,
    categories,
    courses,
    pendingUsersRes,
    academicData,
    attention,
    teamUpdates,
    prompt,
  ] = await Promise.all([
    getDashboardSummary(),
    getRecentPayments(),
    getAllStudents(),
    listCourseCategories().catch(() => []),
    getCachedCourseOptions().catch(() => []),
    // Disabled accounts also hold the pending role (F-12); they are not access requests.
    supabase.from('profiles').select('id, full_name, created_at').eq('role', 'pending').is('disabled_at', null),
    getStaffDashboardData().catch(() => null),
    // The panel is a helper: if it cannot load, the rest of the dashboard still shows.
    getAttentionInputs().catch(() => null),
    can(profile.role, 'updates', 'manage') ? getTeamDay(updatesDay).catch(() => null) : Promise.resolve(null),
    loadUpdatePrompt(now, profile.joinedOn, profile.id, working),
  ])

  const pendingUsers = (pendingUsersRes.data ?? []).map((u) => ({
    id: String(u.id),
    fullName: u.full_name ? String(u.full_name) : 'New User',
    createdAt: u.created_at ? String(u.created_at) : undefined,
  }))

  return (
    <DashboardMetrics
      summary={summary}
      students={students}
      recentPayments={payments.data}
      categories={categories}
      courses={courses}
      pendingUsers={pendingUsers}
      academicData={academicData}
      attentionItems={[
        // The person's own missing update leads the panel; it still shows if the rest could not load.
        ...(prompt ? [{ kind: 'myUpdate' as const, prompt }] : []),
        ...(attention
          ? buildAttentionItems({
              students,
              ...attention,
              today: indiaToday(now),
              dailyUpdates: teamUpdates
                ? { date: updatesDay, ...summarizeTeamDay(teamUpdates, profile.id, leaveOn(working, updatesDay)) }
                : null,
            })
          : []),
      ]}
      canCreateStudent={can(profile.role, 'students', 'create')}
      canRecordPayment={can(profile.role, 'payments', 'create')}
      userName={firstNameOf(profile.fullName)}
    />
  )
}
