'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { Clock, FileText, Search, FolderOpen, ArrowRight, X } from 'lucide-react'
import type { CourseCategory } from '@/lib/types'
import { CategoryBadge } from '@/components/CategoryBadge'
import { ViewModeToggle } from '@/components/shared/ViewModeToggle'
import { MATERIALS_VIEW_COOKIE, serializeViewMode, type ViewMode } from '@/lib/view-mode'

export interface MaterialCourseItem {
  id: string
  name: string
  duration: string
  categoryId?: string | null
  categoryName?: string | null
  materialsCount: number
}

export function MaterialsDirectory({
  courses,
  categories,
  initialView = null,
}: {
  courses: MaterialCourseItem[]
  categories: CourseCategory[]
  /** The table/cards choice saved from an earlier visit, if any. */
  initialView?: ViewMode | null
}) {
  const [view, setView] = useState<ViewMode>(initialView ?? 'grid')
  const chooseView = (next: ViewMode) => {
    setView(next)
    document.cookie = serializeViewMode(MATERIALS_VIEW_COOKIE, next, window.location.protocol === 'https:')
  }
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [search, setSearch] = useState('')

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      const matchesCategory =
        selectedCategory === 'all'
          ? true
          : selectedCategory === 'uncategorized'
            ? !c.categoryId
            : c.categoryId === selectedCategory
      const matchesSearch =
        !search.trim() ||
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        c.duration.toLowerCase().includes(search.toLowerCase())
      return matchesCategory && matchesSearch
    })
  }, [courses, selectedCategory, search])

  return (
    <div className="space-y-6">
      {/* Category Tabs & Search Bar */}
      <div className="p-3 rounded-[22px] bg-[var(--card)] border border-[var(--border)] shadow-[var(--shadow-card)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-full bg-[var(--panel)]">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
              selectedCategory === 'all' ? 'text-white shadow-sm' : 'text-[var(--mute)] hover:text-[var(--text)]'
            }`}
            style={{
              background: selectedCategory === 'all' ? 'linear-gradient(135deg, var(--g1), var(--g1b))' : 'transparent',
            }}
          >
            All courses ({courses.length})
          </button>
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.id
            const count = courses.filter((c) => c.categoryId === cat.id).length

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  isSelected ? 'text-white shadow-sm' : 'text-[var(--mute)] hover:text-[var(--text)]'
                }`}
                style={{
                  background: isSelected ? 'linear-gradient(135deg, var(--g1), var(--g1b))' : 'transparent',
                }}
              >
                <span>{cat.name}</span>
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                    isSelected
                      ? 'bg-black/20 text-white'
                      : 'bg-[var(--card)] text-[var(--mute)] border border-[var(--border)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Search Filter and view switch */}
        <div className="flex items-center gap-3">
          <div className="relative min-w-0 flex-1 sm:min-w-[220px] sm:flex-none">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--mute)]" />
            <input
              aria-label="Search courses"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses"
              className="w-full pl-9 pr-8 py-2 border border-[var(--border)] rounded-full text-xs text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)] bg-[var(--card)] placeholder:text-[var(--mute)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--mute)] hover:text-[var(--text)]"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <ViewModeToggle value={view} onChange={chooseView} />
        </div>
      </div>

      {/* For screen readers: the section level between the page title and each course card's heading. */}
      <h2 className="sr-only">Course list</h2>

      {view === 'table' && filteredCourses.length > 0 && (
        <div
          role="region"
          aria-label="Courses table"
          tabIndex={0}
          className="stack-table bg-[var(--card)] border border-[var(--border)] rounded-xl overflow-x-auto shadow-xs"
        >
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--panel)] border-b border-[var(--border)] text-[var(--mute)] font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-4 hidden md:table-cell">Category</th>
                <th className="py-3 px-4 hidden sm:table-cell">Duration</th>
                <th className="py-3 px-4 hidden sm:table-cell">Files</th>
                <th className="py-3 px-4 text-right">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filteredCourses.map((course) => {
                const files =
                  course.materialsCount === 0
                    ? 'No files yet'
                    : `${course.materialsCount} ${course.materialsCount === 1 ? 'file' : 'files'}`
                return (
                  <tr key={course.id} className="relative hover:bg-[var(--panel)] transition-colors group">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                          style={{ background: 'var(--panel)', color: 'var(--g1)' }}
                        >
                          <FolderOpen size={15} />
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/courses/${encodeURIComponent(course.id)}/materials`}
                            className="font-bold text-[var(--text-heading)] group-hover:text-[var(--g1)] after:absolute after:inset-0 after:content-['']"
                            style={{ textDecoration: 'none' }}
                          >
                            {course.name}
                          </Link>
                          {/* Phones: the hidden columns show under the name. */}
                          <div className="sm:hidden text-[11px] text-[var(--mute)] leading-snug mt-0.5">
                            {[course.duration, files].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 hidden md:table-cell">
                      {course.categoryName ? (
                        <CategoryBadge categoryName={course.categoryName} />
                      ) : (
                        <span className="text-[var(--mute)]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 hidden sm:table-cell text-[var(--text)] font-medium">
                      {course.duration || <span className="text-[var(--mute)]">—</span>}
                    </td>
                    <td
                      className={`py-3 px-4 hidden sm:table-cell ${course.materialsCount > 0 ? 'font-semibold text-[var(--text)]' : 'text-[var(--mute)]'}`}
                    >
                      {files}
                    </td>
                    <td className="py-3 px-4 text-right text-[var(--g1)]">
                      <ArrowRight size={14} className="inline group-hover:translate-x-1 transition-transform" />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Cards Grid */}
      <div className={view === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5' : 'hidden'}>
        {filteredCourses.map((course) => {
          return (
            <Link
              key={course.id}
              href={`/courses/${encodeURIComponent(course.id)}/materials`}
              className="rounded-[22px] bg-[var(--card)] border border-[var(--border)] p-5 shadow-[var(--shadow-card)] hover:border-[var(--g1)] transition-all cursor-pointer group flex flex-col justify-between"
              style={{
                textDecoration: 'none',
              }}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: 'var(--panel)', color: 'var(--g1)' }}
                  >
                    <FolderOpen size={18} />
                  </div>
                  {course.categoryName && <CategoryBadge categoryName={course.categoryName} />}
                </div>

                <div className="mt-4">
                  <h3 className="font-bold text-[var(--text-heading)] group-hover:text-[var(--g1)] transition-colors text-base line-clamp-1">
                    {course.name}
                  </h3>
                  <div className="flex items-center gap-2.5 text-xs text-[var(--mute)] mt-2">
                    {course.duration && (
                      <>
                        <span className="flex items-center gap-1 font-medium">
                          <Clock size={12} className="text-[var(--mute)]" />
                          {course.duration}
                        </span>
                        <span aria-hidden="true">•</span>
                      </>
                    )}
                    <span
                      className={`flex items-center gap-1 ${course.materialsCount > 0 ? 'font-semibold text-[var(--text)]' : ''}`}
                    >
                      <FileText size={12} />
                      {course.materialsCount === 0
                        ? 'No files yet'
                        : `${course.materialsCount} ${course.materialsCount === 1 ? 'file' : 'files'}`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs font-semibold text-[var(--g1)]">
                <span>Open files</span>
                <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          )
        })}
      </div>

      {filteredCourses.length === 0 && (
        <div className="bg-[var(--card)] border border-dashed border-[var(--border)] rounded-[22px] p-12 text-center">
          <FolderOpen size={36} className="mx-auto text-[var(--mute)] mb-2" />
          <h3 className="text-sm font-semibold text-[var(--text-heading)]">No courses match</h3>
          <p className="text-xs text-[var(--mute)] mt-1">Try another category or a different search.</p>
        </div>
      )}
    </div>
  )
}
