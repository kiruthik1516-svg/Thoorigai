'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import {
  BarChart3,
  BookOpen,
  FileCheck2,
  FileText,
  LayoutDashboard,
  List,
  Settings,
  Users,
  CalendarDays,
  ClipboardCheck,
  FolderOpen,
  Building2,
  Layers,
  Tags,
  UserCog,
  LogOut,
  Palette,
  Sparkles,
  NotebookPen,
} from 'lucide-react'
import { brand } from '@/lib/brand'
import { can, type Resource } from '@/lib/auth/permissions'
import type { Role } from '@/lib/types'
import { useTheme } from '@/lib/ThemeContext'

const nav: { label: string; href: string; Icon: typeof LayoutDashboard; resource: Resource }[] = [
  { label: 'Dashboard', href: '/', Icon: LayoutDashboard, resource: 'reports' },
  { label: 'Students', href: '/students', Icon: Users, resource: 'students' },
  { label: 'Invoices', href: '/invoices', Icon: FileText, resource: 'payments' },
  { label: 'Courses', href: '/courses', Icon: BookOpen, resource: 'courses' },
  { label: 'Course materials', href: '/materials', Icon: FolderOpen, resource: 'materials' },
  { label: 'Certificates', href: '/certificates', Icon: FileCheck2, resource: 'certificates' },
  { label: 'Attendance', href: '/attendance', Icon: CalendarDays, resource: 'attendance' },
  { label: 'Assessments', href: '/assessments', Icon: ClipboardCheck, resource: 'assessments' },
  { label: 'Reports', href: '/reports', Icon: BarChart3, resource: 'reports' },
  { label: 'Daily updates', href: '/daily-updates', Icon: NotebookPen, resource: 'updates' },
  { label: 'Audit Log', href: '/audit-log', Icon: List, resource: 'audit' },
]

