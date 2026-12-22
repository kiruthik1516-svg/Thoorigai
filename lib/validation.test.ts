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

  describe('a first payment made in several ways', () => {
    const enrol = { name: 'Asha', phone: '9876543210', course: 'Web', total: 25000, paid: 6000 }
    const cash = { method: 'Cash', amount: 3000 }
    const upi = { method: 'UPI', amount: 3000, transactionId: ' UTR-1 ' }

    it('accepts parts that add up to the initial payment', () => {
      const parsed = studentSchema.parse({ ...enrol, paymentParts: [cash, upi] })
      expect(parsed.paymentParts).toEqual([cash, { ...upi, transactionId: 'UTR-1' }])
    })

    it('refuses parts that do not add up, naming both sums', () => {
      const result = studentSchema.safeParse({ ...enrol, paymentParts: [cash, { ...upi, amount: 2000 }] })
      expect(result.success).toBe(false)
      expect(result.error?.issues[0]?.message).toBe(
        'The payment methods add up to ₹5000 but the initial payment is ₹6000.',
      )
    })

    it('adds up in paise, not in floating point', () => {
      const parts = [
        { method: 'Cash', amount: 0.1 },
        { method: 'UPI', amount: 0.2 },
      ]
      expect(studentSchema.safeParse({ ...enrol, paid: 3, paymentParts: parts }).success).toBe(false)
      // 5000.1 + 999.9 is 6000 in paise even where doubles disagree.
      const exact = [
        { method: 'Cash', amount: 5000.1 },
        { method: 'UPI', amount: 999.9 },
      ]
      expect(studentSchema.safeParse({ ...enrol, paymentParts: exact }).success).toBe(true)
    })

    it('allows at most five parts and no unknown method', () => {
      const many = Array.from({ length: 6 }, () => ({ method: 'Cash', amount: 1000 }))
      expect(studentSchema.safeParse({ ...enrol, paymentParts: many }).success).toBe(false)
      expect(studentSchema.safeParse({ ...enrol, paymentParts: [{ method: 'Barter', amount: 6000 }] }).success).toBe(
        false,
      )
    })
  })

  describe('a payment made in several ways', () => {
    const base = { studentId: 1, amount: 6000 }
    const cashAndUpi = [
      { method: 'Cash', amount: 3000 },
      { method: 'gpay', amount: 3000, transactionId: ' UTR-4231 ' },
    ]
    const issues = (input: unknown) => {
      const result = paymentSchema.safeParse(input)
      return result.success ? [] : result.error.issues.map((issue) => issue.message)
    }

    it('takes parts that add up and names each by its canonical method', () => {
      const parsed = paymentSchema.parse({ ...base, parts: cashAndUpi })
      expect(parsed.method).toBeUndefined()
      expect(parsed.parts).toEqual([
        { method: 'Cash', amount: 3000 },
        { method: 'UPI', amount: 3000, transactionId: 'UTR-4231' },
      ])
    })

    it('adds the parts up in paise, so 0.1 + 0.2 is 0.3', () => {
      const parts = [
        { method: 'Cash', amount: 0.1 },
        { method: 'UPI', amount: 0.2 },
      ]
      expect(paymentSchema.safeParse({ studentId: 1, amount: 0.3, parts }).success).toBe(true)
    })

    it('refuses parts that do not add up, and says by how much they fall short', () => {
      expect(
        issues({
          ...base,
          parts: [
            { method: 'Cash', amount: 3000 },
            { method: 'UPI', amount: 2000 },
          ],
        }),
      ).toEqual(['The payment methods add up to ₹5000 but the payment is ₹6000.'])
      expect(
        paymentSchema.safeParse({
          ...base,
          parts: [
            { method: 'Cash', amount: 4000 },
            { method: 'UPI', amount: 3000 },
          ],
        }).success,
      ).toBe(false)
    })

    it('allows one to five parts, each of at least a paisa and a listed method', () => {
      const cash = { method: 'Cash', amount: 1000 }
      expect(paymentSchema.safeParse({ ...base, parts: [] }).success).toBe(false)
      expect(paymentSchema.safeParse({ ...base, parts: [{ method: 'Cash', amount: 6000 }] }).success).toBe(true)
      expect(paymentSchema.safeParse({ ...base, parts: Array(5).fill({ method: 'Cash', amount: 1200 }) }).success).toBe(
        true,
      )
      expect(paymentSchema.safeParse({ ...base, parts: Array(6).fill(cash) }).success).toBe(false)
      expect(
        paymentSchema.safeParse({
          ...base,
          parts: [
            { method: 'Cash', amount: 0 },
            { method: 'UPI', amount: 6000 },
          ],
        }).success,
      ).toBe(false)
      expect(
        paymentSchema.safeParse({
          ...base,
          parts: [
            { method: 'Cash', amount: -1 },
            { method: 'UPI', amount: 6001 },
          ],
        }).success,
      ).toBe(false)
      expect(
        paymentSchema.safeParse({ studentId: 1, amount: 0.001, parts: [{ method: 'Cash', amount: 0.001 }] }).success,
      ).toBe(false)
      expect(paymentSchema.safeParse({ ...base, parts: [{ method: 'Barter', amount: 6000 }] }).success).toBe(false)
      // Split describes a whole payment; it is never one of its parts.
      expect(paymentSchema.safeParse({ ...base, parts: [{ method: 'Split', amount: 6000 }] }).success).toBe(false)
    })

    it('may use the same method twice (two UPI transfers, two references)', () => {
      const parts = [
        { method: 'UPI', amount: 2500, transactionId: 'A1' },
        { method: 'UPI', amount: 3500, transactionId: 'B2' },
      ]
      expect(paymentSchema.safeParse({ ...base, parts }).success).toBe(true)
    })

    it('needs a method when there are no parts, and keeps its reference when there are none', () => {
      expect(issues(base)).toEqual(['Method is required'])
      expect(paymentSchema.parse({ ...base, method: 'UPI', transactionId: 'UTR-1' }).transactionId).toBe('UTR-1')
    })

    it('puts references on the parts, not on the payment', () => {
      expect(issues({ ...base, parts: cashAndUpi, transactionId: 'UTR-1' })).toEqual([
        'Put each reference on the payment method it belongs to.',
      ])
      expect(paymentSchema.safeParse({ ...base, parts: cashAndUpi, transactionId: '  ' }).success).toBe(true)
      expect(paymentSchema.safeParse({ ...base, parts: cashAndUpi, transactionId: null }).success).toBe(true)
      expect(
        paymentSchema.safeParse({ ...base, parts: [{ method: 'Cash', amount: 6000, transactionId: 'x'.repeat(101) }] })
          .success,
      ).toBe(false)
    })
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
