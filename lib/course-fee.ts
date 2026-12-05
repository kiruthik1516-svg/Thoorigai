import { calculateGstForRupees } from '@/lib/money'
import type { Course } from '@/lib/types'

/**
 * What a student in this course owes, GST included (rupees). A course priced before GST adds GST
 * at the current rate; the database applies the same rule at enrolment and when a student moves
 * to another course.
 */
export function allInCourseFee(course: Pick<Course, 'fee' | 'gstInclusive'>, gstRate: number): number {
  if (!(course.fee > 0)) return 0
  return course.gstInclusive ? course.fee : calculateGstForRupees(course.fee, gstRate, false).totalAmount
}
