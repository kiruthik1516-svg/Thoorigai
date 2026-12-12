'use client'

import { serializeCourseView, type CourseView } from '@/lib/course-view'

/** The "my courses / all courses" switch on staff pages. Remembers the choice, then tells the page. */
export function CourseViewToggle({
  value,
  mineLabel = 'My courses',
  allLabel = 'All courses',
  onChange,
}: {
  value: CourseView
  mineLabel?: string
  allLabel?: string
  onChange: (view: CourseView) => void
}) {
  const button = (view: CourseView, label: string) => (
    <button
      type="button"
      aria-pressed={value === view}
      onClick={() => {
        document.cookie = serializeCourseView(view, window.location.protocol === 'https:')
        onChange(view)
      }}
      className={`min-h-9 rounded-full px-3.5 font-semibold transition-colors cursor-pointer ${
        value === view ? 'bg-[var(--g1)] text-white shadow-xs' : 'text-[var(--mute)] hover:text-[var(--text)]'
      }`}
    >
      {label}
    </button>
  )
  return (
    // The size sits here because global CSS makes buttons inherit their font.
    <div
      role="group"
      aria-label="Which courses to show"
      className="inline-flex shrink-0 rounded-full border border-[var(--border)] bg-[var(--card)] p-1 text-xs shadow-xs"
    >
      {button('mine', mineLabel)}
      {button('all', allLabel)}
    </div>
  )
}
