import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useLiveSearch } from '@/lib/hooks/useLiveSearch'
import { ChevronDown, Layers, Plus, Search, X } from 'lucide-react'
import { ViewModeToggle } from '@/components/shared/ViewModeToggle'
import type { Course, CourseCategory } from '@/lib/types'
import { courseInCategory, coursesUrl, filterCourses } from './courses-manager/model'
import { CourseCategoryTabs } from './courses-manager/CourseCategoryTabs'
import { CoursesTable } from './courses-manager/CoursesTable'
import { CoursesGrid } from './courses-manager/CoursesGrid'
import { CourseFormModal } from './courses-manager/CourseFormModal'
import { DeleteCourseModal } from './courses-manager/DeleteCourseModal'

export function CoursesManager({
  allOnOnePage = false,
  courses,
  categories = [],
  selectedCategoryId: urlCategoryId,
  onSaveCourse,
  onDeleteCourse,
  gstRate = 18,
  search = '',
  page = 1,
  pageSize = 25,
  totalCount = courses.length,
  canCreate = true,
  canUpdate = true,
  canDelete = true,
  canManageCategories = false,
  sort = 'name',
  direction = 'asc',
}: {
  /** Every category is in `courses`, so the tabs filter here instead of loading a new page. */
  allOnOnePage?: boolean
  courses: Course[]
  categories?: CourseCategory[]
  selectedCategoryId?: string
  onSaveCourse: (course: Partial<Course>) => Promise<void>
  onDeleteCourse: (id: string) => Promise<void>
  gstRate?: number
  search?: string
  page?: number
  pageSize?: number
  totalCount?: number
  canCreate?: boolean
  canUpdate?: boolean
  canDelete?: boolean
  canManageCategories?: boolean
  sort?: string
  direction?: 'asc' | 'desc'
}) {
  const router = useRouter()
  // The tab in use. It follows the address, but when everything is already here a click only changes this.
  const [selectedCategoryId, setSelectedCategoryId] = useState(urlCategoryId)
  const [seenUrlCategory, setSeenUrlCategory] = useState(urlCategoryId)
  if (seenUrlCategory !== urlCategoryId) {
    setSeenUrlCategory(urlCategoryId)
    setSelectedCategoryId(urlCategoryId)
  }
  // With every course already on screen, filtering here is enough; otherwise the server is asked.
  const {
    value: query,
    setValue: setQuery,
    submit: submitSearch,
  } = useLiveSearch(search, (term) => {
    if (!search && (totalCount ?? 0) <= courses.length) return
    router.replace(coursesUrl({ search: term, categoryId: selectedCategoryId, sort, direction, pageSize }), {
      scroll: false,
    })
  })
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table')
  /** The add/edit modal: course is null when adding. */
  const [editor, setEditor] = useState<{ course: Course | null } | null>(null)
  const [deletingCourse, setDeletingCourse] = useState<Course | null>(null)

  const visibleCourses = useMemo(() => {
    const inTab = allOnOnePage ? courses.filter((c) => courseInCategory(c, selectedCategoryId)) : courses
    return filterCourses(inTab, query)
  }, [allOnOnePage, courses, query, selectedCategoryId])
  const tabTotal = allOnOnePage ? courses.filter((c) => courseInCategory(c, selectedCategoryId)).length : totalCount
  const totalPages = Math.max(1, Math.ceil(tabTotal / pageSize))
  const listParams = { search, categoryId: selectedCategoryId, sort, direction, pageSize }
  const tabUrl = (categoryId?: string) => coursesUrl({ search: query, categoryId, sort, direction, pageSize })
  const pickCategory = (categoryId?: string) => {
    setSelectedCategoryId(categoryId)
    // Keep the address in step, so a refresh or a shared link opens the same tab.
    window.history.replaceState(null, '', tabUrl(categoryId))
  }
  const openCourse = (course: Course) => setEditor({ course })

  return (
    <>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-[var(--border)] mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)]">ACADEMY CURRICULUM</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Courses</h1>
          <p className="text-xs text-[var(--mute)] mt-1">Programs, duration tiers, tuition fees and GST pricing.</p>
        </div>
        <div className="flex items-center gap-2.5">
          {canManageCategories && (
            <Link
              href="/settings/course-categories"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--border)] bg-[var(--panel)] text-xs font-bold text-[var(--text)] hover:bg-[var(--card)] transition-colors"
            >
              <Layers size={14} className="text-[var(--mute)]" />
              <span>Categories</span>
            </Link>
          )}
          {canCreate && (
            <button
              onClick={() => setEditor({ course: null })}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, var(--g1), var(--g1b))' }}
            >
              <Plus size={14} />
              <span>Add course</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <CourseCategoryTabs
        categories={categories}
        selectedCategoryId={selectedCategoryId}
        tabUrl={tabUrl}
        onSelect={allOnOnePage ? pickCategory : undefined}
      />

      <section className="bg-[var(--card)] rounded-[22px] border border-[var(--border)] shadow-xs mb-6">
        <div className="p-5 border-b border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--text)]">
              {selectedCategoryId
                ? selectedCategoryId === 'uncategorized'
                  ? `Uncategorized courses (${visibleCourses.length})`
                  : `${categories.find((c) => c.id === selectedCategoryId)?.name || 'Filtered'} courses (${visibleCourses.length})`
                : `All courses (${visibleCourses.length})`}
            </h2>
            <p className="text-xs text-[var(--mute)] mt-0.5">
              Fees shown include GST. {gstRate > 0 ? `GST is ${gstRate}%.` : 'GST is switched off.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <form
              action="/courses"
              method="get"
              onSubmit={(e) => {
                e.preventDefault()
                submitSearch(query)
              }}
              className="flex w-full sm:w-auto items-center gap-2 min-w-0"
            >
              <div className="relative min-w-0 flex-1 sm:flex-none">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--mute)] pointer-events-none"
                />
                <input
                  name="search"
                  aria-label="Search courses"
                  type="text"
                  maxLength={100}
                  placeholder="Search courses"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full sm:w-60 pl-9 pr-8 py-2 rounded-full border border-[var(--border)] bg-[var(--panel)] text-xs font-medium text-[var(--text)] placeholder:text-[var(--mute)] focus:outline-none focus:ring-1 focus:ring-[var(--g1)] shadow-2xs"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => submitSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--mute)] hover:text-[var(--text)] p-0.5 cursor-pointer"
                    aria-label="Clear search input"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              {selectedCategoryId && <input type="hidden" name="categoryId" value={selectedCategoryId} />}
              <input type="hidden" name="pageSize" value={pageSize} />
              <input type="hidden" name="direction" value={direction} />

              <div className="relative">
                <label className="sr-only" htmlFor="course-sort">
                  Sort courses by
                </label>
                <select
                  id="course-sort"
                  name="sort"
                  defaultValue={sort}
                  onChange={(e) =>
                    router.push(
                      coursesUrl({ search: query, categoryId: selectedCategoryId, sort: e.target.value, pageSize }),
                    )
                  }
                  className="py-2 pl-3.5 pr-8 rounded-full border border-[var(--border)] bg-[var(--panel)] text-xs font-semibold text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--g1)] shadow-2xs appearance-none cursor-pointer"
                >
                  <option value="name">Name</option>
                  <option value="fee">Fee</option>
                  <option value="duration">Duration</option>
                </select>
                <ChevronDown
                  size={14}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--mute)] pointer-events-none"
                />
              </div>

              <button type="submit" className="sr-only">
                Search
              </button>
            </form>

            {/* View Mode Toggle: Table List vs Grid Cards */}
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
          </div>
        </div>

        {viewMode === 'table' ? (
          <div key={selectedCategoryId ?? 'all'} className="fade-swap">
            <CoursesTable
              courses={visibleCourses}
              gstRate={gstRate}
              onOpen={openCourse}
              showCategory={!selectedCategoryId || selectedCategoryId === 'uncategorized'}
            />
          </div>
        ) : (
          <div key={selectedCategoryId ?? 'all'} className="fade-swap">
            <CoursesGrid courses={visibleCourses} gstRate={gstRate} canUpdate={canUpdate} onOpen={openCourse} />
          </div>
        )}

        <div className="p-4 border-t border-[var(--border)] bg-[var(--panel)] flex items-center justify-between text-xs text-[var(--mute)]">
          <span>
            {tabTotal} {tabTotal === 1 ? 'course' : 'courses'}
            {totalPages > 1 && ` · Page ${allOnOnePage ? 1 : page} of ${totalPages}`}
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <Link
                aria-disabled={page <= 1}
                className={`pager-link px-4 py-1.5 rounded-full font-bold border border-[var(--border)] bg-[var(--card)] text-[var(--text)] transition-colors ${
                  page <= 1 ? 'pointer-events-none opacity-40' : 'hover:bg-[var(--panel)]'
                }`}
                href={coursesUrl({ ...listParams, page: Math.max(1, page - 1) })}
              >
                Previous
              </Link>
              <Link
                aria-disabled={page >= totalPages}
                className={`pager-link px-4 py-1.5 rounded-full font-bold border border-[var(--border)] bg-[var(--card)] text-[var(--text)] transition-colors ${
                  page >= totalPages ? 'pointer-events-none opacity-40' : 'hover:bg-[var(--panel)]'
                }`}
                href={coursesUrl({ ...listParams, page: page + 1 })}
              >
                Next
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Add / Edit Course Modal */}
      {editor && (
        <CourseFormModal
          editingCourse={editor.course}
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          gstRate={gstRate}
          canManageCategories={canManageCategories}
          canDelete={canDelete}
          onSave={onSaveCourse}
          onClose={() => setEditor(null)}
          onRequestDelete={setDeletingCourse}
        />
      )}

      {/* Deletion requires typing the course name */}
      {deletingCourse && (
        <DeleteCourseModal
          course={deletingCourse}
          onDelete={onDeleteCourse}
          onClose={() => setDeletingCourse(null)}
          onDeleted={() => {
            setDeletingCourse(null)
            setEditor(null)
          }}
        />
      )}
    </>
  )
}
