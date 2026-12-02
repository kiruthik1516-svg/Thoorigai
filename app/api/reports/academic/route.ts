import { apiResult, withApi } from '@/lib/http/handler'
import { rolesFor } from '@/lib/auth/permissions'
import { getStaffAcademicReportData } from '@/modules/reports/service'
import { reportRangeQuery } from '@/modules/reports/schemas'

/**
 * Attendance and assessments for one report window, for the courses the caller can see (RLS).
 * The Reports page loads the current month on the server and calls this when the dates change.
 * It holds no money, so staff and admins get the same shape.
 */
export const GET = withApi({ roles: rolesFor('reports', 'read'), query: reportRangeQuery }, async ({ query }) =>
  apiResult(await getStaffAcademicReportData({ startDate: query.startDate, endDate: query.endDate })),
)
