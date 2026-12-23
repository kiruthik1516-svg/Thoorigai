import { describe, expect, it } from 'vitest'
import { attendancePercent, tallyAttendance } from '@/lib/attendance'
import {
  buildAttendanceLog,
  completionDate,
  formatLogPercent,
  formatSlashDate,
  type LogCellKind,
} from '@/lib/attendance-log'

const rec = (sessionDate: string, status: string) => ({ sessionDate, status })

/** The sample sheet the academy supplied: 19 Nov – 19 Dec 2026, Monday–Saturday, 24 present and 3 absent. */
function templateRecords() {
  const present = [
    ...[19, 21, 23, 24, 25, 26, 27, 28, 30].map((d) => `2026-11-${String(d).padStart(2, '0')}`),
    ...[1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 15, 16, 17, 18, 19].map((d) => `2026-12-${String(d).padStart(2, '0')}`),
  ].map((d) => rec(d, 'Present'))
  const absent = ['2026-11-20', '2026-12-10', '2026-12-14'].map((d) => rec(d, 'Absent'))
  return [...present, ...absent]
}

const kinds = (log: ReturnType<typeof buildAttendanceLog>, monthIndex: number): Record<number, LogCellKind> =>
  Object.fromEntries(log.months[monthIndex].cells.map((c) => [c.day, c.kind]))

