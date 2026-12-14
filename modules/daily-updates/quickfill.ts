import { activityLines } from './draft'
import type { DailyUpdate } from './types'

/**
 * Filling an update by tapping instead of typing. The text boxes stay the only record: a tap adds or removes one
 * bullet line, so everything can still be edited by hand.
 */

export const SESSIONS = ['Morning', 'Afternoon', 'Full day'] as const
export type Session = (typeof SESSIONS)[number]

export type Activity = {
  label: string
  /** The line for "What I did". */
  done: string
  /** The line for "Plan for tomorrow". */
  plan: string
  /** Choices shown under the chip, instead of adding the line straight away. */
  options?: 'course' | 'calls'
}

/** The work the team reports most, in the order it comes up. */
export const ACTIVITIES: Activity[] = [
  { label: 'Class', done: 'Took class', plan: 'Take class', options: 'course' },
  { label: 'Notes', done: 'Prepared class notes', plan: 'Prepare class notes' },
  { label: 'Projects', done: 'Worked on projects', plan: 'Work on projects' },
  { label: 'Interns', done: 'Guided interns', plan: 'Guide interns' },
  { label: 'Calls', done: 'Made follow-up calls', plan: 'Make follow-up calls', options: 'calls' },
  { label: 'Counselling', done: 'Counselled students', plan: 'Counsel students' },
  { label: 'Videos & posts', done: 'Worked on videos and social posts', plan: 'Work on videos and social posts' },
  { label: 'Assessment', done: 'Conducted an assessment', plan: 'Conduct an assessment' },
  { label: 'Learning', done: 'Self-learning and practice', plan: 'Continue self-learning' },
  { label: 'Meeting', done: 'Attended a meeting', plan: 'Attend a meeting' },
]

export type Choice = { label: string; done: string }

export function activityChoices(activity: Activity, courses: string[]): Choice[] {
  if (activity.options === 'course') {
    return [
      ...courses.map((course) => ({ label: course, done: `Took ${course} class` })),
      { label: 'Other class', done: activity.done },
    ]
  }
  return [
    ...[10, 20, 30, 40, 50].map((n) => ({ label: `${n} calls`, done: `Made ${n} calls` })),
    { label: 'Some calls', done: activity.done },
  ]
}

const bare = (line: string) => line.replace(/^\s*[-•*](\s+|$)/, '').trim()

/** The lines of a text box without their bullets; empty lines and empty bullets are dropped. */
export const textItems = (text: string): string[] => text.split('\n').map(bare).filter(Boolean)

export function addItems(text: string, add: string[]): string {
  const present = new Set(textItems(text))
  const kept = text.split('\n').filter((line) => bare(line) !== '')
  const fresh = [...new Set(add)].filter((item) => !present.has(item))
  return [...kept, ...fresh.map((item) => `- ${item}`)].join('\n')
}

export function removeItems(text: string, remove: string[]): string {
  return text
    .split('\n')
    .filter((line) => bare(line) !== '' && !remove.includes(bare(line)))
    .join('\n')
}

/** What the person wrote, leaving out the lines the app added from that day's activity. */
export function ownItems(update: DailyUpdate): string[] {
  const automatic = new Set(activityLines(update.activity))
  return textItems(update.done).filter((item) => !automatic.has(item))
}

/** The last day before this one that has a posted update. */
export function previousUpdate(history: DailyUpdate[], date: string): DailyUpdate | null {
  return history
    .filter((update) => update.status === 'posted' && update.workDate < date)
    .reduce<DailyUpdate | null>((last, update) => (!last || update.workDate > last.workDate ? update : last), null)
}

/** Lines this person has posted on two or more days, most frequent first. */
export function usualItems(history: DailyUpdate[], limit = 6): string[] {
  const days = new Map<string, number>()
  for (const update of history) {
    if (update.status !== 'posted') continue
    for (const item of new Set(ownItems(update))) {
      // Long sentences are about one particular day, so they are not worth offering again.
      if (item.length <= 80) days.set(item, (days.get(item) ?? 0) + 1)
    }
  }
  return [...days]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([item]) => item)
}

/** A planned line, reworded as done work when it is one of the standard ones. */
export function doneFromPlan(planned: string, session: Session): string {
  const activity = ACTIVITIES.find((a) => a.plan === planned)
  return activity ? `${session}: ${activity.done}` : planned
}
