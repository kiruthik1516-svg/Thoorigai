import { describe, expect, it } from 'vitest'
import {
  BATCH_GRACE_DAYS,
  batchEndDate,
  batchSchedule,
  closedDaysOf,
  customBatchEnd,
  endedBefore,
  formatClassDays,
  fullWeekdayName,
  isBatchEnded,
  isClassDay,
  lastClassDayOnOrBefore,
  normalizeClassDays,
  parseCourseDuration,
  weekdayName,
} from '@/lib/batch-schedule'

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

describe('batchEndDate', () => {
  it('adds the course length to the start date', () => {
    expect(batchEndDate('2026-12-21', '3 Months')).toBe('2027-03-21')
    expect(batchEndDate('2026-11-30', '3 Months')).toBe('2027-02-28')
    expect(batchEndDate('2026-12-01', '12 weeks')).toBe('2027-02-23')
    expect(batchEndDate('2026-12-01', '1.5 Months')).toBe('2027-01-16')
  })

  it('is null when the start date or the length is unknown', () => {
    expect(batchEndDate(null, '3 Months')).toBeNull()
    expect(batchEndDate('2026-12-21', 'Flexible')).toBeNull()
    expect(batchEndDate('not-a-date', '3 Months')).toBeNull()
  })
})

describe('the grace period', () => {
  it('is a week', () => {
    expect(BATCH_GRACE_DAYS).toBe(7)
    expect(endedBefore('2026-12-09')).toBe('2026-12-02')
  })

  it('keeps a batch current until a week after its end date', () => {
    expect(isBatchEnded('2026-12-02', '2026-12-09')).toBe(false)
    expect(isBatchEnded('2026-12-01', '2026-12-09')).toBe(true)
    expect(isBatchEnded('2027-01-01', '2026-12-09')).toBe(false)
  })

  it('never ends a batch with no end date', () => {
    expect(isBatchEnded(null, '2026-12-09')).toBe(false)
    expect(isBatchEnded(undefined, '2026-12-09')).toBe(false)
  })
})

describe('batchSchedule with a saved end date', () => {
  it('uses the saved end date over the course length', () => {
    const s = batchSchedule('2026-07-01', '3 Months', '2026-10-15', '2026-12-01')
    expect(s).toMatchObject({ endDate: '2026-12-01', state: 'running' })
    expect(s?.label).toMatch(/^Week \d+ of \d+$/)
  })

  it('keeps the month label when the saved date is the course length', () => {
    expect(batchSchedule('2026-07-01', '6 Months', '2026-11-20', '2027-01-01')?.label).toBe('Month 5 of 6')
  })

  it('ignores a saved end date before the start', () => {
    expect(batchSchedule('2026-07-01', '3 Months', '2026-07-10', '2026-06-01')?.endDate).toBe('2026-10-01')
  })

  it('runs with no end when the length is unknown and none is saved', () => {
    expect(batchSchedule('2026-07-01', 'Flexible', '2026-07-10', null)).toMatchObject({
      endDate: null,
      label: 'Running',
    })
  })

  it('knows the end of a batch whose length is unknown but whose end date was set', () => {
    expect(batchSchedule('2026-07-01', 'Flexible', '2026-07-10', '2026-09-01')).toMatchObject({
      endDate: '2026-09-01',
      state: 'running',
    })
  })
})

describe('customBatchEnd', () => {
  it('adds days, weeks or whole months to the start', () => {
    expect(customBatchEnd('2026-12-21', 20, 'days')).toBe('2027-01-10')
    expect(customBatchEnd('2026-12-21', 3, 'weeks')).toBe('2027-01-11')
    expect(customBatchEnd('2026-11-30', 3, 'months')).toBe('2027-02-28')
  })

  it('is null for a missing start or a length that is not a whole number of at least 1', () => {
    expect(customBatchEnd(null, 20, 'days')).toBeNull()
    expect(customBatchEnd('2026-12-21', 0, 'days')).toBeNull()
    expect(customBatchEnd('2026-12-21', 1.5, 'days')).toBeNull()
    expect(customBatchEnd('2026-12-21', Number.NaN, 'days')).toBeNull()
  })
})

