/** Screens that show student, fee or team records. Courses, materials and daily updates stay copyable. */
const PROTECTED = [
  '/students',
  '/attendance',
  '/assessments',
  '/certificates',
  '/invoices',
  '/payments',
  '/reports',
  '/audit-log',
  '/settings/users',
  '/settings/trainers',
]

export function isCopyProtected(pathname: string) {
  // The dashboard itself lists names and balances.
  return pathname === '/' || PROTECTED.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}
