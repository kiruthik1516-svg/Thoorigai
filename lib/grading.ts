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
