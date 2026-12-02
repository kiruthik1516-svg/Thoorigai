/** Share of the maximum score needed to pass an assessment (reports). */
export const PASS_MARK = 0.4

export function isPassingScore(score: number, maxScore: number): boolean {
  return score >= maxScore * PASS_MARK
}
