import { gradeDistribution, type AssessmentResult } from './model'

export function GradeDistribution({
  results,
  maxScore,
  enrolledCount,
}: {
  results: AssessmentResult[]
  maxScore: number
  enrolledCount: number
}) {
  const { bands, maxCount, gradedCount, averageScore, averagePercent } = gradeDistribution(results, maxScore)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mute)]">
        <h3 className="font-bold uppercase tracking-wider">Grade distribution</h3>
        <p className="flex items-center gap-3 font-semibold">
          <span>
            Graded{' '}
            <strong className="text-[var(--text-heading)]">
              {gradedCount} of {enrolledCount}
            </strong>
          </span>
          {gradedCount > 0 && (
            <span>
              Average{' '}
              <strong className="text-[var(--text-heading)]">
                {averageScore} / {maxScore} ({averagePercent}%)
              </strong>
            </span>
          )}
        </p>
      </div>

      <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-4">
        {bands.map((band) => (
          <div key={band.label} className="rounded-xl border border-[var(--border)] p-3 bg-[var(--panel)]">
            <div className="flex flex-col gap-0.5 text-xs sm:flex-row sm:justify-between sm:gap-2">
              <span className="font-medium text-[var(--mute)]">{band.label}</span>
              <strong className="font-bold text-[var(--text-heading)] whitespace-nowrap">
                {band.count} {band.count === 1 ? 'student' : 'students'}
              </strong>
            </div>
            <div className="mt-2 h-2 rounded-full bg-[var(--border)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${band.color}`}
                style={{ width: `${(band.count / maxCount) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
