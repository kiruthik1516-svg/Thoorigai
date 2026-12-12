'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PASS_PERCENT, isPassingScore } from '@/lib/grading'
import { Input } from '@/components/ui/input'
import type { StudentOption } from '../../utils/google-form-parser'
import { GradeDistribution } from './GradeDistribution'
import {
  filterRoster,
  formatDate,
  getInitials,
  resultsCsv,
  type Assessment,
  type AssessmentResult,
  type ResultsFilter,
} from './model'

export function GradingStudio({
  assessment,
  students,
  results,
  bulkScores,
  saving,
  error,
  onScoreChange,
  onSaveScores,
  onDeleteResult,
  onRefresh,
  onOpenImport,
  onOpenQr,
}: {
  assessment: Assessment
  students: StudentOption[]
  results: AssessmentResult[]
  bulkScores: Record<string, string>
  saving: boolean
  error: string | null
  onScoreChange: (registerId: number, value: string) => void
  onSaveScores: () => Promise<void>
  onDeleteResult: (resultId: string) => void
  onRefresh: () => void
  onOpenImport: () => void
  onOpenQr: () => void
}) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<ResultsFilter>('all')
  const roster = filterRoster(students, results, filter, search)

  const exportResults = () => {
    if (results.length === 0) return
    const csv = resultsCsv(results, assessment.maxScore || 100)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `assessment-results-${assessment.id}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const scoreRow = (student: StudentOption) => {
    const existing = results.find((r) => r.studentId === student.register_id)
    const maxScore = assessment.maxScore || 100
    const currentScoreStr = bulkScores[String(student.register_id)] ?? (existing ? String(existing.score) : '')
    const numericScore = parseFloat(currentScoreStr)
    // One decimal, rounded down, so 39.96% shows as 39.9% (red) rather than a failing "40.0%".
    const percentage =
      !isNaN(numericScore) && maxScore > 0
        ? (Math.floor((numericScore / maxScore) * 1000 + 1e-9) / 10).toFixed(1)
        : null
    // Pass/fail is judged on the score itself.
    const passed = !isNaN(numericScore) && isPassingScore(numericScore, maxScore)
    return { existing, currentScoreStr, percentage, passed }
  }

  const percentageBadge = (percentage: string | null, passed: boolean) =>
    percentage !== null ? (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
          Number(percentage) >= 70
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            : passed
              ? 'bg-amber-50 text-amber-700 border border-amber-200'
              : 'bg-rose-50 text-rose-700 border border-rose-200'
        }`}
        title={passed ? 'Pass' : `Below the ${PASS_PERCENT}% pass mark`}
      >
        {percentage}%
      </span>
    ) : (
      <span className="text-xs text-[var(--mute)]">Not graded</span>
    )

  return (
    <div className="space-y-6">
      {/* Assessment Hero Card */}
      <section className="panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[var(--border)]">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[var(--g4)] text-[var(--g1)] border border-[var(--g5)]">
                <GraduationCap size={13} aria-hidden="true" />
                {assessment.courseName}
              </span>
              <span className="text-xs text-[var(--mute)] font-medium">
                Out of {assessment.maxScore} &middot; {formatDate(assessment.assessmentDate)}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-heading)]">
              {assessment.title}
            </h2>
          </div>

          {/* Action Buttons Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {assessment.formUrl && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenQr}
                  className="text-xs font-semibold cursor-pointer"
                  title="Show the quiz QR code to the class"
                >
                  <QrCode size={14} className="mr-1.5" />
                  QR code
                </Button>

                <a
                  href={assessment.formUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border)] text-[var(--text-heading)] bg-[var(--card)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
                  title="Open the Google Form"
                >
                  <span>Open form</span>
                  <ExternalLink size={12} />
                </a>
              </>
            )}

            {assessment.sheetUrl && (
              <a
                href={assessment.sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border)] text-[var(--text-heading)] bg-[var(--card)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
                title="Open the response sheet"
              >
                <span>Response sheet</span>
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}

            {/* The Google Forms Import Button */}
            <Button
              type="button"
              onClick={onOpenImport}
              className="btn-primary text-xs font-semibold px-4 cursor-pointer shadow-sm"
            >
              <FileSpreadsheet size={15} className="mr-1.5" />
              Import form responses
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className="text-xs font-semibold cursor-pointer"
              title="Refresh results"
              aria-label="Refresh results"
            >
              <RefreshCw size={14} />
            </Button>
          </div>
        </div>

        {/* Performance Distribution Strip */}
        <GradeDistribution results={results} maxScore={assessment.maxScore ?? 0} enrolledCount={students.length} />
      </section>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2"
        >
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Student Roster & Live Scoring Table */}
      <section className="panel p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--border)]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
            <div className="relative w-full sm:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--mute)] pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="text"
                placeholder="Search student or ID"
                aria-label="Search students"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8.5 py-1.5 text-xs w-full min-h-9 rounded-xl"
              />
            </div>

            {/* Filter Chips */}
            <div className="flex flex-wrap items-center gap-1 bg-[var(--panel)] border border-[var(--border)] p-1 rounded-xl text-xs font-semibold self-start">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                  filter === 'all'
                    ? 'bg-[var(--card)] text-[var(--text-heading)] shadow-xs'
                    : 'text-[var(--mute)] hover:text-[var(--text-heading)]'
                }`}
              >
                All ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('graded')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                  filter === 'graded'
                    ? 'bg-[var(--card)] text-[var(--text-heading)] shadow-xs'
                    : 'text-[var(--mute)] hover:text-[var(--text-heading)]'
                }`}
              >
                Graded ({results.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unmarked')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                  filter === 'unmarked'
                    ? 'bg-[var(--card)] text-[var(--text-heading)] shadow-xs'
                    : 'text-[var(--mute)] hover:text-[var(--text-heading)]'
                }`}
              >
                Unmarked ({Math.max(0, students.length - results.length)})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={results.length === 0}
              onClick={exportResults}
              className="text-xs font-semibold cursor-pointer"
            >
              <Download size={13} className="mr-1.5" />
              Export CSV
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void onSaveScores()}
              disabled={saving}
              className="btn-primary text-xs font-semibold cursor-pointer shadow-sm"
            >
              {saving ? 'Saving...' : 'Save scores'}
            </Button>
          </div>
        </div>

        {/* Phones: one card per student with the score field in view (mobile audit). */}
        <ul className="md:hidden space-y-3" aria-label="Scores">
          {roster.map((student) => {
            const { existing, currentScoreStr, percentage, passed } = scoreRow(student)
            return (
              <li key={student.register_id} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/students/${student.register_id}`}
                      className="block font-semibold text-[var(--text-heading)] text-base leading-snug break-words hover:text-[var(--g1)]"
                    >
                      {student.name}
                    </Link>
                    <p className="text-xs text-[var(--mute)] mt-0.5">
                      #{student.register_id}
                      {existing ? ` · Graded ${formatDate(existing.gradedAt)}` : ''}
                    </p>
                  </div>
                  {existing && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete result for ${student.name}`}
                      onClick={() => onDeleteResult(existing.id)}
                      className="touch-target text-[var(--mute)] hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 size={16} />
                    </Button>
                  )}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <label className="sr-only" htmlFor={`score-m-${student.register_id}`}>
                    Score for {student.name}
                  </label>
                  <Input
                    id={`score-m-${student.register_id}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={assessment.maxScore}
                    step="0.01"
                    placeholder="Score"
                    value={currentScoreStr}
                    onChange={(e) => onScoreChange(student.register_id, e.target.value)}
                    className="w-28 text-center font-bold min-h-12 rounded-xl"
                  />
                  <span className="text-sm text-[var(--mute)]">/ {assessment.maxScore}</span>
                  <span className="ml-auto">{percentageBadge(percentage, passed)}</span>
                </div>
                {existing?.remarks && <p className="mt-2 text-xs text-[var(--mute)]">{existing.remarks}</p>}
              </li>
            )
          })}
          {roster.length === 0 && (
            <li className="text-center py-8 text-[var(--mute)]">
              {students.length === 0
                ? `No students are enrolled in ${assessment.courseName} yet.`
                : 'No students match your search.'}
            </li>
          )}
        </ul>

        {roster.length > 0 && (
          <div className="md:hidden mobile-action-bar rounded-2xl border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur p-3 shadow-lg flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[var(--mute)]">
              {results.length} of {students.length} graded
            </span>
            <Button
              type="button"
              onClick={() => void onSaveScores()}
              disabled={saving}
              className="btn-primary min-h-11 px-5 text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save scores'}
            </Button>
          </div>
        )}

        {/* Table */}
        <div
          role="region"
          aria-label="Grades table"
          tabIndex={0}
          className="pin-col-1 hidden md:block overflow-x-auto rounded-xl border border-[var(--border)] shadow-xs bg-[var(--card)]"
        >
          <table className="w-full min-w-[720px] text-left text-xs sm:text-sm">
            <thead className="border-b border-[var(--border)]">
              <tr>
                <th scope="col" className="p-3.5 font-bold text-xs uppercase tracking-wider">
                  Student
                </th>
                <th scope="col" className="p-3.5 font-bold text-xs uppercase tracking-wider w-40 text-center">
                  Score (out of {assessment.maxScore})
                </th>
                <th scope="col" className="p-3.5 font-bold text-xs uppercase tracking-wider w-28 text-center">
                  Percentage
                </th>
                <th scope="col" className="p-3.5 font-bold text-xs uppercase tracking-wider">
                  Remarks
                </th>
                <th scope="col" className="p-3.5 font-bold text-xs uppercase tracking-wider w-20 text-center">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {roster.map((student) => {
                const { existing, currentScoreStr, percentage, passed } = scoreRow(student)

                return (
                  <tr key={student.register_id} className="hover:bg-[var(--hover-bg)] transition-colors">
                    <td className="p-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-xl bg-[var(--g4)] text-[var(--g1)] font-bold text-xs flex items-center justify-center shrink-0 border border-[var(--g5)]"
                          aria-hidden="true"
                        >
                          {getInitials(student.name)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/students/${student.register_id}`}
                              className="font-semibold text-[var(--text-heading)] hover:text-[var(--g1)] text-xs sm:text-sm hover:underline"
                            >
                              {student.name}
                            </Link>
                            <span className="font-mono text-[11px] text-[var(--mute)] bg-[var(--hover-bg)] px-1.5 py-0.5 rounded">
                              #{student.register_id}
                            </span>
                          </div>
                          {existing && (
                            <p className="text-[11px] text-[var(--mute)] mt-0.5">
                              Graded: {formatDate(existing.gradedAt)}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="p-3.5 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <Input
                          type="number"
                          aria-label={`Score for ${student.name}`}
                          inputMode="decimal"
                          min={0}
                          max={assessment.maxScore}
                          step="0.01"
                          placeholder="Score"
                          value={currentScoreStr}
                          onChange={(e) => onScoreChange(student.register_id, e.target.value)}
                          className="w-24 text-center font-bold min-h-9 rounded-xl text-xs sm:text-sm"
                        />
                        <span className="text-xs text-[var(--mute)]">/ {assessment.maxScore}</span>
                      </div>
                    </td>

                    <td className="p-3.5 text-center">{percentageBadge(percentage, passed)}</td>

                    <td className="p-3.5">
                      <span className="text-xs text-[var(--mute)] line-clamp-1">{existing?.remarks || '—'}</span>
                    </td>

                    <td className="p-3.5 text-center">
                      {existing ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Delete result"
                          aria-label={`Delete result for ${student.name}`}
                          onClick={() => onDeleteResult(existing.id)}
                          className="text-[var(--mute)] hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </Button>
                      ) : (
                        <span className="text-xs text-[var(--mute)]">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}

              {roster.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-[var(--mute)]">
                    {students.length === 0
                      ? `No students are enrolled in ${assessment.courseName} yet.`
                      : 'No students match your search.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
