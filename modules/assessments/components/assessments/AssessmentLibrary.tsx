'use client'

import { useState } from 'react'
import { useLiveSearch } from '@/lib/hooks/useLiveSearch'
import { Check, ChevronLeft, ChevronRight, ClipboardList, Copy, ExternalLink, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { CourseCategory } from '@/lib/types'
import { CourseSelectItems } from './CourseSelectItems'
import { formatDate, type Assessment, type Course } from './model'

export function AssessmentLibrary({
  assessments,
  courses,
  categories,
  courseFilter,
  search,
  page,
  pageSize,
  totalCount,
  onCourseChange,
  onSearch,
  onPage,
  onOpen,
  onCreate,
}: {
  assessments: Assessment[]
  courses: Course[]
  categories: CourseCategory[]
  courseFilter: string
  /** The search the list was loaded with. */
  search: string
  page: number
  pageSize: number
  totalCount: number
  onCourseChange: (courseId: string) => void
  onSearch: (search: string) => void
  onPage: (page: number) => void
  onOpen: (assessmentId: string) => void
  onCreate: () => void
}) {
  const [copiedFormId, setCopiedFormId] = useState<string | null>(null)
  const { value: query, setValue: setQuery, submit: submitSearch } = useLiveSearch(search, onSearch)
  const filtered = Boolean(search || courseFilter)
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const from = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(totalCount, (page - 1) * pageSize + assessments.length)

  const handleCopyLink = async (formUrl: string, id: string) => {
    try {
      await navigator.clipboard.writeText(formUrl)
      setCopiedFormId(id)
      setTimeout(() => setCopiedFormId(null), 2000)
    } catch {
      // Clipboard blocked: the link is still one click away.
    }
  }

  const categoryOf = (assessment: Assessment) =>
    courses.find((c) => c.id === assessment.courseId || c.name === assessment.courseName)?.categoryName

  return (
    <section className="panel p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            submitSearch(query)
          }}
          className="relative w-full sm:w-72"
        >
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--mute)] pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            maxLength={100}
            aria-label="Search assessments by title"
            placeholder="Search by title"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full min-h-10 rounded-xl border border-[var(--border)] bg-[var(--card)] pl-9 pr-9 text-xs text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)]"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => submitSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--mute)] hover:text-[var(--text-heading)] cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </form>

        <div>
          <label className="sr-only" htmlFor="course-batch-filter">
            Course
          </label>
          <Select value={courseFilter} onValueChange={(value) => onCourseChange(value as string)}>
            <SelectTrigger id="course-batch-filter" className="w-full sm:w-[240px] min-h-10 text-xs font-medium">
              <SelectValue placeholder="All courses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All courses</SelectItem>
              <CourseSelectItems courses={courses} categories={categories} />
            </SelectContent>
          </Select>
        </div>

        <p className="text-xs text-[var(--mute)] sm:ml-auto">
          {totalCount} {totalCount === 1 ? 'assessment' : 'assessments'}
          {filtered ? ' match' : ''}
        </p>
      </div>

      {assessments.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--border)] py-12 text-center">
          <ClipboardList size={28} className="text-[var(--mute)]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--text-heading)]">
            {filtered ? 'No assessments match' : 'No assessments yet'}
          </p>
          <p className="text-xs text-[var(--mute)]">
            {filtered ? 'Try another title or choose all courses.' : 'Create one to start recording scores.'}
          </p>
          {!filtered && (
            <Button type="button" onClick={onCreate} className="btn-primary mt-2 cursor-pointer">
              New assessment
            </Button>
          )}
        </div>
      ) : (
        <div
          role="region"
          aria-label="Assessments table"
          tabIndex={0}
          className="stack-table overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--card)]"
        >
          <table className="w-full min-w-[700px] text-left" style={{ whiteSpace: 'normal' }}>
            <thead>
              <tr>
                <th scope="col" className="p-3.5 w-28">
                  Date
                </th>
                <th scope="col" className="p-3.5">
                  Assessment
                </th>
                <th scope="col" className="p-3.5 w-56">
                  Course
                </th>
                <th scope="col" className="p-3.5 w-20 text-right">
                  Out of
                </th>
                <th scope="col" className="p-3.5 w-32">
                  Quiz form
                </th>
                <th scope="col" className="p-3.5 w-28 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {assessments.map((assessment) => (
                <tr
                  key={assessment.id}
                  className="hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
                  onClick={() => onOpen(assessment.id)}
                >
                  <td className="p-3.5 text-xs font-medium text-[var(--mute)] whitespace-nowrap">
                    {formatDate(assessment.assessmentDate)}
                  </td>

                  <td className="p-3.5">
                    <span className="font-semibold text-[var(--text-heading)] text-sm">{assessment.title}</span>
                    {assessment.createdBy?.fullName && (
                      <p className="text-[11px] text-[var(--mute)] mt-0.5">Added by {assessment.createdBy.fullName}</p>
                    )}
                  </td>

                  <td className="p-3.5">
                    <span className="text-sm font-medium text-[var(--text-heading)]">
                      {assessment.courseName}
                      {categoryOf(assessment) && (
                        <span className="whitespace-nowrap text-[11px] font-normal text-[var(--mute)]">
                          {' '}
                          &middot; {categoryOf(assessment)}
                        </span>
                      )}
                    </span>
                  </td>

                  <td className="p-3.5 text-right text-sm font-bold tabular-nums text-[var(--text-heading)]">
                    {assessment.maxScore}
                  </td>

                  <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                    {assessment.formUrl ? (
                      <div className="flex items-center gap-1.5">
                        <a
                          href={assessment.formUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-semibold text-[var(--g1)] hover:bg-[var(--g4)]"
                          title="Open the Google Form"
                        >
                          <span>Open</span>
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(assessment.formUrl!, assessment.id)}
                          className="p-1.5 rounded-lg border border-[var(--border)] text-[var(--mute)] hover:text-[var(--text-heading)] hover:bg-[var(--hover-bg)] cursor-pointer"
                          title="Copy the quiz link for students"
                          aria-label={`Copy quiz link for ${assessment.title}`}
                        >
                          {copiedFormId === assessment.id ? (
                            <Check size={13} className="text-emerald-600" />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--mute)]">—</span>
                    )}
                  </td>

                  <td className="p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Open scores for ${assessment.title}`}
                      onClick={() => onOpen(assessment.id)}
                      className="text-xs font-semibold cursor-pointer"
                    >
                      Scores
                      <ChevronRight size={13} className="ml-1" aria-hidden="true" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--mute)]">
          <span>
            Showing{' '}
            <strong>
              {from}-{to}
            </strong>{' '}
            of <strong>{totalCount}</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => onPage(page - 1)}
              disabled={page <= 1}
              className="pager-link disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </Button>
            <span className="font-medium">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => onPage(page + 1)}
              disabled={page >= totalPages}
              className="pager-link disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
