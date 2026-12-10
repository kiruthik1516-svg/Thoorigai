/**
 * Staff pages open on "my courses" (assigned or pinned) with a switch to all courses. This only decides what shows
 * first; what someone may read is decided by the database. The choice is remembered in a cookie so the server renders
 * the right list on the first paint.
 */
export type CourseView = 'mine' | 'all'

export const COURSE_VIEW_COOKIE = 'course-view'

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

/** Only the exact values this module writes count; anything else means "no choice yet". */
export function parseCourseView(value: unknown): CourseView | null {
  return value === 'mine' || value === 'all' ? value : null
}

/** The `document.cookie` assignment string for a chosen view. */
export function serializeCourseView(view: CourseView, secure: boolean): string {
  return `${COURSE_VIEW_COOKIE}=${view}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax${secure ? '; secure' : ''}`
}

/**
 * What a page shows: everything when the person has no courses of their own; otherwise what the link asks for, then
 * everything when they are looking something up (a search or a course filter), then their saved choice, then theirs.
 */
export function resolveCourseView(options: {
  hasCourses: boolean
  asked?: CourseView | null
  saved?: CourseView | null
  lookingUp?: boolean
}): CourseView {
  if (!options.hasCourses) return 'all'
  if (options.asked) return options.asked
  if (options.lookingUp) return 'all'
  return options.saved ?? 'mine'
}
