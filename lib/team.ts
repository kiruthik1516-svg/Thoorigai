import { activeRoles } from '@/lib/auth/permissions'
import type { Role } from '@/lib/types'

/** Someone who can sign in to the dashboard. */
export type TeamMember = { id: string; name: string; role: Role }

/** Roles that may sign a document as the academy's authorized signatory. Anyone may be a mentor; only admins authorize. */
export const AUTHORIZING_ROLES: readonly Role[] = ['admin']

/** The team as the signed-in people it is made of: active accounts with a name, in name order. */
export function toTeam(
  rows: readonly { id: string | null; full_name: string | null; role: string | null }[],
): TeamMember[] {
  return rows
    .flatMap((row) => {
      const name = row.full_name?.trim().replace(/\s+/g, ' ')
      const role = activeRoles.find((r) => r === row.role)
      return row.id && name && role ? [{ id: row.id, name, role }] : []
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}

/** Who may sign as the authorized signatory: admins only. */
export function authorizedSigners(team: readonly TeamMember[]): TeamMember[] {
  return team.filter((member) => AUTHORIZING_ROLES.includes(member.role))
}
