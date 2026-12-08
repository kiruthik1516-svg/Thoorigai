import { describe, expect, it } from 'vitest'
import { courseLabel } from '@/modules/students/course-label'

const durations = new Map<string, string | undefined>([
  ['professional course', '6 Months'],
  ['summer camp', undefined],
  ['elite course', 'null'],
])

describe('courseLabel', () => {
  it('leads with the track an imported student is learning, and shows the plan under it', () => {
    expect(courseLabel({ course: 'Professional Course', batch: 'Full Stack - Python' }, durations)).toEqual({
      title: 'Full Stack - Python',
      plan: 'Professional Course · 6 Months',
    })
  })

  it('leads with the plan when the batch is a date (students enrolled in the app)', () => {
    expect(courseLabel({ course: 'Professional Course', batch: '2026-12-08' }, durations)).toEqual({
      title: 'Professional Course',
      plan: '6 Months',
    })
  })

  it('leaves out a missing or unreadable duration', () => {
    expect(courseLabel({ course: 'Summer Camp', batch: 'Core Java' }, durations)).toEqual({
      title: 'Core Java',
      plan: 'Summer Camp',
    })
    expect(courseLabel({ course: 'Elite Course', batch: '2026-12-08' }, durations)).toEqual({
      title: 'Elite Course',
      plan: null,
    })
  })

  it('falls back to the plan when the batch is blank', () => {
    expect(courseLabel({ course: 'Summer Camp', batch: '  ' }, durations).title).toBe('Summer Camp')
  })
})