describe('class days', () => {
  const monToFri = [1, 2, 3, 4, 5]
  const monToSat = [1, 2, 3, 4, 5, 6]

  it('moves a weekend end back to the last class day', () => {
    // 21 Mar 2027 is a Sunday.
    expect(batchEndDate('2026-12-21', '3 Months', monToFri)).toBe('2027-03-19')
    expect(batchEndDate('2026-12-21', '3 Months', monToSat)).toBe('2027-03-20')
    expect(batchEndDate('2026-12-21', '3 Months', [1, 2, 3, 4, 5, 6, 7])).toBe('2027-03-21')
  })

  it('leaves a class-day end and a missing schedule alone', () => {
    expect(batchEndDate('2026-12-21', '6 Months', monToFri)).toBe('2027-06-21')
    expect(batchEndDate('2026-12-21', '3 Months')).toBe('2027-03-21')
    expect(batchEndDate('2026-12-21', '3 Months', [])).toBe('2027-03-21')
  })

  it('works for weeks and for a custom length', () => {
    // 12 weeks from Saturday 19 Dec is Saturday 13 Mar.
    expect(batchEndDate('2026-12-19', '12 weeks', monToFri)).toBe('2027-03-12')
    expect(customBatchEnd('2026-12-21', 20, 'days', monToFri)).toBe('2027-01-08')
    expect(customBatchEnd('2026-12-21', 20, 'days', monToSat)).toBe('2027-01-09')
  })

  it('never goes before the start date', () => {
    // A one-day batch that starts on a Saturday, for Monday–Friday classes.
    expect(lastClassDayOnOrBefore('2026-12-19', '2026-12-19', monToFri)).toBe('2026-12-19')
    expect(lastClassDayOnOrBefore('2026-12-20', '2026-12-19', monToFri)).toBe('2026-12-19')
  })

  it('shapes the schedule from the class days', () => {
    expect(batchSchedule('2026-12-21', '3 Months', '2027-01-10', null, monToFri)?.endDate).toBe('2027-03-19')
    // A saved end date still wins.
    expect(batchSchedule('2026-12-21', '3 Months', '2027-01-10', '2027-03-21', monToFri)?.endDate).toBe('2027-03-21')
  })

  it('names the weekday and the schedule', () => {
    expect(weekdayName('2027-03-21')).toBe('Sun')
    expect(weekdayName('2027-03-19')).toBe('Fri')
    expect(formatClassDays([1, 2, 3, 4, 5])).toBe('Mon–Fri')
    expect(formatClassDays([1, 2, 3, 4, 5, 6])).toBe('Mon–Sat')
    expect(formatClassDays([1, 3, 5])).toBe('Mon, Wed, Fri')
    expect(formatClassDays([1, 2, 3, 4, 5, 6, 7])).toBe('Every day')
  })

  it('cleans a class-day list', () => {
    expect(normalizeClassDays([5, 1, 1, 9, 0, 2.5])).toEqual([1, 5])
    expect(normalizeClassDays([])).toEqual([1, 2, 3, 4, 5])
    expect(normalizeClassDays(undefined)).toEqual([1, 2, 3, 4, 5])
  })

  it('says whether a student attends on a date', () => {
    // 12 Dec 2026 is a Saturday.
    expect(isClassDay('2026-12-12', [1, 2, 3, 4, 5])).toBe(false)
    expect(isClassDay('2026-12-12', [1, 2, 3, 4, 5, 6])).toBe(true)
    expect(isClassDay('2026-12-11', [1, 2, 3, 4, 5])).toBe(true)
    // No schedule, or a date that is not a date, never hides anyone.
    expect(isClassDay('2026-12-12', null)).toBe(true)
    expect(isClassDay('not-a-date', [1])).toBe(true)
    expect(fullWeekdayName('2026-12-12')).toBe('Saturday')
    expect(fullWeekdayName('nope')).toBe('')
  })
})

