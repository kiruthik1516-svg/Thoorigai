import { KINDS } from './kinds'
import type { CalendarItem } from './types'

/** One line in the search results: an entry, and how many identical ones there are (two batches of a course ending together). */
export type SearchHit = { item: CalendarItem; count: number; jumpTo: string }

const normal = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()

/** The day to take the person to: today when the entry covers it, otherwise the day the entry starts. */
export function jumpDate(item: Pick<CalendarItem, 'start' | 'end'>, today: string): string {
  return item.start <= today && today <= item.end ? today : item.start
}

/**
 * Finds calendar entries by what a person would type: part of the name, the person, the course, or the kind ("leave",
 * "holiday"). Every word has to be there, in any order. What is still ahead comes first, soonest first, then what has
 * passed, latest first. The same thing on the same day is one hit with a count, so the list is not a row of twins.
 * An empty search finds nothing, so the list never opens as a wall of everything.
 */
export function searchItems(items: readonly CalendarItem[], query: string, today: string, limit = 8): SearchHit[] {
  const words = normal(query).split(' ').filter(Boolean)
  if (words.length === 0) return []

  const grouped = new Map<string, SearchHit>()
  for (const item of items) {
    const haystack = normal(`${item.title} ${item.detail} ${KINDS[item.kind].label}`)
    if (!words.every((word) => haystack.includes(word))) continue
    const key = `${item.kind}|${item.title}|${item.start}|${item.end}`
    const found = grouped.get(key)
    if (found) found.count += 1
    else grouped.set(key, { item, count: 1, jumpTo: jumpDate(item, today) })
  }

  const ahead = (hit: SearchHit) => hit.item.end >= today
  return [...grouped.values()]
    .sort((a, b) => {
      if (ahead(a) !== ahead(b)) return ahead(a) ? -1 : 1
      const byStart = a.item.start.localeCompare(b.item.start)
      return (ahead(a) ? byStart : -byStart) || a.item.title.localeCompare(b.item.title)
    })
    .slice(0, limit)
}

/** How many hits there are in all, for "and 3 more": the same search without the limit. */
export const countHits = (items: readonly CalendarItem[], query: string, today: string): number =>
  searchItems(items, query, today, Number.MAX_SAFE_INTEGER).length
