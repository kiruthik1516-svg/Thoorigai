import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BATCH_FILTER,
  STUDENTS_VIEW_COOKIE,
  parseStudentsView,
  serializeStudentsView,
} from '@/modules/students/preferences'

describe('students list preferences', () => {
  it('opens on running batches', () => {
    expect(DEFAULT_BATCH_FILTER).toBe('running')
  })
  it('reads only the values it writes', () => {
    expect(parseStudentsView('table')).toBe('table')
    expect(parseStudentsView('grid')).toBe('grid')
    expect(parseStudentsView('cards')).toBeNull()
    expect(parseStudentsView(undefined)).toBeNull()
  })
  it('writes a year-long lax cookie, secure only on https', () => {
    const plain = serializeStudentsView('grid', false)
    expect(plain).toContain(`${STUDENTS_VIEW_COOKIE}=grid`)
    expect(plain).toContain('max-age=31536000')
    expect(plain).not.toContain('secure')
    expect(serializeStudentsView('table', true)).toContain('; secure')
  })
})
