'use client'

import { useState, useMemo } from 'react'
import { useMediaQuery } from '@/lib/hooks/useMediaQuery'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Search, ChevronLeft, ChevronRight, X, Filter, LayoutGrid, List as ListIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Student, Course, CourseCategory, Role } from '@/lib/types'
import { knownPhone, money } from '@/lib/formatters'
import { Status } from '@/components/Status'
import { CourseCell, BatchStartCell } from '@/modules/students/components/StudentCells'
import { Avatar } from '@/components/ui/Avatar'
import { can } from '@/lib/auth/permissions'
import {
  DEFAULT_BATCH_FILTER,
  serializeStudentsView,
  type StudentsViewMode,
} from '@/modules/students/preferences'

export function StudentsView({
  students,
  categories = [],
  courses = [],
  selectedCategoryId = '',
  selectedCourse = '',
  selectedPayment = '',
  selectedCertificate = '',
  selectedBatch = DEFAULT_BATCH_FILTER,
  initialView = null,
  endedHidden = 0,
  today,
  totalCount,
  page,
  pageSize,
  search: initialSearch = '',
  canCreate = true,
  role = 'admin',
}: {
  students: Student[]
  categories?: CourseCategory[]
  courses?: Course[]
  selectedCategoryId?: string
  selectedCourse?: string
  /** 'paid' or 'due'; managers only. */
  selectedPayment?: string
  /** 'eligible', 'certified' or 'not-eligible'; managers only. */
  selectedCertificate?: string
  /** 'current' (running and upcoming), 'running', 'upcoming', 'ended' or 'all'. */
  selectedBatch?: string
  /** Ended students the current view leaves out. */
  endedHidden?: number
  /** The table/cards choice saved from an earlier visit, if any. */
  initialView?: StudentsViewMode | null
  /** Today in India (YYYY-MM-DD), from the server so batch progress renders the same on both sides. */
  today: string
  totalCount: number
  page: number
  pageSize: number
  search?: string
  canCreate?: boolean
  role?: Role
}) {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState(initialSearch)
  const [categoryFilter, setCategoryFilter] = useState(selectedCategoryId)
  const [courseFilter, setCourseFilter] = useState(selectedCourse)
  const [paymentFilter, setPaymentFilter] = useState(selectedPayment)
  const [certificateFilter, setCertificateFilter] = useState(selectedCertificate)
  const [batchFilter, setBatchFilter] = useState(selectedBatch)
  // Phones open in card view (mobile audit); an explicit choice on the toggle always wins.
  const isPhone = useMediaQuery('(max-width: 767px)')
  const [chosenView, setChosenView] = useState<StudentsViewMode | null>(initialView)
  const setViewMode = (view: StudentsViewMode) => {
    setChosenView(view)
    document.cookie = serializeStudentsView(view, window.location.protocol === 'https:')
  }
  const viewMode = chosenView ?? (isPhone ? 'grid' : 'table')

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const fromIndex = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const toIndex = Math.min(page * pageSize, totalCount)

  // Filter courses in the dropdown according to the selected category (cascading)
  const filteredCourseOptions = useMemo(() => {
    if (!categoryFilter) return courses
    return courses.filter((c) => c.categoryId === categoryFilter)
  }, [courses, categoryFilter])

  // Course lengths by name, for each student's course label and batch progress.
  const durationByCourse = useMemo(
    () => new Map(courses.map((c) => [c.name.trim().toLowerCase(), c.duration] as const)),
    [courses],
  )

  const applyFilters = (filters: {
    search?: string
    categoryId?: string
    course?: string
    payment?: string
    certificate?: string
    batch?: string
    page?: number
  }) => {
    const params = new URLSearchParams()
    const s = filters.search !== undefined ? filters.search.trim() : searchTerm.trim()
    const cat = filters.categoryId !== undefined ? filters.categoryId : categoryFilter
    const crs = filters.course !== undefined ? filters.course : courseFilter
    const pay = filters.payment !== undefined ? filters.payment : paymentFilter
    const cert = filters.certificate !== undefined ? filters.certificate : certificateFilter
    const batch = filters.batch !== undefined ? filters.batch : batchFilter

    if (s) params.set('search', s)
    if (cat) params.set('categoryId', cat)
    if (crs) params.set('course', crs)
    if (pay) params.set('payment', pay)
    if (cert) params.set('certificate', cert)
    // The default batch status is left out of the link; a search without a choice looks at everyone, so keep the choice then.
    if (batch && (batch !== DEFAULT_BATCH_FILTER || s)) params.set('batch', batch)
    params.set('page', String(filters.page ?? 1))
    params.set('pageSize', String(pageSize))
    router.push(`/students?${params.toString()}`)
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    // A search looks at every batch so an old student can still be found; the batch filter shows it.
    const batch = searchTerm.trim() && batchFilter === DEFAULT_BATCH_FILTER ? 'all' : batchFilter
    setBatchFilter(batch)
    applyFilters({ search: searchTerm, batch, page: 1 })
  }

  const handleClearSearch = () => {
    setSearchTerm('')
    applyFilters({ search: '', page: 1 })
  }

  const handleCategoryChange = (newCatId: string) => {
    setCategoryFilter(newCatId)
    let newCourse = courseFilter
    if (newCatId) {
      const selectedCourseObj = courses.find((c) => c.name.trim().toLowerCase() === courseFilter.trim().toLowerCase())
      if (selectedCourseObj && selectedCourseObj.categoryId !== newCatId) {
        newCourse = ''
        setCourseFilter('')
      }
    }
    applyFilters({ categoryId: newCatId, course: newCourse, page: 1 })
  }

  const handleCourseChange = (newCourse: string) => {
    setCourseFilter(newCourse)
    let newCat = categoryFilter
    if (newCourse && !newCat) {
      const courseObj = courses.find((c) => c.name.trim().toLowerCase() === newCourse.trim().toLowerCase())
      if (courseObj?.categoryId) {
        newCat = courseObj.categoryId
        setCategoryFilter(newCat)
      }
    }
    applyFilters({ categoryId: newCat, course: newCourse, page: 1 })
  }

  const handleClearAllFilters = () => {
    setSearchTerm('')
    setCategoryFilter('')
    setCourseFilter('')
    setPaymentFilter('')
    setCertificateFilter('')
    setBatchFilter(DEFAULT_BATCH_FILTER)
    router.push(`/students?page=1&pageSize=${pageSize}`)
  }

  const handlePageChange = (newPage: number) => {
    applyFilters({ page: newPage })
  }

  const isStaff = !can(role, 'payments', 'read')
  const hasActiveFilters = Boolean(
    searchTerm ||
    categoryFilter ||
    courseFilter ||
    batchFilter !== DEFAULT_BATCH_FILTER ||
    (!isStaff && (paymentFilter || certificateFilter)),
  )

  const location = (s: Student) => [s.area, s.city, s.state].filter(Boolean).join(', ')

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">
            {isStaff ? 'ACADEMY ROSTER' : 'ACADEMY RECORDS'}
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-heading)]">Students</h1>
          <p className="text-sm text-[var(--mute)] mt-1">
            {isStaff
              ? 'Active student roster, batch schedules, contact records, and academic progress.'
              : 'Manage enrollment, fees, and student records.'}
          </p>
        </div>
        {canCreate && (
          <Link href="/students/new" className="btn-primary" style={{ textDecoration: 'none' }}>
            <Plus size={16} />
            <span>Add student</span>
          </Link>
        )}
      </div>

      <section className="rounded-[26px] bg-[var(--panel)] border border-[var(--border)] p-4 sm:p-6 mb-8">
        {/* Search, count and view toggle on one row; filters on the row below. */}
        <div className="pb-4 mb-4 border-b border-[var(--border)] space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[220px] sm:max-w-md">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--mute)] pointer-events-none"
              />
              <input
                aria-label="Search name, phone, or register ID"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name, phone or register ID"
                className="w-full pl-9 pr-8 py-2 border border-[var(--border)] rounded-full text-xs text-[var(--text)] placeholder:text-[var(--mute)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)] transition-colors bg-[var(--card)]"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--mute)] hover:text-[var(--text)]"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </form>

            <div className="flex items-center gap-3 ml-auto">
              <div className="text-xs text-[var(--mute)] whitespace-nowrap font-medium">
                <strong className="text-[var(--text-heading)]">{totalCount}</strong>{' '}
                {hasActiveFilters ? 'matching' : 'running now'}
              </div>

              {/* View Mode Toggle: Table List vs Grid Cards */}
              <div className="flex items-center bg-[var(--card)] p-1 rounded-full border border-[var(--border)] shrink-0 shadow-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  aria-pressed={viewMode === 'table'}
                  className={`p-1.5 px-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                    viewMode === 'table'
                      ? 'bg-[var(--g1)] text-white shadow-xs'
                      : 'text-[var(--mute)] hover:text-[var(--text)]'
                  }`}
                  title="Table view"
                  aria-label="Table view"
                >
                  <ListIcon size={14} />
                  <span className="hidden sm:inline">Table</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-pressed={viewMode === 'grid'}
                  className={`p-1.5 px-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                    viewMode === 'grid'
                      ? 'bg-[var(--g1)] text-white shadow-xs'
                      : 'text-[var(--mute)] hover:text-[var(--text)]'
                  }`}
                  title="Card view"
                  aria-label="Card view"
                >
                  <LayoutGrid size={14} />
                  <span className="hidden sm:inline">Cards</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2 lg:flex lg:flex-wrap items-center lg:gap-2.5">
            <FilterSelect
              id="category-filter"
              label="Course category"
              value={categoryFilter}
              onChange={handleCategoryChange}
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.duration})
                </option>
              ))}
            </FilterSelect>

            <FilterSelect id="course-filter" label="Specific course" value={courseFilter} onChange={handleCourseChange}>
              <option value="">{categoryFilter ? 'All courses in category' : 'All courses'}</option>
              {filteredCourseOptions.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              id="batch-filter"
              label="Batch status"
              value={batchFilter}
              onChange={(v) => {
                setBatchFilter(v)
                applyFilters({ batch: v, page: 1 })
              }}
            >
              <option value="running">Running now</option>
              <option value="upcoming">Starting soon</option>
              <option value="current">Running + starting soon</option>
              <option value="ended">Ended</option>
              <option value="all">All students</option>
            </FilterSelect>

            {/* Fee and certificate filters: fees are hidden from staff, so these are too. */}
            {!isStaff && (
              <>
                <FilterSelect
                  id="payment-filter"
                  label="Course payment"
                  value={paymentFilter}
                  onChange={(v) => {
                    setPaymentFilter(v)
                    applyFilters({ payment: v, page: 1 })
                  }}
                >
                  <option value="">All payments</option>
                  <option value="paid">Fully paid</option>
                  <option value="due">Balance due</option>
                </FilterSelect>
                <FilterSelect
                  id="certificate-filter"
                  label="Certificate eligibility"
                  value={certificateFilter}
                  onChange={(v) => {
                    setCertificateFilter(v)
                    applyFilters({ certificate: v, page: 1 })
                  }}
                >
                  <option value="">All certificates</option>
                  <option value="eligible">Eligible, not issued</option>
                  <option value="certified">Certificate issued</option>
                  <option value="not-eligible">Not eligible yet</option>
                </FilterSelect>
              </>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold text-[var(--mute)] bg-[var(--panel)] hover:text-[var(--text)] transition-colors cursor-pointer border border-[var(--border)]"
                title="Reset all filters"
              >
                <X size={13} />
                <span>Reset</span>
              </button>
            )}
          </div>

          {endedHidden > 0 && batchFilter !== 'ended' && batchFilter !== 'all' && (
            <p className="text-xs text-[var(--mute)]" data-testid="ended-hidden-note">
              {endedHidden} {endedHidden === 1 ? 'student whose batch has' : 'students whose batches have'} ended{' '}
              {endedHidden === 1 ? 'is' : 'are'} hidden.{' '}
              <button
                type="button"
                onClick={() => {
                  setBatchFilter('ended')
                  applyFilters({ batch: 'ended', page: 1 })
                }}
                className="font-semibold text-[var(--text)] underline underline-offset-2 cursor-pointer"
              >
                Show ended batches
              </button>
            </p>
          )}
        </div>

        {viewMode === 'table' ? (
          <div className="data-wrap">
            <table>
              <thead>
                {isStaff ? (
                  <tr>
                    <th>Register ID</th>
                    <th>Student</th>
                    <th>Course</th>
                    <th>Batch start</th>
                    <th>Contact</th>
                    <th>Skills</th>
                    <th className="align-right">Action</th>
                  </tr>
                ) : (
                  <tr>
                    <th>Register ID</th>
                    <th>Student</th>
                    <th>Course</th>
                    <th>Batch start</th>
                    <th className="align-right">Total fees</th>
                    <th className="align-right">Balance</th>
                    <th>Status</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {students.map((s) => {
                  const balance = Math.max(0, s.total - s.paid)
                  const phone = knownPhone(s.phone)
                  const place = location(s)
                  return (
                    <tr
                      key={s.registerId}
                      className="clickable-row hover:bg-slate-50/80 transition-colors"
                      onClick={() => router.push(`/students/${s.registerId}`)}
                    >
                      <td className="mono font-mono font-medium text-slate-500">
                        <Link
                          href={`/students/${s.registerId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:text-[var(--g1)] hover:underline"
                        >
                          TAI-{s.registerId}
                        </Link>
                      </td>
                      <td>
                        <Link
                          href={`/students/${s.registerId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="student-cell flex items-center gap-2.5"
                        >
                          <Avatar name={s.name} size="sm" />
                          <div>
                            <strong className="block text-sm font-semibold text-slate-900 hover:text-[var(--g1)]">
                              {s.name}
                            </strong>
                            {phone && <small className="block text-xs text-slate-500">{phone}</small>}
                          </div>
                        </Link>
                      </td>
                      <td className="text-sm text-slate-700">
                        <CourseCell student={s} durationByCourse={durationByCourse} />
                      </td>
                      <td>
                        <BatchStartCell student={s} durationByCourse={durationByCourse} today={today} />
                      </td>
                      {isStaff ? (
                        <>
                          <td className="text-xs text-slate-600">
                            <div className="flex flex-col gap-0.5">
                              <span className="truncate max-w-[170px] text-slate-700 font-medium">
                                {s.email || '—'}
                              </span>
                              {place && <span className="text-slate-500">{place}</span>}
                            </div>
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1 max-w-[190px]">
                              {s.knowledgeTags && s.knowledgeTags.length > 0 ? (
                                s.knowledgeTags.slice(0, 2).map((t) => <Tag key={t}>{t}</Tag>)
                              ) : (
                                <span className="text-xs text-slate-500">—</span>
                              )}
                              {s.knowledgeTags && s.knowledgeTags.length > 2 && (
                                <Tag>+{s.knowledgeTags.length - 2}</Tag>
                              )}
                            </div>
                          </td>
                          <td className="align-right">
                            <Link
                              href={`/students/${s.registerId}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--g1)] hover:underline"
                            >
                              <span>Profile</span>
                              <ChevronRight size={13} />
                            </Link>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="align-right text-sm font-medium text-slate-900">{money(s.total)}</td>
                          <td
                            className={`align-right amount text-sm ${
                              balance > 0 ? 'font-bold text-slate-900' : 'font-medium text-slate-500'
                            }`}
                          >
                            {money(balance)}
                          </td>
                          <td>
                            <Status status={s.status} />
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
                {students.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-muted-foreground text-sm">
                      {hasActiveFilters
                        ? 'No students found matching your search or category/course filter criteria.'
                        : 'No students registered yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : /* Students Grid View */ students.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-sm">
            <p className="font-medium text-slate-700">No students found</p>
            <p className="text-xs text-slate-500 mt-1">
              {hasActiveFilters
                ? 'No students match your search or filter criteria. Try resetting filters.'
                : 'No students registered yet.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {students.map((s) => {
              const balance = Math.max(0, s.total - s.paid)
              const phone = knownPhone(s.phone)
              const place = location(s)

              return (
                <div
                  key={s.registerId}
                  onClick={() => router.push(`/students/${s.registerId}`)}
                  className="bg-[var(--card)] border border-[var(--border)] rounded-[22px] p-4 sm:p-5 shadow-[var(--shadow-card)] hover:border-[var(--g1)] transition-all cursor-pointer group flex flex-col justify-between"
                  title={`View student ${s.name}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={s.name} size="md" />
                        <div className="min-w-0">
                          <strong className="block text-sm font-bold text-[var(--text-heading)] group-hover:text-[var(--g1)] transition-colors truncate">
                            {s.name}
                          </strong>
                          <span className="block text-xs font-mono text-[var(--mute)]">TAI-{s.registerId}</span>
                        </div>
                      </div>
                      {!isStaff && <Status status={s.status} />}
                    </div>

                    <div className="mb-2.5 pt-2.5 border-t border-[var(--border)] space-y-1.5 text-xs">
                      <CourseCell student={s} durationByCourse={durationByCourse} />
                      <BatchStartCell student={s} durationByCourse={durationByCourse} today={today} />
                    </div>

                    {!isStaff ? (
                      <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 mb-2.5 text-xs">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <span className="block text-[11px] text-slate-500">Total fees</span>
                            <strong className="text-slate-900">{money(s.total)}</strong>
                          </div>
                          <div className="text-right">
                            <span className="block text-[11px] text-slate-500">Balance</span>
                            <strong
                              className={balance > 0 ? 'text-amber-700 font-bold' : 'text-slate-500 font-semibold'}
                            >
                              {balance === 0 ? 'Nil' : money(balance)}
                            </strong>
                          </div>
                        </div>
                        {s.studentSource && (
                          <div className="flex justify-between items-center text-[11px] text-slate-500 mt-1.5 pt-1.5 border-t border-slate-200/60">
                            <span>Source</span>
                            <span className="font-medium text-slate-700">{s.studentSource}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mb-3 space-y-1.5 text-xs text-slate-600">
                        {s.email && (
                          <div className="truncate">
                            <span className="text-slate-500 block text-[11px]">Email</span>
                            <span className="font-medium text-slate-800 truncate block">{s.email}</span>
                          </div>
                        )}
                        {place && (
                          <div>
                            <span className="text-slate-500 block text-[11px]">Location</span>
                            <span className="text-slate-700 text-xs truncate block">{place}</span>
                          </div>
                        )}
                        {s.knowledgeTags && s.knowledgeTags.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {s.knowledgeTags.slice(0, 3).map((tag) => (
                              <Tag key={tag}>{tag}</Tag>
                            ))}
                            {s.knowledgeTags.length > 3 && <Tag>+{s.knowledgeTags.length - 3}</Tag>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border)] flex items-center justify-between text-xs">
                    <span className="text-slate-600 text-[11px]">{phone ?? ''}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--g1)] group-hover:underline">
                      Profile <ChevronRight size={13} />
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Summary & pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4 border-t border-[var(--border)] text-xs text-slate-500">
          <div>
            Showing{' '}
            <strong className="text-slate-700">
              {fromIndex}–{toIndex}
            </strong>{' '}
            of <strong className="text-slate-700">{totalCount}</strong> students
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => handlePageChange(page - 1)}
              disabled={page <= 1}
              className="pager-link text-slate-600 hover:text-slate-900 disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </Button>
            <span className="font-medium text-slate-700">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => handlePageChange(page + 1)}
              disabled={page >= totalPages}
              className="pager-link text-slate-600 hover:text-slate-900 disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      </section>
    </>
  )
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  children,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0 lg:w-[190px]">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 sm:px-3.5 py-2 border border-[var(--border)] rounded-full text-xs text-[var(--text)] bg-[var(--card)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)] transition-colors cursor-pointer truncate"
      >
        {children}
      </select>
    </div>
  )
}

/** A neutral skill chip; the list is a roster, not a place for colour. */
function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
      {children}
    </span>
  )
}
