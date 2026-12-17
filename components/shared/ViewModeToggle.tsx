'use client'

import { LayoutGrid, List as ListIcon } from 'lucide-react'
import type { ViewMode } from '@/lib/view-mode'
import { pillClass, pillStyle, useSlidingPill } from '@/lib/hooks/useSlidingPill'

/** The Table / Cards switch used on list pages. One highlight glides to the chosen side. */
export function ViewModeToggle({ value, onChange }: { value: ViewMode; onChange: (view: ViewMode) => void }) {
  const { ref, pill } = useSlidingPill<HTMLDivElement>(value)
  const button = (view: ViewMode, label: string, title: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => onChange(view)}
      aria-pressed={value === view}
      className={`relative p-1.5 px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 ${
        value === view
          ? `text-white ${pill.measured ? '' : 'bg-[var(--g1)] shadow-xs'}`
          : 'text-[var(--mute)] hover:text-[var(--text)]'
      }`}
      title={title}
      aria-label={title}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
  return (
    <div
      ref={ref}
      className="relative flex items-center bg-[var(--card)] p-1 rounded-full border border-[var(--border)] shrink-0 shadow-xs"
    >
      <span aria-hidden="true" className={pillClass(pill)} style={pillStyle(pill)} />
      {button('table', 'Table', 'Table view', <ListIcon size={14} />)}
      {button('grid', 'Cards', 'Card view', <LayoutGrid size={14} />)}
    </div>
  )
}
