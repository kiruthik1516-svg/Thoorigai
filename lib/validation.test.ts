import { describe, expect, it } from 'vitest'
import {
  attendanceSchema,
  certificateSchema,
  courseSchema,
  paymentSchema,
  studentSchema,
  studentUpdateSchema,
  passwordSchema,
} from './validation'
import { addDaysIso, indiaToday } from './dates'

describe('batch dates', () => {
  it('accepts a start date up to a year ahead and refuses a later one', () => {
    expect(studentUpdateSchema.safeParse({ batchStartDate: addDaysIso(indiaToday(), 300) }).success).toBe(true)
    const result = studentUpdateSchema.safeParse({ batchStartDate: addDaysIso(indiaToday(), 400) })
    expect(result.error?.issues[0]?.message).toContain('more than a year ahead')
  })

  it('does not cap the end date, which a long course pushes further out', () => {
    expect(studentUpdateSchema.safeParse({ batchEndDate: addDaysIso(indiaToday(), 500) }).success).toBe(true)
  })
})

describe('course duration', () => {
  const course = { name: 'Web', fee: 100 }
  it('is required and must be readable as weeks or months', () => {
    expect(courseSchema.safeParse(course).success).toBe(false)
    expect(courseSchema.safeParse({ ...course, duration: '  ' }).success).toBe(false)
    expect(courseSchema.safeParse({ ...course, duration: 'a while' }).success).toBe(false)
    expect(courseSchema.safeParse({ ...course, duration: '6 weeks' }).success).toBe(true)
    expect(courseSchema.safeParse({ ...course, duration: '1.5 Months' }).success).toBe(true)
  })
})

describe('student names', () => {
  const enrol = { phone: '9876543210', course: 'Web', total: 1 }

  it('tidies a dot typed where a space belongs, on registration', () => {
    expect(studentSchema.parse({ ...enrol, name: 'JOHN SAMUEL.J' }).name).toBe('JOHN SAMUEL J')
    expect(studentSchema.parse({ ...enrol, name: '  JAISHNAVI P.M ' }).name).toBe('JAISHNAVI P M')
  })

  it('tidies it on edit, and leaves a name alone when it is not part of the edit', () => {
    expect(studentUpdateSchema.parse({ name: 'NAVITHA.U' })).toEqual({ name: 'NAVITHA U' })
    expect(studentUpdateSchema.parse({ batch: '2026-12-19' })).toEqual({ batch: '2026-12-19' })
  })

  it('keeps a name that needs no tidying, including usual initials', () => {
    expect(studentSchema.parse({ ...enrol, name: 'Asha' }).name).toBe('Asha')
    expect(studentSchema.parse({ ...enrol, name: 'A.K. KUMAR' }).name).toBe('A.K. KUMAR')
  })

  it('still requires a name', () => {
    expect(studentSchema.safeParse({ ...enrol, name: '   ' }).success).toBe(false)
    expect(studentUpdateSchema.safeParse({ name: '' }).success).toBe(false)
  })
})

