import { describe, expect, it } from 'vitest'
import { batchSchedule, parseCourseDuration } from '@/lib/batch-schedule'

describe('parseCourseDuration', () => {
  it('reads months and weeks, with decimals and any case', () => {
    expect(parseCourseDuration('6 Months')).toEqual({ amount: 6, unit: 'months' })
    expect(parseCourseDuration('1 Month')).toEqual({ amount: 1, unit: 'months' })
    expect(parseCourseDuration('1.5 Months')).toEqual({ amount: 1.5, unit: 'months' })
    expect(parseCourseDuration('12 weeks')).toEqual({ amount: 12, unit: 'weeks' })
    expect(parseCourseDuration(' 6 WEEKS ')).toEqual({ amount: 6, unit: 'weeks' })
  })

  it('returns null for text it cannot read', () => {
    for (const value of [null, undefined, '', 'null', 'Standard', 'Flexible', '0 months']) {
      expect(parseCourseDuration(value)).toBeNull()
    }
  })
})

describe('batchSchedule', () => {
  it('counts months by the calendar and ends on the same day of the last month', () => {
    const s = batchSchedule('2026-07-01', '6 Months', '2026-11-20')
    expect(s).toMatchObject({ endDate: '2027-01-01', state: 'running', label: 'Month 5 of 6' })
    expect(s?.percent).toBeGreaterThan(70)
    expect(s?.percent).toBeLessThan(80)
  })

  it('starts at month 1 and moves to month 2 on the same day of the next month', () => {
    expect(batchSchedule('2026-07-15', '3 Months', '2026-07-15')?.label).toBe('Month 1 of 3')
    expect(batchSchedule('2026-07-15', '3 Months', '2026-08-14')?.label).toBe('Month 1 of 3')
    expect(batchSchedule('2026-07-15', '3 Months', '2026-08-15')?.label).toBe('Month 2 of 3')
  })

  it('clamps a month-end start into a shorter month', () => {
    expect(batchSchedule('2026-01-31', '1 Month', '2026-02-10')?.endDate).toBe('2026-02-28')
  })

  it('counts weeks', () => {
    expect(batchSchedule('2026-10-01', '12 weeks', '2026-10-30')).toMatchObject({
      endDate: '2026-12-24',
      label: 'Week 5 of 12',
    })
  })

  it('handles a part month by weeks', () => {
    const s = batchSchedule('2026-11-01', '1.5 Months', '2026-11-20')
    expect(s?.endDate).toBe('2026-12-16')
    expect(s?.label).toMatch(/^Week \d+ of \d+$/)
  })

  it('says when a batch has ended, and on the end day', () => {
    expect(batchSchedule('2026-01-01', '3 Months', '2026-05-01')).toMatchObject({
      state: 'ended',
      percent: 100,
      label: 'Ended 30 days ago',
    })
    expect(batchSchedule('2026-01-01', '3 Months', '2026-04-01')?.label).toBe('Ends today')
  })

  it('says when a batch has not started', () => {
    expect(batchSchedule('2026-12-10', '6 Months', '2026-12-08')).toMatchObject({
      state: 'upcoming',
      daysLeft: 2,
      label: 'Starts in 2 days',
    })
    expect(batchSchedule('2026-12-09', '6 Months', '2026-12-08')?.label).toBe('Starts tomorrow')
  })

  it('still shows a running batch when the course has no readable duration', () => {
    expect(batchSchedule('2026-07-01', null, '2026-12-08')).toMatchObject({
      endDate: null,
      state: 'running',
      percent: null,
      label: 'Running',
    })
  })

  it('returns null without a valid start date', () => {
    expect(batchSchedule(undefined, '6 Months', '2026-12-08')).toBeNull()
    expect(batchSchedule('Full Stack - Python', '6 Months', '2026-12-08')).toBeNull()
  })
})