describe('days classes are closed on the calendar', () => {
  const monToFri = [1, 2, 3, 4, 5]
  const monToSat = [1, 2, 3, 4, 5, 6]
  // 2027: 19 Mar is a Friday, 20 Mar a Saturday, 21 Mar a Sunday (the 3-month end of a batch that starts on 21 Dec).
  const friClosed = closedDaysOf(['2027-03-19'])

  it('moves the end date earlier, to the last day the batch meets', () => {
    expect(batchEndDate('2026-12-21', '3 Months', monToFri, friClosed)).toBe('2027-03-18')
    // Saturday classes: the Saturday is the end, so a closed Friday changes nothing...
    expect(batchEndDate('2026-12-21', '3 Months', monToSat, friClosed)).toBe('2027-03-20')
    // ...and a closed Saturday moves it to Friday, then to Thursday when Friday is closed too.
    expect(batchEndDate('2026-12-21', '3 Months', monToSat, closedDaysOf(['2027-03-20']))).toBe('2027-03-19')
    expect(batchEndDate('2026-12-21', '3 Months', monToSat, closedDaysOf(['2027-03-20', '2027-03-19']))).toBe(
      '2027-03-18',
    )
  })

  it('never moves later, and a closure in the middle of the batch changes nothing', () => {
    expect(batchEndDate('2026-12-21', '3 Months', monToFri, closedDaysOf(['2027-02-10']))).toBe('2027-03-19')
    expect(batchEndDate('2026-12-21', '3 Months', monToFri, closedDaysOf([]))).toBe('2027-03-19')
    expect(batchEndDate('2026-12-21', '3 Months', monToFri, null)).toBe('2027-03-19')
  })

  it('walks back through a closure that runs over the weekend', () => {
    const week = closedDaysOf(['2027-03-17', '2027-03-18', '2027-03-19', '2027-03-20', '2027-03-21'])
    expect(batchEndDate('2026-12-21', '3 Months', monToFri, week)).toBe('2027-03-16')
  })

  it('still skips closed days when no class days are known, but not weekends', () => {
    expect(batchEndDate('2026-12-21', '3 Months', null, friClosed)).toBe('2027-03-21')
    expect(batchEndDate('2026-12-21', '3 Months', null, closedDaysOf(['2027-03-21']))).toBe('2027-03-20')
    expect(batchEndDate('2026-12-21', '3 Months', [], closedDaysOf(['2027-03-21', '2027-03-20']))).toBe('2027-03-19')
  })

  it('never goes before the start date, however long the closure', () => {
    const everyDay = closedDaysOf(Array.from({ length: 40 }, (_, i) => `2027-06-${String(i + 1).padStart(2, '0')}`))
    expect(lastClassDayOnOrBefore('2027-06-30', '2027-06-01', null, everyDay)).toBe('2027-06-01')
  })

  it('applies to a custom length and to the schedule worked out from the course', () => {
    // 20 days after Monday 21 Dec is Sunday 10 Jan; Friday 8 Jan closed -> Thursday 7 Jan.
    expect(customBatchEnd('2026-12-21', 20, 'days', monToFri, closedDaysOf(['2027-01-08']))).toBe('2027-01-07')
    expect(batchSchedule('2026-12-21', '3 Months', '2027-01-10', null, monToFri, friClosed)?.endDate).toBe('2027-03-18')
    // A saved end date still wins over the course length.
    expect(batchSchedule('2026-12-21', '3 Months', '2027-01-10', '2027-03-19', monToFri, friClosed)?.endDate).toBe(
      '2027-03-19',
    )
  })
})
