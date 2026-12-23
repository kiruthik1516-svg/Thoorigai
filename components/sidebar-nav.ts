import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  FileCheck2,
  FileText,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  List,
  NotebookPen,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { can, type Resource } from '@/lib/auth/permissions'
import type { Role } from '@/lib/types'
import { isSettingsLinkActive, settingsGroups } from '@/modules/settings/settings-nav'

export type NavLeaf = {
  label: string
  href: string
  Icon: LucideIcon
  isActive: (pathname: string) => boolean
}

/** A main sidebar entry. One page shows as a plain link; several fold open beneath it. */
export type NavEntry = { key: string; label: string; Icon: LucideIcon; children: NavLeaf[] }

const under = (href: string) => (pathname: string) => pathname === href || pathname.startsWith(`${href}/`)

type Source = { label: string; href: string; Icon: LucideIcon; resource: Resource; isActive?: NavLeaf['isActive'] }

const GROUPS: { key: string; label: string; Icon: LucideIcon; items: Source[] }[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    Icon: LayoutDashboard,
    items: [
      {
        label: 'Dashboard',
        href: '/',
        Icon: LayoutDashboard,
        resource: 'reports',
        isActive: (pathname) => pathname === '/',
      },
    ],
  },
  {
    key: 'students',
    label: 'Students',
    Icon: GraduationCap,
    items: [
      { label: 'Students', href: '/students', Icon: Users, resource: 'students' },
      { label: 'Attendance', href: '/attendance', Icon: CalendarDays, resource: 'attendance' },
      { label: 'Assessments', href: '/assessments', Icon: ClipboardCheck, resource: 'assessments' },
      { label: 'Certificates', href: '/certificates', Icon: FileCheck2, resource: 'certificates' },
    ],
  },
  {
    key: 'courses',
    label: 'Courses',
    Icon: BookOpen,
    items: [
      {
        label: 'Courses',
        href: '/courses',
        Icon: BookOpen,
        resource: 'courses',
        // A course's own materials page lives under /courses/<id>/materials and belongs to Course materials.
        isActive: (pathname) => under('/courses')(pathname) && !pathname.endsWith('/materials'),
      },
      {
        label: 'Course materials',
        href: '/materials',
        Icon: FolderOpen,
        resource: 'materials',
        isActive: (pathname) => under('/materials')(pathname) || pathname.endsWith('/materials'),
      },
    ],
  },
  {
    key: 'finance',
    label: 'Finance',
    Icon: Wallet,
    items: [
      { label: 'Invoices', href: '/invoices', Icon: FileText, resource: 'payments' },
      { label: 'Reports', href: '/reports', Icon: BarChart3, resource: 'reports' },
    ],
  },
  {
    key: 'team',
    label: 'Team',
    Icon: Users,
    items: [
      { label: 'Daily updates', href: '/daily-updates', Icon: NotebookPen, resource: 'updates' },
      { label: 'Calendar', href: '/calendar', Icon: CalendarRange, resource: 'calendar' },
      { label: 'Audit Log', href: '/audit-log', Icon: List, resource: 'audit' },
    ],
  },
]

/** The sidebar for a role: every page it may open, grouped into a handful of main entries. */
export function navEntries(role: Role): NavEntry[] {
  const entries: NavEntry[] = GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    Icon: group.Icon,
    children: group.items
      .filter((item) => can(role, item.resource, 'read'))
      .map(({ label, href, Icon, isActive }) => ({ label, href, Icon, isActive: isActive ?? under(href) })),
  }))
  // Settings pages carry their own permission checks (see settings-nav).
  entries.push({
    key: 'settings',
    label: 'Settings',
    Icon: Settings,
    children: settingsGroups(role)
      .flatMap((group) => group.links)
      .map(({ label, href, Icon }) => ({
        label,
        href,
        Icon,
        isActive: (pathname) => isSettingsLinkActive(pathname, href),
      })),
  })
  return entries.filter((entry) => entry.children.length > 0)
}

/** The entry that holds the page being viewed, if any. */
export function activeEntryKey(entries: NavEntry[], pathname: string): string | null {
  return entries.find((entry) => entry.children.some((child) => child.isActive(pathname)))?.key ?? null
}
