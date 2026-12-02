/**
 * The academy's pass mark: a result passes at 40% of the assessment's maximum score. Reports, the
 * student profile, the printed dossier and Grading Studio all use this one rule.
 */
export const PASS_MARK = 0.4

/** The pass mark as a whole-number percentage, for labels. */
export const PASS_PERCENT = Math.round(PASS_MARK * 100)

export function isPassingScore(score: number, maxScore: number): boolean {
  return score >= maxScore * PASS_MARK
}

/**
 * Whole-number percentage to show beside a pass/fail or grade label. Rounded down, so the number
 * never crosses a boundary the score has not reached (39.6% shows as 39%, not a "40%" that failed).
 */
export function displayPercent(score: number, maxScore: number): number {
  if (maxScore <= 0) return 0
  return Math.floor((score / maxScore) * 100 + 1e-9)
}

export type Grade = 'Remedial' | 'Pass' | 'First Class' | 'Distinction'

/** The grade bands, lowest first, as shares of the max score (`max` is exclusive). */
export const GRADE_BANDS: readonly { grade: Grade; min: number; max: number; label: string }[] = [
  { grade: 'Remedial', min: 0, max: PASS_PERCENT, label: `Below ${PASS_PERCENT}%` },
  { grade: 'Pass', min: PASS_PERCENT, max: 70, label: `${PASS_PERCENT}–69%` },
  { grade: 'First Class', min: 70, max: 85, label: '70–84%' },
  { grade: 'Distinction', min: 85, max: Infinity, label: '85–100%' },
]

/** The grade for a score. Below the pass mark is always Remedial, judged on the score itself. */
export function gradeFor(score: number, maxScore: number): Grade {
  if (!isPassingScore(score, maxScore)) return 'Remedial'
  const percent = maxScore > 0 ? (score / maxScore) * 100 : 100
  if (percent >= 85) return 'Distinction'
  if (percent >= 70) return 'First Class'
  return 'Pass'
}
