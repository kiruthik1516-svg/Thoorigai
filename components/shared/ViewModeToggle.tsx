'use client'

import { LayoutGrid, List as ListIcon } from 'lucide-react'
import type { ViewMode } from '@/lib/view-mode'

/** The Table / Cards switch used on list pages. */
export function ViewModeToggle({ value, onChange }: { value: ViewMode; onChange: (view: ViewMode) => void }) {
  const button = (view: ViewMode, label: string, title: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => onChange(view)}
      aria-pressed={value === view}
      className={`p-1.5 px-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
        value === view ? 'bg-[var(--g1)] text-white shadow-xs' : 'text-[var(--mute)] hover:text-[var(--text)]'
      }`}
      title={title}
      aria-label={title}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
  return (
    <div className="flex items-center bg-[var(--card)] p-1 rounded-full border border-[var(--border)] shrink-0 shadow-xs">
      {button('table', 'Table', 'Table view', <ListIcon size={14} />)}
      {button('grid', 'Cards', 'Card view', <LayoutGrid size={14} />)}
    </div>
  )
}