export function Sidebar({
  role,
  collapsed = false,
  onNavigate,
}: {
  role: Role
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { openSettings } = useTheme()

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' } })
    } finally {
      router.push('/login')
      router.refresh()
    }
  }

  return (
    <aside className={`sidebar${collapsed ? ' sidebar-collapsed' : ''}`}>
      {/* Brand Logo & Name */}
      <Link href="/" className="brand" aria-label={`${brand.displayName} dashboard`} onClick={onNavigate}>
        <div className="brand-mark">
          <Image src={brand.logoPath} alt="" width={72} height={72} sizes="72px" className="brand-mark-img" />
        </div>
        {!collapsed && (
          <div>
            <div className="brand-name">{brand.shortName.toUpperCase()}</div>
            <div className="brand-sub">INFOTECH LLP</div>
          </div>
        )}
      </Link>

      {/* Main Menu Group */}
      {!collapsed && <p className="nav-group-label">MENU</p>}
      <nav aria-label="Main navigation" className="space-y-1">
        {nav
          .filter((item) => can(role, item.resource, 'read'))
          .map(({ label, href, Icon }) => {
            const active =
              href === '/'
                ? pathname === '/'
                : pathname === href ||
                  pathname.startsWith(`${href}/`) ||
                  (href === '/materials' && pathname.endsWith('/materials'))
            return (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={`nav-item${active ? ' active' : ''}`}
                title={label}
              >
                <Icon size={16} className="shrink-0" />
                {!collapsed && <span className="flex-1 text-left truncate">{label}</span>}
              </Link>
            )
          })}
      </nav>

      {/* Settings: admins and moderators (each link checks its own permission) */}
      {(can(role, 'users', 'read') || can(role, 'catalog', 'update') || can(role, 'brand', 'update')) && (
        <div className="mt-4">
          {!collapsed && <p className="nav-group-label">SETTINGS</p>}
          <div className="space-y-1">
            {can(role, 'gst', 'read') && (
              <Link
                href="/settings/gst"
                onClick={onNavigate}
                aria-current={pathname.startsWith('/settings/gst') ? 'page' : undefined}
                className={`nav-item${pathname.startsWith('/settings/gst') ? ' active' : ''}`}
                title="GST Settings"
              >
                <Settings size={16} className="shrink-0" />
                {!collapsed && <span className="flex-1 text-left truncate">GST settings</span>}
              </Link>
            )}
            {can(role, 'users', 'read') && (
              <Link
                href="/settings/users"
                onClick={onNavigate}
                aria-current={pathname.startsWith('/settings/users') ? 'page' : undefined}
                className={`nav-item${pathname.startsWith('/settings/users') ? ' active' : ''}`}
                title="Users and roles"
              >
                <Users size={16} className="shrink-0" />
                {!collapsed && <span className="flex-1 text-left truncate">Users and roles</span>}
              </Link>
            )}
            {can(role, 'catalog', 'update') && (
              <Link
                href="/settings/trainers"
                onClick={onNavigate}
                aria-current={pathname.startsWith('/settings/trainers') ? 'page' : undefined}
                className={`nav-item${pathname.startsWith('/settings/trainers') ? ' active' : ''}`}
                title="Instructor assignments"
              >
                <Users size={16} className="shrink-0" />
                {!collapsed && <span className="flex-1 text-left truncate">Instructor assignments</span>}
              </Link>
            )}
            {can(role, 'catalog', 'update') && (
              <Link
                href="/settings/course-categories"
                onClick={onNavigate}
                aria-current={pathname.startsWith('/settings/course-categories') ? 'page' : undefined}
                className={`nav-item${pathname.startsWith('/settings/course-categories') ? ' active' : ''}`}
                title="Course categories"
              >
                <Layers size={16} className="shrink-0" />
                {!collapsed && <span className="flex-1 text-left truncate">Course categories</span>}
              </Link>
            )}
            {can(role, 'catalog', 'update') && (
              <Link
                href="/settings/skills"
                onClick={onNavigate}
                aria-current={pathname.startsWith('/settings/skills') ? 'page' : undefined}
                className={`nav-item${pathname.startsWith('/settings/skills') ? ' active' : ''}`}
                title="Skill tags"
              >
                <Tags size={16} className="shrink-0" />
                {!collapsed && <span className="flex-1 text-left truncate">Skill tags</span>}
              </Link>
            )}
            {can(role, 'brand', 'update') && (
              <Link
                href="/settings/brand"
                onClick={onNavigate}
                aria-current={pathname.startsWith('/settings/brand') ? 'page' : undefined}
                className={`nav-item${pathname.startsWith('/settings/brand') ? ' active' : ''}`}
                title="Brand information"
              >
                <Building2 size={16} className="shrink-0" />
                {!collapsed && <span className="flex-1 text-left truncate">Brand information</span>}
              </Link>
            )}
          </div>
        </div>
      )}

      {/* General Section: User Settings, Theme & Sign Out */}
      <div className="sidebar-bottom mt-auto pt-4 border-t border-[var(--border)]">
        {!collapsed && <p className="nav-group-label">GENERAL</p>}
        <div className="space-y-1">
          <Link
            href="/settings/user"
            onClick={onNavigate}
            aria-current={pathname === '/settings/user' || pathname.startsWith('/settings/user/') ? 'page' : undefined}
            className={`nav-item${pathname === '/settings/user' || pathname.startsWith('/settings/user/') ? ' active' : ''}`}
            title="User settings"
          >
            <UserCog size={16} className="shrink-0" />
            {!collapsed && <span className="flex-1 text-left truncate">User settings</span>}
          </Link>

          {/* The header's theme button is hidden on phones, so the drawer offers it too. */}
          <button
            type="button"
            onClick={() => {
              onNavigate?.()
              openSettings()
            }}
            className="nav-item cursor-pointer text-left w-full"
            title="Theme & appearance"
          >
            <Palette size={16} className="shrink-0" />
            {!collapsed && <span className="flex-1 text-left truncate">Theme &amp; appearance</span>}
          </button>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="nav-item cursor-pointer text-left w-full text-rose-500 hover:text-rose-600 hover:bg-rose-50/50"
            title="Log out"
          >
            <LogOut size={16} className="shrink-0" />
            {!collapsed && <span className="flex-1 text-left truncate">Log out</span>}
          </button>
        </div>

        {/* Account Info */}
        <div className="account mt-3 pt-3 border-t border-[var(--border)] min-w-0 overflow-hidden">
          <div className="avatar shrink-0">{role.slice(0, 1).toUpperCase()}</div>
          {!collapsed && (
            <div className="min-w-0 flex-1 overflow-hidden">
              <strong className="text-xs font-semibold text-[var(--text-heading)] truncate block">
                {role[0].toUpperCase() + role.slice(1)} account
              </strong>
              <small className="text-[11px] text-[var(--mute)] block mt-0.5 truncate">{brand.displayName}</small>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
