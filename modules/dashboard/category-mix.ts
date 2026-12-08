export type CategoryMixRow = {
  id: string
  name: string
  duration: string
  /** Courses in the category, A to Z. */
  courseNames: string[]
  studentCount: number
}

const OTHER_ID = 'other'

const key = (name: string) => name.trim().toLowerCase()

/**
 * Students per course category, the way the course list files its courses: a course belongs to the category it was
 * given, and a student counts under the category of their course. A student whose course has no category (or is no
 * longer a course) lands in "No category", so the rows always add up to every student.
 */
export function buildCategoryMix({
  categories,
  courses,
  studentCourses,
}: {
  categories: Array<{ id: string; name: string; duration?: string | null }>
  courses: Array<{ name: string; categoryId?: string | null }>
  /** The course name on each student, one entry per student. */
  studentCourses: Array<string | null | undefined>
}): CategoryMixRow[] {
  const categoryOfCourse = new Map<string, string>()
  for (const course of courses) if (course.categoryId) categoryOfCourse.set(key(course.name), course.categoryId)

  const counts = new Map<string, number>()
  for (const name of studentCourses) {
    const id = (name && categoryOfCourse.get(key(name))) || OTHER_ID
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }

  const rows: CategoryMixRow[] = categories.map((category) => ({
    id: category.id,
    name: category.name,
    duration: category.duration?.trim() ?? '',
    courseNames: Array.from(
      new Set(courses.filter((course) => course.categoryId === category.id).map((course) => course.name)),
    ).sort((a, b) => a.localeCompare(b)),
    studentCount: counts.get(category.id) ?? 0,
  }))

  // Students filed under a category that was since deleted count as uncategorised too.
  const known = new Set(categories.map((category) => category.id))
  let other = 0
  for (const [id, count] of counts) if (id === OTHER_ID || !known.has(id)) other += count
  if (other > 0) rows.push({ id: OTHER_ID, name: 'No category', duration: '', courseNames: [], studentCount: other })
  return rows
}
