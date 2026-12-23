import { addDaysIso } from '@/lib/dates'

/**
 * The days student classes are closed: a holiday or an office closure whose "classes closed" switch is on. It comes
 * from get_class_closures() and is plain data, so a server page can hand it to client components.
 *
 * This is about students, not the team: the team's own days off are in working.ts. A holiday that leaves classes
 * running is not here, and neither is a half day.
 */
export type ClassClosure = {
  /** YYYY-MM-DD. */
  date: string
  /** The name of the holiday or closure. */
  title: string
}

/** What to use when the calendar could not be read: no closed days. */
export const NO_CLASS_CLOSURES: ClassClosure[] = []

/** The closure on a date, if there is one. */
export function closureOn(closures: readonly ClassClosure[], date: string): ClassClosure | null {
  return closures.find((closure) => closure.date === date) ?? null
}

/** Just the dates, for the end date helpers and the log sheet. */
export function closureDates(closures: readonly ClassClosure[]): string[] {
  return closures.map((closure) => closure.date)
}

/**
 * The days the student pages ask about: back far enough for the longest log sheet (36 months), forward far enough
 * for the longest course anyone registers. Under the 2000 days get_class_closures allows.
 */
export function closureWindow(today: string): { from: string; to: string } {
  return { from: addDaysIso(today, -1100), to: addDaysIso(today, 800) }
}
