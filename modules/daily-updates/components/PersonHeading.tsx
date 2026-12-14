import { roleLabels } from '@/lib/auth/permissions'
import type { Role } from '@/lib/types'

/** Up to two initials from a name ("Asha Kumar" → "AK"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0][0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : ''
  return (first + last).toUpperCase()
}

/** A round badge with the person's initials, in the theme colour. Decorative: the name is always next to it. */
export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center rounded-full border border-[var(--g5)] bg-[var(--g4)] font-bold text-[var(--text-heading)] ${
        size === 'sm' ? 'size-7 text-[11px]' : 'size-9 text-xs'
      }`}
    >
      {initials(name)}
    </span>
  )
}

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span className="rounded-full bg-[var(--panel)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--mute)]">
      {roleLabels[role]}
    </span>
  )
}

/** Name, role and avatar at the top of a team member's card. */
export function PersonHeading({ name, role }: { name: string; role: Role }) {
  return (
    <div className="flex items-center gap-2.5">
      <Avatar name={name} />
      <h3 className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-bold text-[var(--text-heading)]">
        <span className="truncate">{name}</span>
        <RoleBadge role={role} />
      </h3>
    </div>
  )
}
