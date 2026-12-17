'use client'

import { serializeCourseView, type CourseView } from '@/lib/course-view'
import { pillClass, pillStyle, useSlidingPill } from '@/lib/hooks/useSlidingPill'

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
  const { ref, pill } = useSlidingPill<HTMLDivElement>(value)
  const button = (view: CourseView, label: string) => (
    <button
      type="button"
      aria-pressed={value === view}
      onClick={() => {
        document.cookie = serializeCourseView(view, window.location.protocol === 'https:')
        onChange(view)
      }}
      className={`relative min-h-9 rounded-full px-3.5 font-semibold transition-colors cursor-pointer ${
        value === view
          ? `text-white ${pill.measured ? '' : 'bg-[var(--g1)] shadow-xs'}`
          : 'text-[var(--mute)] hover:text-[var(--text)]'
      }`}
    >
      {label}
    </button>
  )
  return (
    // The size sits here because global CSS makes buttons inherit their font.
    <div
      ref={ref}
      role="group"
      aria-label="Which courses to show"
      className="relative inline-flex shrink-0 rounded-full border border-[var(--border)] bg-[var(--card)] p-1 text-xs shadow-xs"
    >
      <span aria-hidden="true" className={pillClass(pill)} style={pillStyle(pill)} />
      {button('mine', mineLabel)}
      {button('all', allLabel)}
    </div>
  )
}