describe('buildAttendanceLog', () => {
  const sample = buildAttendanceLog({
    records: templateRecords(),
    startDate: '2026-11-19',
    endDate: '2026-12-19',
    classDays: [1, 2, 3, 4, 5, 6],
    today: '2026-12-19',
  })

  it('reproduces the sample sheet: two month rows, 24 present, 3 absent, 27 working days, 88.9%', () => {
    expect(sample.months.map((m) => m.label)).toEqual(['Nov 2026', 'Dec 2026'])
    expect(sample.months.map((m) => [m.present, m.absent])).toEqual([
      [9, 1],
      [15, 2],
    ])
    expect(sample.workingDays).toBe(27)
    expect(sample.present).toBe(24)
    expect(sample.absent).toBe(3)
    expect(sample.percent).toBe(88.9)
    expect(formatLogPercent(sample.percent)).toBe('88.9%')
  })

  it('marks Sundays S, leaves unrecorded class days blank and greys the days a month does not have', () => {
    const nov = kinds(sample, 0)
    for (const sunday of [1, 8, 15, 22, 29]) expect(nov[sunday]).toBe('sunday')
    expect(nov[2]).toBe('none') // a Monday before the batch started: blank, not a day off
    expect(nov[19]).toBe('present')
    expect(nov[20]).toBe('absent')
    expect(nov[31]).toBe('void')
    const dec = kinds(sample, 1)
    for (const sunday of [6, 13, 20, 27]) expect(dec[sunday]).toBe('sunday')
    expect(dec[10]).toBe('absent')
    expect(dec[31]).toBe('none')
    expect(sample.months.every((m) => m.cells.length === 31)).toBe(true)
  })

  it('explains only the symbols that appear on the sheet', () => {
    expect(sample.legend).toEqual(['present', 'absent', 'sunday'])
  })

  it('treats Saturday as a day off on a Monday–Friday batch, and says so in the legend', () => {
    const log = buildAttendanceLog({
      records: [rec('2026-12-07', 'Present')],
      startDate: '2026-12-07',
      endDate: '2026-12-13',
      classDays: [1, 2, 3, 4, 5],
      today: '2026-12-19',
    })
    const dec = kinds(log, 0)
    expect(dec[12]).toBe('off') // Saturday
    expect(dec[13]).toBe('sunday')
    expect(log.legend).toEqual(['present', 'absent', 'sunday', 'off'])
  })

  it('uses Monday–Friday when the student has no class days saved', () => {
    const log = buildAttendanceLog({ records: [], startDate: '2026-12-01', endDate: '2026-12-31', today: '2026-12-19' })
    expect(kinds(log, 0)[5]).toBe('off') // Saturday 5 Dec
  })

  it('shows a session recorded on a day off instead of hiding it', () => {
    const log = buildAttendanceLog({
      records: [rec('2026-12-13', 'Present')], // a Sunday
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      classDays: [1, 2, 3, 4, 5, 6],
      today: '2026-12-19',
    })
    expect(kinds(log, 0)[13]).toBe('present')
    expect(log.present).toBe(1)
  })

  it('counts late as attended and leaves exempt sessions out of the totals', () => {
    const log = buildAttendanceLog({
      records: [
        rec('2026-12-01', 'Present'),
        rec('2026-12-02', 'Late'),
        rec('2026-12-03', 'Absent'),
        rec('2026-12-04', 'Exempt'),
        rec('2026-12-07', 'Excused'),
      ],
      startDate: '2026-12-01',
      endDate: '2026-12-07',
      today: '2026-12-19',
    })
    const dec = kinds(log, 0)
    expect([dec[2], dec[4], dec[7]]).toEqual(['late', 'exempt', 'exempt'])
    expect(log.months[0].present).toBe(2)
    expect(log.workingDays).toBe(3)
    expect(log.present).toBe(2)
    expect(log.absent).toBe(1)
    expect(log.percent).toBe(66.7)
    expect(log.legend).toEqual(['present', 'late', 'absent', 'exempt', 'sunday', 'off'])
  })

  it('agrees with the one attendance definition used by the other screens', () => {
    const statuses = ['Present', 'Present', 'Late', 'Absent', 'Exempt', 'Present', 'Absent', 'Excused', 'Present']
    const records = statuses.map((status, i) => rec(`2026-12-${String(i + 1).padStart(2, '0')}`, status))
    const log = buildAttendanceLog({ records, startDate: '2026-12-01', endDate: '2026-12-09', today: '2026-12-19' })
    const tally = tallyAttendance(statuses)
    expect(log.workingDays).toBe(tally.counted)
    expect(log.present).toBe(tally.attended)
    expect(Math.round(log.percent ?? -1)).toBe(attendancePercent(tally))
  })

  it('widens the rows to cover a session recorded outside the batch dates', () => {
    const log = buildAttendanceLog({
      records: [rec('2026-10-30', 'Present'), rec('2027-01-04', 'Absent')],
      startDate: '2026-11-02',
      endDate: '2026-12-18',
      today: '2026-12-19',
    })
    expect(log.months.map((m) => m.key)).toEqual(['2026-10', '2026-11', '2026-12', '2027-01'])
    expect(log.workingDays).toBe(2)
  })

  it('keeps the first of two records for the same day and ignores unreadable dates', () => {
    const log = buildAttendanceLog({
      records: [
        rec('2026-12-01', 'Absent'),
        rec('2026-12-01', 'Present'),
        rec('2026-12-32', 'Present'),
        rec('x', 'Present'),
      ],
      startDate: '2026-12-01',
      endDate: '2026-12-02',
      today: '2026-12-19',
    })
    expect(log.workingDays).toBe(1)
    expect(log.absent).toBe(1)
  })

  it('still draws the batch months when nothing is recorded yet, with no percentage', () => {
    const log = buildAttendanceLog({ records: [], startDate: '2026-12-01', endDate: '2027-02-10', today: '2026-12-19' })
    expect(log.months.map((m) => m.label)).toEqual(['Dec 2026', 'Jan 2027', 'Feb 2027'])
    expect(log.workingDays).toBe(0)
    expect(log.percent).toBeNull()
    expect(formatLogPercent(log.percent)).toBe('—')
  })

  it('falls back to the current month with no dates and no records', () => {
    const log = buildAttendanceLog({ records: [], today: '2026-12-19' })
    expect(log.months.map((m) => m.key)).toEqual(['2026-12'])
  })

  it('ignores an end date before the start date', () => {
    const log = buildAttendanceLog({ records: [], startDate: '2026-12-10', endDate: '2026-11-01', today: '2026-12-19' })
    expect(log.months.map((m) => m.key)).toEqual(['2026-12'])
  })

  it('gets February right, leap years included', () => {
    const february = (start: string) =>
      buildAttendanceLog({ records: [], startDate: start, endDate: start, today: '2026-12-19' }).months[0]
    const plain = february('2026-02-10')
    expect(plain.cells.filter((c) => c.kind === 'void').map((c) => c.day)).toEqual([29, 30, 31])
    const leap = february('2028-02-10')
    expect(leap.cells.filter((c) => c.kind === 'void').map((c) => c.day)).toEqual([30, 31])
  })

  it('keeps the most recent 36 months when the range is absurd (a mistyped year)', () => {
    const log = buildAttendanceLog({ records: [], startDate: '1990-01-01', endDate: '2026-12-19', today: '2026-12-19' })
    expect(log.months).toHaveLength(36)
    expect(log.months.at(0)?.key).toBe('2024-01')
    expect(log.months.at(-1)?.key).toBe('2026-12')
  })
})

