import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import { addDaysIso, indiaToday, isIsoDate } from '@/lib/dates'
import { getMyActivity, getTeamDay, getTeamWeek, listMyDailyUpdates } from '@/modules/daily-updates/service'
import { workingWeek } from '@/modules/daily-updates/days'
import { getWorkingCalendar } from '@/modules/calendar/service'
import { NO_WORKING_CALENDAR } from '@/modules/calendar/working'
import { getCachedCourseOptions } from '@/modules/courses/service'
import { getMyCourses } from '@/modules/courses/my-courses'
import { DailyUpdatesView } from '@/modules/daily-updates/components/DailyUpdatesView'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Daily updates' }

export default async function DailyUpdatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const profile = await requirePermission('updates', 'read')
  const params = await searchParams
  const today = indiaToday()
  const yesterday = addDaysIso(today, -1)
  const isManager = can(profile.role, 'updates', 'manage')
  const view = isManager && params.view === 'team' ? 'team' : 'mine'
  const requested = typeof params.date === 'string' ? params.date : ''
  const teamDate = isIsoDate(requested) && requested <= today ? requested : today
  const teamMode = params.mode === 'week' ? 'week' : 'day'
  const weekDays = workingWeek(teamDate)
  // The week on screen: the team's when reading the team, otherwise your own.
  const shownWeek = view === 'team' ? weekDays : workingWeek(today)

  const [mine, activityToday, activityYesterday, team, teamWeek, myCourses, allCourses, working] = await Promise.all([
    listMyDailyUpdates(),
    getMyActivity(today),
    getMyActivity(yesterday),
    view === 'team' && teamMode === 'day' ? getTeamDay(teamDate) : Promise.resolve(null),
    view === 'team' && teamMode === 'week' ? getTeamWeek(weekDays) : Promise.resolve(null),
    getMyCourses(),
    getCachedCourseOptions(),
    // Holidays and leave are a helper: if the calendar cannot be read, only Sunday is a day off.
    getWorkingCalendar(shownWeek[0], shownWeek[shownWeek.length - 1]).catch(() => NO_WORKING_CALENDAR),
  ])
  // Your own courses first choice; everyone else is offered the courses they can see.
  const courses = (myCourses?.length ? myCourses : allCourses).map((course) => course.name)

  return (
    <DailyUpdatesView
      view={view}
      isManager={isManager}
      currentUserId={profile.id}
      today={today}
      yesterday={yesterday}
      mine={mine}
      activityToday={activityToday}
      activityYesterday={activityYesterday}
      teamDate={teamDate}
      teamMode={teamMode}
      team={team}
      weekDays={weekDays}
      teamWeek={teamWeek}
      working={working}
      courses={courses}
    />
  )
}
