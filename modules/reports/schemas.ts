import { z } from 'zod'
import { isIsoDate } from '@/lib/dates'

const date = z.string().refine(isIsoDate, 'Enter a valid calendar date.')

/** Inclusive report window, shared by the academic data and CSV export endpoints. */
export const reportRangeQuery = z
  .object({ startDate: date, endDate: date })
  .refine(({ startDate, endDate }) => startDate <= endDate, {
    message: 'Start date must be on or before end date.',
    path: ['startDate'],
  })
