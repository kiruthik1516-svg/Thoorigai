import type { Metadata } from 'next'
import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { can, resources, roleLabels, rolesFor, type Action, type Resource } from '@/lib/auth/permissions'

export const metadata: Metadata = { title: 'No access' }

/** Names for the sections requirePermission can turn someone away from. */
const sectionNames: Record<Resource, string> = {
  students: 'Students',
  payments: 'Payments',
  courses: 'Courses',
  certificates: 'Certificates',
  attendance: 'Attendance',
  assessments: 'Assessments',
  materials: 'Course materials',
  audit: 'The audit log',
  reports: 'Reports',
  gst: 'GST settings',
  users: 'Users and roles',
  verification: 'Verification settings',
  catalog: 'Course categories, skills and trainers',
  brand: 'Brand settings',
  updates: 'Daily updates',
  signatures: 'Signatures',
  calendar: 'The calendar',
}

const actions: readonly Action[] = ['read', 'create', 'update', 'delete', 'issue', 'grade', 'export', 'manage']

function joinRoles(names: string[]) {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/** Where requirePermission sends someone who opened a page their role can't use. */
export default async function NoAccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const profile = await getCurrentProfile()
  const { section, action: rawAction } = await searchParams
  const resource = resources.find((r) => r === section)
  const action: Action = actions.find((a) => a === rawAction) ?? 'read'
  const allowed = resource
    ? rolesFor(resource, action)
        .filter((role) => role !== 'pending')
        .map((role) => `${roleLabels[role].toLowerCase()}s`)
    : []
  // Opened directly (or the role changed since): don't tell someone they lack access they have.
  const hasAccessNow = resource !== undefined && can(profile.role, resource, action)

  return (
    <section className="panel mx-auto mt-6 flex max-w-xl flex-col items-center gap-3 p-8 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <ShieldAlert size={24} aria-hidden="true" />
      </span>
      <h1 className="text-xl font-bold">
        {hasAccessNow ? 'You have access to this page now' : "You don't have access to this page"}
      </h1>
      <p className="text-sm text-[var(--mute)]">
        {hasAccessNow
          ? 'Go back and open it again.'
          : `${resource ? `${sectionNames[resource]} is` : 'This page is'} not available to your role (${roleLabels[profile.role]}).${
              allowed.length > 0 ? ` Only ${joinRoles(allowed)} can open it.` : ''
            } If you need it, ask an admin.`}
      </p>
      <Link className="btn-primary mt-2" href="/">
        Go to the dashboard
      </Link>
    </section>
  )
}
