import { describe, expect, it } from 'vitest'
import { attendancePercent, isLowAttendance, tallyAttendance } from './attendance'

describe('attendance rule', () => {
  it('counts Late as attended and leaves Exempt/Excused out', () => {
    const tally = tallyAttendance(['Present', 'Late', 'Absent', 'Exempt', 'Excused'])
    expect(tally).toEqual({ counted: 3, attended: 2 })
    expect(attendancePercent(tally)).toBe(67)
  })

  it('has no percentage until a session counts', () => {
    expect(attendancePercent(tallyAttendance(['Exempt']))).toBeNull()
    expect(isLowAttendance(tallyAttendance(['Exempt']))).toBe(false)
  })

  it('flags attendance below 75%', () => {
    expect(isLowAttendance({ counted: 4, attended: 3 })).toBe(false)
    expect(isLowAttendance({ counted: 4, attended: 2 })).toBe(true)
  })
})

describe('class days and streaks', () => {
  it('steps over Sundays', async () => {
    const { shiftClassDay, weekdayOf } = await import('@/lib/attendance')
    expect(weekdayOf('2026-12-06')).toBe(0)
    expect(shiftClassDay('2026-12-05', 1)).toBe('2026-12-07')
    expect(shiftClassDay('2026-12-07', -1)).toBe('2026-12-05')
    expect(shiftClassDay('2026-12-08', 1)).toBe('2026-12-09')
  })
})