describe('validation schemas', () => {
  it('accepts valid student and payment payloads and rejects invalid boundaries', () => {
    expect(studentSchema.safeParse({ name: 'Asha', phone: '9876543210', course: 'Web', total: 10000 }).success).toBe(
      true,
    )
    expect(studentSchema.safeParse({ name: '', phone: '', total: 0 }).success).toBe(false)
    // A course must be named; there is no silent default course any more.
    expect(studentSchema.safeParse({ name: 'Asha', phone: '9876543210', total: 10000 }).success).toBe(false)
    expect(studentSchema.safeParse({ name: 'Asha', phone: 'call me', course: 'Web', total: 1 }).success).toBe(false)
    // The all-zero placeholder from the old imports is not a phone number, in either phone field.
    expect(studentSchema.safeParse({ name: 'Asha', phone: '0000000000', course: 'Web', total: 1 }).success).toBe(false)
    expect(studentSchema.safeParse({ name: 'Asha', phone: '000 0000 000', course: 'Web', total: 1 }).success).toBe(
      false,
    )
    expect(
      studentSchema.safeParse({ name: 'Asha', phone: '9876543210', altPhone: '0000000000', course: 'Web', total: 1 })
        .success,
    ).toBe(false)
    expect(
      studentSchema.safeParse({ name: 'Asha', phone: '98765 43210', course: 'Web', total: 1, email: 'not-an-email' })
        .success,
    ).toBe(false)
    // Blank optional fields from the form mean "not given".
    expect(
      studentSchema.safeParse({ name: 'Asha', phone: '+91 98765-43210', course: 'Web', total: 1, email: '', dob: '' })
        .success,
    ).toBe(true)
    expect(
      studentSchema.safeParse({ name: 'Asha', phone: '9876543210', course: 'Web', total: 1, dob: '2001-02-30' })
        .success,
    ).toBe(false)
    expect(paymentSchema.safeParse({ studentId: 1, amount: 1, method: 'UPI', date: '2026-03-31' }).success).toBe(true)
    expect(paymentSchema.safeParse({ studentId: 0, amount: 0, method: '', date: '31/03/2026' }).success).toBe(false)
    expect(paymentSchema.safeParse({ studentId: 1, amount: 1, method: 'UPI', date: '2026-02-31' }).success).toBe(false)
    expect(paymentSchema.safeParse({ studentId: 1, amount: 1, method: 'UPI', date: '2999-01-01' }).success).toBe(false)
  })

  it('refuses payment dates before 2020', () => {
    const pay = (date: string) => paymentSchema.safeParse({ studentId: 1, amount: 1, method: 'UPI', date }).success
    expect(pay('2006-04-12')).toBe(false)
    expect(pay('2019-12-31')).toBe(false)
    expect(pay('2020-01-01')).toBe(true)
  })

  it('refuses certificate issue dates before 2020', () => {
    const issue = (issueDate: string) => certificateSchema.safeParse({ studentRegisterId: 1, issueDate }).success
    expect(issue('2006-04-12')).toBe(false)
    expect(issue('2019-12-31')).toBe(false)
    expect(issue('2020-01-01')).toBe(true)
    expect(issue('2999-01-01')).toBe(false)
  })

  it('accepts only the listed payment methods and stores their canonical names', () => {
    expect(paymentSchema.parse({ studentId: 1, amount: 1, method: ' online transfer ' }).method).toBe('Bank Transfer')
    expect(paymentSchema.safeParse({ studentId: 1, amount: 1, method: 'Barter' }).success).toBe(false)
    expect(
      studentSchema.parse({ name: 'Asha', phone: '9876543210', course: 'Web', total: 1, paymentMethod: 'cash' })
        .paymentMethod,
    ).toBe('Cash')
    expect(studentSchema.parse({ name: 'Asha', phone: '9876543210', course: 'Web', total: 1 }).paymentMethod).toBe(
      undefined,
    )
  })

  it('accepts only the supported attendance statuses and ISO session dates', () => {
    const base = { studentId: 1, courseId: 'CRS-01', sessionDate: '2026-03-31' }
    expect(attendanceSchema.safeParse({ ...base, status: 'Exempt' }).success).toBe(true)
    expect(attendanceSchema.safeParse({ ...base, status: 'Late' }).success).toBe(false)
    expect(attendanceSchema.safeParse({ ...base, status: 'Tardy' }).success).toBe(false)
    expect(attendanceSchema.safeParse({ ...base, sessionDate: '31/03/2026', status: 'Present' }).success).toBe(false)
    expect(attendanceSchema.safeParse({ ...base, sessionDate: '2999-01-01', status: 'Present' }).success).toBe(false)
  })

  it('enforces simple and secure password requirements', () => {
    // Valid passwords (8+ chars, at least 1 letter, at least 1 number)
    expect(passwordSchema.safeParse('Secret123').success).toBe(true)
    expect(passwordSchema.safeParse('Thoorigai2026!').success).toBe(true)
    expect(passwordSchema.safeParse('adminPass1').success).toBe(true)

    // Invalid: under 8 characters
    expect(passwordSchema.safeParse('Pass1').success).toBe(false)

    // Invalid: no numbers
    expect(passwordSchema.safeParse('PasswordOnly').success).toBe(false)

    // Invalid: no letters
    expect(passwordSchema.safeParse('1234567890').success).toBe(false)

    // Invalid: excessively long (> 128 chars)
    expect(passwordSchema.safeParse('A1' + 'x'.repeat(128)).success).toBe(false)
  })
})
