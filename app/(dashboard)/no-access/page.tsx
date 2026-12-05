import type { Metadata } from 'next'
import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'
import { getCurrentProfile } from '@/lib/auth/current-profile'
import { resources, roleLabels, rolesFor, type Resource } from '@/lib/auth/permissions'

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
}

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
  const { section } = await searchParams
  const resource = resources.find((r) => r === section)
  const allowed = resource
    ? rolesFor(resource, 'read')
        .filter((role) => role !== 'pending')
        .map((role) => `${roleLabels[role].toLowerCase()}s`)
    : []

  return (
    <section className="panel mx-auto mt-6 flex max-w-xl flex-col items-center gap-3 p-8 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <ShieldAlert size={24} aria-hidden="true" />
      </span>
      <h1 className="text-xl font-bold">You don&apos;t have access to this page</h1>
      <p className="text-sm text-[var(--mute)]">
        {resource ? `${sectionNames[resource]} is` : 'This page is'} not available to your role (
        {roleLabels[profile.role]}).
        {allowed.length > 0 && ` Only ${joinRoles(allowed)} can open it.`} If you need it, ask an admin.
      </p>
      <Link className="btn-primary mt-2" href="/">
        Go to the dashboard
      </Link>
    </section>
  )
}
