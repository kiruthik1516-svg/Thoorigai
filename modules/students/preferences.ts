/**
 * Two small choices on the students list. The default batch status is the one
 * everyone opens on; the table/cards choice is remembered in a cookie (not
 * localStorage) so the server renders the right layout on the first paint,
 * with no flash when going back and forth or reloading.
 */
import type { StudentBatchFilter } from '@/lib/server-data'

/** Batch status the list opens on when the link does not ask for one. */
export const DEFAULT_BATCH_FILTER: StudentBatchFilter = 'running'

export type StudentsViewMode = 'table' | 'grid'

export const STUDENTS_VIEW_COOKIE = 'students-view'

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

/** Only the exact values this module writes count; anything else means "no choice yet". */
export function parseStudentsView(value: string | undefined): StudentsViewMode | null {
  return value === 'table' || value === 'grid' ? value : null
}

/** The `document.cookie` assignment string for a chosen view. */
export function serializeStudentsView(view: StudentsViewMode, secure: boolean): string {
  return `${STUDENTS_VIEW_COOKIE}=${view}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax${secure ? '; secure' : ''}`
}
