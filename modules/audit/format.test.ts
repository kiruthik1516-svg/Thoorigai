import { describe, expect, it } from 'vitest'
import { formatAuditValue } from './format'

describe('formatAuditValue', () => {
  it('shows student, course and payment money as rupees', () => {
    expect(formatAuditValue('students', 'total', 80000)).toBe('₹800')
    expect(formatAuditValue('students', 'paid', '79900')).toBe('₹799')
    expect(formatAuditValue('courses', 'fee', 2500000)).toBe('₹25,000')
    expect(formatAuditValue('payments', 'grand_total', 12345)).toBe('₹123.45')
  })
  it('leaves other fields and tables alone', () => {
    expect(formatAuditValue('students', 'register_id', 1032)).toBe('1032')
    expect(formatAuditValue('payments', 'instance_number', 1)).toBe('1')
    expect(formatAuditValue('assessments', 'total', 80000)).toBe('80000')
  })
  it('handles empty and non-numeric values', () => {
    expect(formatAuditValue('students', 'total', null)).toBe('—')
    expect(formatAuditValue('students', 'total', 'n/a')).toBe('n/a')
    expect(formatAuditValue('students', 'status', true)).toBe('Yes')
  })
})
