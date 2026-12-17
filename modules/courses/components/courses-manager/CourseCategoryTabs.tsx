import Link from 'next/link'
import type { CourseCategory } from '@/lib/types'
import { GlideHighlight } from '@/components/shared/GlideHighlight'

export function CourseCategoryTabs({
  categories,
  selectedCategoryId,
  tabUrl,
}: {
  categories: CourseCategory[]
  selectedCategoryId?: string
  tabUrl: (categoryId?: string) => string
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-6 p-1.5 rounded-2xl sm:rounded-full bg-[var(--panel)] border border-[var(--border)]">
      <div className="glide flex w-full sm:w-auto flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar">
        <GlideHighlight />
        <Link
          href={tabUrl(undefined)}
          aria-current={!selectedCategoryId ? 'true' : undefined}
          className="shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-bold text-[var(--mute)] hover:text-[var(--text)]"
        >
          All courses
        </Link>
        {categories.map((cat) => {
          const isSelected = selectedCategoryId === cat.id

          return (
            <Link
              key={cat.id}
              href={tabUrl(cat.id)}
              aria-current={isSelected ? 'true' : undefined}
              className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-[var(--mute)] hover:text-[var(--text)]"
            >
              <span>{cat.name}</span>
              <span className="text-[11px] font-bold opacity-80">{cat.duration}</span>
            </Link>
          )
        })}
        <Link
          href={tabUrl('uncategorized')}
          aria-current={selectedCategoryId === 'uncategorized' ? 'true' : undefined}
          className="shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-bold text-[var(--mute)] hover:text-[var(--text)]"
        >
          Uncategorized
        </Link>
      </div>
    </div>
  )
}
