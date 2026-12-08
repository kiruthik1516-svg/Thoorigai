import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'

export type QuickLinkItem = { href: string; label: string; Icon: LucideIcon }

/** A row of plain shortcut buttons to the pages the dashboard's numbers come from. */
export function QuickLinks({ items }: { items: QuickLinkItem[] }) {
  return (
    <nav aria-label="Shortcuts" className="flex flex-wrap items-center gap-2.5">
      {items.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-xs font-semibold text-[var(--text-heading)] shadow-xs transition-colors hover:border-[var(--g5)] hover:bg-[var(--g4)]"
          style={{ textDecoration: 'none' }}
        >
          <Icon size={14} className="text-[var(--g1)]" aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  )
}
