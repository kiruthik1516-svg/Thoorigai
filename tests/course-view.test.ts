import { describe, expect, it } from 'vitest'
import { parseCourseView, resolveCourseView, serializeCourseView } from '@/lib/course-view'

describe('course view', () => {
  it('only reads the values it writes', () => {
    expect(parseCourseView('mine')).toBe('mine')
    expect(parseCourseView('all')).toBe('all')
    expect(parseCourseView('everything')).toBeNull()
    expect(parseCourseView(['mine'])).toBeNull()
    expect(serializeCourseView('all', false)).toContain('course-view=all; path=/')
    expect(serializeCourseView('mine', true)).toContain('; secure')
  })

  it('opens on my courses, unless I saved otherwise', () => {
    expect(resolveCourseView({ hasCourses: true })).toBe('mine')
    expect(resolveCourseView({ hasCourses: true, saved: 'all' })).toBe('all')
  })

  it('looks at everyone when searching, unless the link asks for mine', () => {
    expect(resolveCourseView({ hasCourses: true, saved: 'mine', lookingUp: true })).toBe('all')
    expect(resolveCourseView({ hasCourses: true, asked: 'mine', lookingUp: true })).toBe('mine')
  })

  it('shows everything to someone with no courses of their own', () => {
    expect(resolveCourseView({ hasCourses: false, asked: 'mine', saved: 'mine' })).toBe('all')
  })
})
