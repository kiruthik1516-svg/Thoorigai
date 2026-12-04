import { requirePermission } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import { addDaysIso, indiaToday, isIsoDate } from '@/lib/dates'
import { getMyActivity, getTeamDay, listMyDailyUpdates } from '@/modules/daily-updates/service'
import { DailyUpdatesView } from '@/modules/daily-updates/components/DailyUpdatesView'

export const dynamic = 'force-dynamic'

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

  const [mine, activityToday, activityYesterday, team] = await Promise.all([
    listMyDailyUpdates(),
    getMyActivity(today),
    getMyActivity(yesterday),
    view === 'team' ? getTeamDay(teamDate) : Promise.resolve(null),
  ])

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
      team={team}
    />
  )
}