describe('days the calendar closes classes', () => {
  const base = {
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    classDays: [1, 2, 3, 4, 5],
    today: '2026-12-31',
  }

  it('shows a closed class day with no record as H, and counts nothing for it', () => {
    // Fri 25 Dec 2026 is a class day for a Monday-to-Friday batch.
    const log = buildAttendanceLog({
      ...base,
      records: [rec('2026-12-24', 'Present'), rec('2026-12-28', 'Absent')],
      closedDays: ['2026-12-25'],
    })
    const dec = kinds(log, 0)
    expect(dec[25]).toBe('closed')
    expect(dec[24]).toBe('present')
    expect(log.workingDays).toBe(2)
    expect(log.percent).toBe(50)
    expect(log.legend).toContain('closed')
  })

  it('keeps a record made on a closed day: a make-up class that was held counts', () => {
    const log = buildAttendanceLog({ ...base, records: [rec('2026-12-25', 'Present')], closedDays: ['2026-12-25'] })
    expect(kinds(log, 0)[25]).toBe('present')
    expect(log.present).toBe(1)
    expect(log.legend).not.toContain('closed')
  })

  it('leaves Sundays and weekly offs as they are when they are also closed', () => {
    // Sun 27 Dec and Sat 26 Dec are not class days for this batch.
    const log = buildAttendanceLog({ ...base, records: [], closedDays: ['2026-12-26', '2026-12-27'] })
    expect(kinds(log, 0)[26]).toBe('off')
    expect(kinds(log, 0)[27]).toBe('sunday')
    expect(log.legend).not.toContain('closed')
  })

  it('takes a set or a list, and none at all', () => {
    const a = buildAttendanceLog({ ...base, records: [], closedDays: new Set(['2026-12-25']) })
    const b = buildAttendanceLog({ ...base, records: [], closedDays: ['2026-12-25'] })
    const c = buildAttendanceLog({ ...base, records: [], closedDays: null })
    expect(kinds(a, 0)[25]).toBe('closed')
    expect(kinds(b, 0)[25]).toBe('closed')
    expect(kinds(c, 0)[25]).toBe('none')
  })
})

describe('completionDate', () => {
  const day = (sessionDate: string) => ({ sessionDate })

  it('is the batch end when every session is on or before it', () => {
    expect(completionDate('2026-12-17', [day('2026-11-19'), day('2026-12-17')])).toBe('2026-12-17')
    expect(completionDate('2026-12-17', [])).toBe('2026-12-17')
  })

  it('moves to the last recorded session when that is after the batch end', () => {
    expect(completionDate('2026-12-17', [day('2026-12-18'), day('2026-12-19'), day('2026-12-01')])).toBe('2026-12-19')
  })

  it('does not depend on the order of the records', () => {
    const records = [day('2026-12-19'), day('2026-12-05'), day('2026-12-18')]
    expect(completionDate('2026-12-17', records)).toBe('2026-12-19')
    expect(completionDate('2026-12-17', [...records].reverse())).toBe('2026-12-19')
  })

  it('stays unknown when the batch has no end date: a running batch is not "completed" by its latest session', () => {
    expect(completionDate(null, [day('2026-12-19')])).toBeNull()
    expect(completionDate(undefined, [day('2026-12-19')])).toBeNull()
    expect(completionDate('not a date', [day('2026-12-19')])).toBeNull()
  })

  it('ignores a record whose date is not a real date', () => {
    expect(completionDate('2026-12-17', [day('2026-13-45'), day('garbage'), day('')])).toBe('2026-12-17')
  })

  it('agrees with the grid: the last month row is the completion date’s month', () => {
    const records = [{ sessionDate: '2027-01-02', status: 'Present' }]
    const log = buildAttendanceLog({
      records,
      startDate: '2026-12-01',
      endDate: completionDate('2026-12-17', records),
      today: '2027-01-10',
    })
    expect(log.months.at(-1)?.key).toBe('2027-01')
  })
})

describe('formatSlashDate', () => {
  it('writes day/month/year', () => {
    expect(formatSlashDate('2026-11-19')).toBe('19/11/2026')
  })
  it('gives a dash for a missing or invalid date', () => {
    expect(formatSlashDate(undefined)).toBe('—')
    expect(formatSlashDate('')).toBe('—')
    expect(formatSlashDate('2026-02-31')).toBe('—')
  })
})
