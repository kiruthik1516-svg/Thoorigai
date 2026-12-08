import { describe, expect, it } from 'vitest'
import { buildCategoryMix } from './category-mix'

const categories = [
  { id: 'c1', name: 'Elite', duration: '12 weeks' },
  { id: 'c2', name: 'Internship', duration: '3 Months' },
]
const courses = [
  { name: 'Professional Course', categoryId: 'c1' },
  { name: 'Crash Course', categoryId: 'c1' },
  { name: 'AI -Backend', categoryId: 'c2' },
  { name: 'Summer Camp', categoryId: null },
]

describe('buildCategoryMix', () => {
  it('counts each student under the category of their course, whatever the letter case', () => {
    const rows = buildCategoryMix({
      categories,
      courses,
      studentCourses: ['Professional Course', ' crash course ', 'AI -Backend'],
    })
    expect(rows.map((r) => [r.name, r.studentCount])).toEqual([
      ['Elite', 2],
      ['Internship', 1],
    ])
    expect(rows[0].courseNames).toEqual(['Crash Course', 'Professional Course'])
  })

  it('keeps students without a category in a "No category" row so the rows add up to every student', () => {
    const rows = buildCategoryMix({
      categories,
      courses,
      studentCourses: ['Professional Course', 'Summer Camp', 'Retired course', null, ''],
    })
    expect(rows.at(-1)).toMatchObject({ id: 'other', name: 'No category', studentCount: 4 })
    expect(rows.reduce((sum, r) => sum + r.studentCount, 0)).toBe(5)
  })

  it('counts students of a deleted category as uncategorised', () => {
    const rows = buildCategoryMix({
      categories: [categories[0]],
      courses,
      studentCourses: ['Professional Course', 'AI -Backend'],
    })
    expect(rows.map((r) => [r.name, r.studentCount])).toEqual([
      ['Elite', 1],
      ['No category', 1],
    ])
  })

  it('has no extra row when every student is categorised, and nothing without categories or students', () => {
    expect(buildCategoryMix({ categories, courses, studentCourses: ['Crash Course'] })).toHaveLength(2)
    expect(buildCategoryMix({ categories: [], courses: [], studentCourses: [] })).toEqual([])
  })
})
