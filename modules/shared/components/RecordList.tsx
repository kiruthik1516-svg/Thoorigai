import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { RecordSearchInput } from './RecordSearchInput'

export function RecordList({
  title,
  description,
  eyebrow = 'THOORIGAI INFOTECH',
  basePath,
  page,
  pageSize,
  totalCount,
  shownCount,
  search,
  dateFilter = '',
  sort = '',
  direction = 'desc',
  sortOptions = [],
  statusOptions = [],
  statusFilter = '',
  keyset = false,
  cursor,
  previousCursor,
  nextCursor,
  headingLevel = 'h1',
  extraParams = {},
  children,
}: {
  title: string
  description: string
  eyebrow?: string
  basePath: string
  page: number
  pageSize: number
  totalCount?: number
  /** Rows on this page, for lists that page by cursor and so have no total. */
  shownCount?: number
  search: string
  dateFilter?: string
  sort?: string
  direction?: 'asc' | 'desc'
  sortOptions?: { label: string; value: string }[]
  /** Values to filter the `status` column by; shown as a segmented control with an "All" choice. */
  statusOptions?: string[]
  statusFilter?: string
  keyset?: boolean
  cursor?: string
  previousCursor?: string
  nextCursor?: string | null
  /** F-38: use 'h2' when the list is embedded in a page that already has its h1. */
  headingLevel?: 'h1' | 'h2'
  /** Query parameters the page needs to keep (such as a selected tab) when searching or paging. */
  extraParams?: Record<string, string>
  children: ReactNode
}) {
  const Heading = headingLevel
  const totalPages = Math.max(1, Math.ceil((totalCount ?? 0) / pageSize))
  const hasFilters = Boolean(search || statusFilter || dateFilter)

  const hrefWith = (overrides: { page?: number; status?: string; search?: string; next?: string; prior?: string }) => {
    const nextSearch = overrides.search ?? search
    const nextStatus = overrides.status ?? statusFilter
    const params = new URLSearchParams({
      ...extraParams,
      ...(nextSearch ? { search: nextSearch } : {}),
      ...(nextStatus ? { status: nextStatus } : {}),
      ...(dateFilter ? { date: dateFilter } : {}),
      page: String(overrides.page ?? 1),
      pageSize: String(pageSize),
    })
    if (keyset) {
      if (overrides.next) params.set('cursor', overrides.next)
      if (overrides.prior) params.set('previousCursor', overrides.prior)
    } else {
      if (sort) params.set('sort', sort)
      params.set('direction', direction)
    }
    return `${basePath}?${params}`
  }

  const previousDisabled = keyset ? !cursor : page <= 1
  const nextDisabled = keyset ? !nextCursor : page >= totalPages
  const pagerClass = (disabled: boolean) =>
    `pager-link inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3.5 py-1.5 text-xs font-semibold transition-colors ${
      disabled
        ? 'pointer-events-none opacity-40 bg-[var(--panel)] text-[var(--mute)]'
        : 'bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--panel)]'
    }`
  const count = totalCount ?? shownCount

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--mute)]">{eyebrow}</p>
        <Heading className="text-2xl font-extrabold tracking-tight text-[var(--text-heading)]">{title}</Heading>
        <p className="mt-1 text-sm text-[var(--mute)]">{description}</p>
      </div>

      <div className="rounded-[22px] border border-[var(--border)] bg-[var(--card)] shadow-xs">
        <form
          action={basePath}
          className="flex flex-wrap items-center gap-2.5 border-b border-[var(--border)] p-4"
          role="search"
        >
          <label htmlFor="record-search" className="sr-only">
            Search records
          </label>
          <div className="relative min-w-[220px] flex-1 sm:max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--mute)]" />
            <RecordSearchInput
              search={search}
              baseHref={hrefWith({ search: '' })}
              className="w-full rounded-full border border-[var(--border)] bg-[var(--panel)] py-2 pl-9 pr-4 text-xs text-[var(--text)] placeholder:text-[var(--mute)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)]"
            />
          </div>
          {basePath === '/invoices' && (
            <label className="text-sm">
              Payment date
              <input
                aria-label="Filter invoices by payment date"
                name="date"
                type="date"
                defaultValue={dateFilter}
                className="ml-2"
              />
            </label>
          )}
          <input type="hidden" name="pageSize" value={pageSize} />
          {statusFilter && <input type="hidden" name="status" value={statusFilter} />}
          {Object.entries(extraParams).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          {sortOptions.length > 0 && (
            <>
              <label className="sr-only" htmlFor="record-sort">
                Sort records by
              </label>
              <select id="record-sort" name="sort" defaultValue={sort || sortOptions[0].value}>
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <label className="sr-only" htmlFor="record-direction">
                Sort direction
              </label>
              <select id="record-direction" name="direction" defaultValue={direction}>
                <option value="desc">Descending</option>
                <option value="asc">Ascending</option>
              </select>
            </>
          )}
          {/* Search applies as typed; the button is only for the sort and date fields. */}
          {(sortOptions.length > 0 || basePath === '/invoices') && (
            <button
              className="inline-flex cursor-pointer items-center rounded-full bg-[var(--g1)] px-5 py-2 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90"
              type="submit"
            >
              Apply
            </button>
          )}

          {statusOptions.length > 0 && (
            <div
              role="group"
              aria-label="Filter by status"
              className="flex items-center rounded-full border border-[var(--border)] bg-[var(--card)] p-1 text-xs font-semibold"
            >
              {['', ...statusOptions].map((value) => (
                <Link
                  key={value || 'all'}
                  href={hrefWith({ status: value })}
                  aria-current={statusFilter === value ? 'true' : undefined}
                  className={`rounded-full px-3 py-1 ${
                    statusFilter === value
                      ? 'bg-[var(--g1)] text-white'
                      : 'text-[var(--mute)] hover:bg-[var(--panel)] hover:text-[var(--ink)]'
                  }`}
                  style={{ textDecoration: 'none' }}
                >
                  {value || 'All'}
                </Link>
              ))}
            </div>
          )}

          {hasFilters && (
            <Link
              href={`${basePath}?${new URLSearchParams({ ...extraParams, pageSize: String(pageSize) })}`}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs font-semibold text-[var(--mute)] hover:text-[var(--ink)]"
              style={{ textDecoration: 'none' }}
            >
              <X size={13} />
              Reset
            </Link>
          )}
          {count !== undefined && (
            <span className="ml-auto text-xs font-medium text-[var(--mute)]">
              <strong className="text-[var(--text-heading)]">{count}</strong>{' '}
              {totalCount !== undefined ? 'records' : count === 1 ? 'record on this page' : 'records on this page'}
            </span>
          )}
        </form>

        <div className="stack-table overflow-x-auto" role="region" aria-label={`${title} table`} tabIndex={0}>
          <table className="w-full text-left text-xs">{children}</table>
        </div>

        <nav
          aria-label={`${title} pages`}
          className="flex items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--panel)] px-4 py-3 text-xs text-[var(--mute)]"
          style={{ borderRadius: '0 0 22px 22px' }}
        >
          <Link
            aria-disabled={previousDisabled}
            className={pagerClass(previousDisabled)}
            href={
              keyset
                ? previousCursor
                  ? hrefWith({ page: Math.max(1, page - 1), next: previousCursor })
                  : hrefWith({ page: 1 })
                : hrefWith({ page: Math.max(1, page - 1) })
            }
          >
            <ChevronLeft size={14} />
            Previous
          </Link>
          <span className="font-medium">{keyset ? `Page ${page}` : `Page ${page} of ${totalPages}`}</span>
          <Link
            aria-disabled={nextDisabled}
            className={pagerClass(nextDisabled)}
            href={
              keyset
                ? hrefWith({ page: page + 1, next: nextCursor ?? undefined, prior: cursor })
                : hrefWith({ page: Math.min(totalPages, page + 1) })
            }
          >
            Next
            <ChevronRight size={14} />
          </Link>
        </nav>
      </div>
    </div>
  )
}
