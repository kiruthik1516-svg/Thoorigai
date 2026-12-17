'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLiveSearch } from '@/lib/hooks/useLiveSearch'
import { Award, GraduationCap, Search, ExternalLink, Eye, Calendar, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { ViewModeToggle } from '@/components/shared/ViewModeToggle'
import { SlidingTabList, pillFill } from '@/components/shared/SlidingTabList'
import { formatIndiaDate } from '@/lib/dates'
import { CategoryBadge } from '@/components/CategoryBadge'
import { CertificateTableRow, type CertificateRowItem } from './CertificateTableRow'
import type { CourseCategory } from '@/lib/types'
import { PillButton } from '@/components/ui/PillButton'
import { Tag } from '@/components/ui/Tag'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'

interface CertificatesManagerClientProps {
  certificates: CertificateRowItem[]
  totalCount: number
  page: number
  pageSize: number
  search: string
  sort: string
  direction: 'asc' | 'desc'
  categoryId?: string
  course?: string
  courseCategoryMap: Record<string, string>
  categories: CourseCategory[]
  /** Revoking is for admins only; moderators issue but do not revoke. */
  canRevoke?: boolean
}

export function CertificatesManagerClient({
  certificates,
  totalCount,
  page,
  pageSize,
  search: initialSearch,
  sort,
  direction,
  categoryId,
  course,
  courseCategoryMap,
  categories,
  canRevoke = false,
}: CertificatesManagerClientProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table')
  const runSearch = (term: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (term) {
      params.set('search', term)
    } else {
      params.delete('search')
    }
    params.set('page', '1')
    router.replace(`/certificates?${params.toString()}`, { scroll: false })
  }
  const { value: searchInput, setValue: setSearchInput, submit: submitSearch } = useLiveSearch(initialSearch, runSearch)

  // Handle Search Submission
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    submitSearch(searchInput)
  }

  const handleClearSearch = () => submitSearch('')

  // Handle Category Filter Click
  const handleCategoryFilter = (catId?: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (catId) {
      params.set('categoryId', catId)
    } else {
      params.delete('categoryId')
    }
    params.set('page', '1')
    router.push(`/certificates?${params.toString()}`)
  }

  // Handle Sort Change
  const handleSortChange = (newSort: string) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('sort', newSort)
    params.set('page', '1')
    router.push(`/certificates?${params.toString()}`)
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  return (
    <div className="space-y-6">
      {/* Page Heading & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">ACADEMY CREDENTIALS</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Certificates</h1>
          <p className="text-sm text-[var(--mute)] mt-1">
            Issued completion certificates and their verification status.
          </p>
        </div>

        <Link href="/students?certificate=eligible&batch=all">
          <PillButton variant="secondary" icon={<GraduationCap size={15} />}>
            Eligible students
          </PillButton>
        </Link>
      </div>

      {/* Program Category Filter Strip: one highlight glides to the chosen program */}
      <SlidingTabList
        value={categoryId ?? ''}
        role="group"
        fill="solid"
        aria-label="Program"
        className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
      >
        {(pill) => {
          const chip = (selected: boolean) =>
            `inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer border ${
              selected
                ? `border-transparent ${pillFill(true, pill, 'solid').className}`
                : `border-[var(--border)] text-[var(--ink)] hover:bg-[var(--panel)] ${pillFill(false, pill).className}`
            }`
          return (
            <>
              <button
                type="button"
                aria-pressed={!categoryId}
                onClick={() => handleCategoryFilter(undefined)}
                className={chip(!categoryId)}
                style={pillFill(!categoryId, pill, 'solid').style}
              >
                <span>All programs</span>
                <span className="text-[11px] font-bold opacity-80">{totalCount}</span>
              </button>

              {categories.map((cat) => {
                const isSelected = categoryId === cat.id
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleCategoryFilter(cat.id)}
                    className={chip(isSelected)}
                    style={pillFill(isSelected, pill, 'solid').style}
                  >
                    <span>{cat.name}</span>
                    <span className="text-[11px] font-bold opacity-80">{cat.duration}</span>
                  </button>
                )
              })}
            </>
          )
        }}
      </SlidingTabList>

      {/* Search, Sort, and View Mode Switcher Toolbar */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--mute)]" />
            <input
              aria-label="Search certificate ID, student name, or course"
              type="text"
              maxLength={100}
              placeholder="Search certificate ID, student or course"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-8 py-2 rounded-full text-xs text-[var(--ink)] bg-[var(--panel)] border border-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--mute)] hover:text-[var(--ink)] p-0.5"
              >
                <X size={14} />
              </button>
            )}
          </form>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            {/* Sort Selector */}
            <div className="flex items-center gap-2 text-xs text-[var(--mute)]">
              <label htmlFor="certificates-sort-select" className="hidden sm:inline font-medium">
                Sort by
              </label>
              <select
                id="certificates-sort-select"
                aria-label="Sort certificates"
                value={sort}
                onChange={(e) => handleSortChange(e.target.value)}
                className="px-3 py-1.5 rounded-full text-xs text-[var(--ink)] bg-[var(--panel)] border border-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)] font-medium"
              >
                <option value="issue_date">Issue date</option>
                <option value="student_name">Student name</option>
                <option value="certificate_id">Certificate ID</option>
              </select>
            </div>

            {/* View Mode Toggle: Grid Cards vs Dense Table */}
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
          </div>
        </div>
      </Card>

      {/* Main Content Area */}
      <h2 className="sr-only">Issued list</h2>
      {certificates.length === 0 ? (
        <EmptyState
          icon={<Award size={28} />}
          title="No certificates found"
          description={
            searchInput
              ? `No certificates match "${searchInput}".`
              : categoryId
                ? 'No certificates have been issued for this category yet.'
                : 'No certificates have been issued yet. Issue one from a fully paid student.'
          }
          actionLabel={searchInput ? 'Clear search' : undefined}
          onAction={searchInput ? handleClearSearch : undefined}
        />
      ) : viewMode === 'grid' ? (
        /* Diploma Showcase Card Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {certificates.map((cert) => {
            const catName = courseCategoryMap[cert.course_name.trim().toLowerCase()]
            const certUrl = `/certificates/${encodeURIComponent(cert.certificate_id || cert.id)}`

            return (
              <div
                key={cert.id}
                role="link"
                tabIndex={0}
                onClick={() => router.push(certUrl)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && e.key === 'Enter') router.push(certUrl)
                }}
                className="group bg-[var(--card)] border border-[var(--border)] rounded-[22px] overflow-hidden shadow-xs hover:border-[var(--g1)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
              >
                {/* Diploma Card Frame Header */}
                <div className="bg-[var(--panel)] border-b border-[var(--border)] px-5 py-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[var(--ink)] tracking-wide">
                      {cert.certificate_id}
                    </span>
                  </div>
                  {catName && <CategoryBadge categoryName={catName} />}
                </div>

                {/* Diploma Card Body */}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-[var(--mute)] uppercase tracking-wider block">
                      Student
                    </span>
                    <h3 className="text-base font-bold text-[var(--ink)] group-hover:text-[var(--g1)] transition-colors mt-0.5 leading-snug">
                      {cert.student_name}
                    </h3>
                    <div className="text-xs text-[var(--mute)] mt-1 font-mono">TAI-{cert.student_register_id}</div>

                    <div className="mt-4 pt-3 border-t border-[var(--border-subtle)]">
                      <span className="text-[11px] font-semibold text-[var(--mute)] uppercase tracking-wider block">
                        Course
                      </span>
                      <p className="text-xs font-semibold text-[var(--ink)] mt-0.5 line-clamp-1">{cert.course_name}</p>
                    </div>
                  </div>

                  {/* Metadata Row */}
                  <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--mute)]">
                    <div className="flex items-center gap-1.5 font-medium">
                      <Calendar size={13} className="text-[var(--mute)]" />
                      <span>{formatIndiaDate(cert.issue_date)}</span>
                    </div>

                    {cert.revoked_at ? (
                      <Tag variant="danger" size="sm">
                        Revoked
                      </Tag>
                    ) : cert.verification_code ? (
                      <Tag variant="success" size="sm">
                        Verifiable
                      </Tag>
                    ) : (
                      <span className="text-[11px] text-[var(--mute)]">No QR code</span>
                    )}
                  </div>
                </div>

                {/* Diploma Card Footer Action */}
                <div className="px-5 py-3 bg-[var(--panel)] border-t border-[var(--border)] flex items-center justify-between">
                  <span className="text-xs text-[var(--g1)] font-semibold flex items-center gap-1.5 group-hover:underline">
                    <Eye size={13} /> View & print
                  </span>
                  {cert.verification_code && !cert.revoked_at && (
                    <Link
                      href={`/verify/${cert.verification_code}`}
                      // Opens in a new tab, so prefetching only spends the public verify page's rate limit.
                      prefetch={false}
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs text-[var(--ink)] hover:text-[var(--g1)] font-semibold flex items-center gap-1 hover:underline"
                    >
                      <span>Public page</span>
                      <ExternalLink size={11} />
                    </Link>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        /* High-Density Modern Table View */
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-xl overflow-hidden shadow-xs">
          <div
            role="region"
            aria-label="Certificates table"
            tabIndex={0}
            className="stack-table pin-col-2 overflow-x-auto"
          >
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--panel)] border-b border-[var(--border)] text-[var(--mute)] font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-5">Certificate ID</th>
                  <th className="py-3 px-5">Student</th>
                  <th className="py-3 px-5">Course</th>
                  <th className="py-3 px-5">Category</th>
                  <th className="py-3 px-5">Issued</th>
                  <th className="py-3 px-5">Verification</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {certificates.map((certificate) => {
                  const catName = courseCategoryMap[certificate.course_name.trim().toLowerCase()]
                  return (
                    <CertificateTableRow
                      key={certificate.id}
                      certificate={certificate}
                      categoryName={catName}
                      canRevoke={canRevoke}
                    />
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modern Pagination Controls */}
      <Card className="px-5 py-3 flex items-center justify-between text-xs text-[var(--mute)]">
        <div>
          <span className="font-semibold text-[var(--ink)]">{totalCount}</span>{' '}
          {totalCount === 1 ? 'certificate' : 'certificates'}
          {totalPages > 1 && (
            <>
              {' '}
              · Page <span className="font-semibold text-[var(--ink)]">{page}</span> of{' '}
              <span className="font-semibold text-[var(--ink)]">{totalPages}</span>
            </>
          )}
        </div>

        <div className={`flex items-center gap-2 ${totalPages > 1 ? '' : 'hidden'}`}>
          <Link
            href={`/certificates?${new URLSearchParams({
              ...(initialSearch ? { search: initialSearch } : {}),
              ...(categoryId ? { categoryId } : {}),
              ...(course ? { course } : {}),
              sort,
              direction,
              page: String(Math.max(1, page - 1)),
              pageSize: String(pageSize),
            })}`}
            aria-disabled={page <= 1}
            className={`pager-link inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--border)] font-medium transition-colors ${
              page <= 1
                ? 'pointer-events-none opacity-40 bg-[var(--panel)]'
                : 'hover:bg-[var(--panel)] text-[var(--ink)]'
            }`}
          >
            <ChevronLeft size={14} />
            <span>Previous</span>
          </Link>

          <Link
            href={`/certificates?${new URLSearchParams({
              ...(initialSearch ? { search: initialSearch } : {}),
              ...(categoryId ? { categoryId } : {}),
              ...(course ? { course } : {}),
              sort,
              direction,
              page: String(page + 1),
              pageSize: String(pageSize),
            })}`}
            aria-disabled={page >= totalPages}
            className={`pager-link inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--border)] font-medium transition-colors ${
              page >= totalPages
                ? 'pointer-events-none opacity-40 bg-[var(--panel)]'
                : 'hover:bg-[var(--panel)] text-[var(--ink)]'
            }`}
          >
            <span>Next</span>
            <ChevronRight size={14} />
          </Link>
        </div>
      </Card>
    </div>
  )
}
