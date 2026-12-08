'use client'

import { useMemo } from 'react'
import { RankedBars } from './RankedBars'

type CourseEnrollmentChartProps = {
  courseCounts: Record<string, number>
  totalStudents: number
}

export function CourseEnrollmentChart({ courseCounts, totalStudents }: CourseEnrollmentChartProps) {
  const rows = useMemo(
    () =>
      Object.entries(courseCounts)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([label, count]) => ({
          label,
          count,
          sharePct: totalStudents > 0 ? Math.round((count / totalStudents) * 100) : 0,
        })),
    [courseCounts, totalStudents],
  )

  if (rows.length === 0) {
    return <p className="empty-note">No students are enrolled yet.</p>
  }

  return <RankedBars rows={rows} unit="student" ariaLabel="Students per course" />
}
