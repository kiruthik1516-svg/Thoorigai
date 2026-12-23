import type { Role } from '@/lib/types'

/**
 * Who may do what. Roles, highest first:
 *   admin      everything.
 *   moderator  day-to-day work on every course. Not: deleting students or courses, cancelling payments or changing
 *              a fee (`payments: update`), revoking certificates (`certificates: update`), the audit log, GST/tax
 *              changes, the brand, or any account other than staff and pending ones.
 *   staff      every course, without fees; or only their assigned courses when an admin limits them (course_scope;
 *              the database scopes the rows, see can_access_course).
 *   pending    nothing until approved.
 * The database enforces the same rules (supabase/migrations/20261206120000_role_hierarchy.sql): change both.
 */
export const resources = [
  'students',
  'payments',
  'courses',
  'certificates',
  'attendance',
  'assessments',
  'materials',
  'audit',
  'reports',
  'gst',
  'users',
  'verification',
  // Course categories, skill tags and trainer assignments.
  'catalog',
  'brand',
  // Daily updates (the team work log). Everyone reads and writes their own; managers read all and
  // acknowledge (`manage`). The database decides whose rows (supabase/migrations/20261207120000_daily_updates.sql).
  'updates',
  // Approving the signatures team members save, choosing the documents they appear on, and the ones kept by name.
  // Admins only; everyone manages their own signature in User settings. The database functions that write them
  // (approve_signature, remove_signature, save_signatory, remove_signatory) already require an active admin.
  'signatures',
  // The team calendar: public holidays, closures, leave and events. Everyone on the team reads it; admins and
  // moderators add, change and delete entries (save_calendar_event / delete_calendar_event require a manager).
  // Leave notes are hidden from staff by get_calendar, not by this matrix.
  'calendar',
] as const

export type Resource = (typeof resources)[number]
export type Action = 'read' | 'create' | 'update' | 'delete' | 'issue' | 'grade' | 'export' | 'manage'
type PermissionMap = Partial<Record<Resource, readonly Action[]>>

const allActions: readonly Action[] = ['read', 'create', 'update', 'delete', 'issue', 'grade', 'export', 'manage']

export const permissions: Record<Role, PermissionMap> = {
  admin: Object.fromEntries(resources.map((resource) => [resource, allActions])) as Record<Resource, readonly Action[]>,
  moderator: {
    students: ['read', 'create', 'update'],
    payments: ['read', 'create'],
    courses: ['read', 'create', 'update'],
    certificates: ['read', 'create'],
    attendance: ['read', 'create', 'update'],
    assessments: ['read', 'create', 'update', 'grade'],
    materials: ['read', 'create', 'update', 'delete'],
    reports: ['read', 'export'],
    gst: ['read'],
    // Staff and pending accounts only: see canManageAccount.
    users: ['read', 'create', 'update'],
    catalog: ['read', 'create', 'update', 'delete'],
    updates: ['read', 'create', 'manage'],
    calendar: ['read', 'create', 'update', 'delete'],
  },
  staff: {
    students: ['read', 'create', 'update'],
    attendance: ['read', 'create', 'update'],
    assessments: ['read', 'create', 'update', 'grade'],
    materials: ['read', 'create', 'update', 'delete'],
    reports: ['read', 'export'],
    updates: ['read', 'create'],
    calendar: ['read'],
  },
  pending: {},
}

export function can(role: Role | null | undefined, resource: Resource, action: Action): boolean {
  return role !== null && role !== undefined && permissions[role]?.[resource]?.includes(action) === true
}

export function rolesFor(resource: Resource, action: Action): readonly Role[] {
  return (Object.keys(permissions) as Role[]).filter((role) => can(role, resource, action))
}

/** Roles that can sign in to the dashboard. */
export const activeRoles: readonly Role[] = ['admin', 'moderator', 'staff']

export const roleLabels: Record<Role, string> = {
  admin: 'Admin',
  moderator: 'Moderator',
  staff: 'Staff',
  pending: 'Pending',
}

/**
 * Roles this role may give to someone. Also the accounts it may manage: an account can be changed, disabled or have
 * its password reset only by someone allowed to give it its current role. Admins: anyone. Moderators: staff and
 * pending accounts.
 */
export function assignableRoles(role: Role | null | undefined): readonly Role[] {
  if (role === 'admin') return ['admin', 'moderator', 'staff', 'pending']
  if (role === 'moderator') return ['staff', 'pending']
  return []
}

export function canManageAccount(actor: Role | null | undefined, target: Role | null | undefined): boolean {
  return target !== null && target !== undefined && assignableRoles(actor).includes(target)
}
