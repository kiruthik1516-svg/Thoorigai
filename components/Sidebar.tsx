'use client'

import { useId, type ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { LayoutGroup, LazyMotion, MotionConfig } from 'motion/react'
import * as m from 'motion/react-m'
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
  LogOut,
  NotebookPen,
  type LucideIcon,
} from 'lucide-react'
import { brand } from '@/lib/brand'
import { can, type Resource } from '@/lib/auth/permissions'
import type { Role } from '@/lib/types'

const nav: { label: string; href: string; Icon: LucideIcon; resource: Resource }[] = [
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

// Loaded on demand: the animation engine arrives after the first paint, and the sidebar works without it.
const loadMotionFeatures = () => import('./motion-features').then((mod) => mod.default)

const MotionLink = m.create(Link)

/** The highlight glides from one item to the next. */
const PILL_SPRING = { type: 'spring', stiffness: 520, damping: 40, mass: 0.7 } as const
const LABEL_FADE = { duration: 0.18, ease: [0.22, 1, 0.36, 1] } as const

function NavItem({
  href,
  label,
  Icon,
  active,
  collapsed,
  pillId,
  onNavigate,
}: {
  href: string
  label: string
  Icon: LucideIcon
  active: boolean
  collapsed: boolean
  pillId: string
  onNavigate?: () => void
}) {
  return (
    <MotionLink
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      className={`nav-item${active ? ' active' : ''}`}
      title={label}
      whileTap={{ scale: 0.98 }}
    >
      {active && <m.span layoutId={pillId} transition={PILL_SPRING} className="nav-pill" aria-hidden="true" />}
      <Icon size={16} className="shrink-0" />
      <NavLabel collapsed={collapsed}>{label}</NavLabel>
    </MotionLink>
  )
}

/** The text beside an icon: it fades and folds away when the sidebar shrinks to the icon rail. */
function NavLabel({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  return (
    <m.span
      initial={false}
      animate={{ opacity: collapsed ? 0 : 1, width: collapsed ? 0 : 'auto' }}
      transition={LABEL_FADE}
      aria-hidden={collapsed || undefined}
      className="nav-label truncate text-left"
    >
      {children}
    </m.span>
  )
}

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
  // The desktop sidebar and the phone drawer can both exist; each needs its own highlight.
  const pillId = `${useId()}-active`
  const settingsActive = pathname === '/settings' || pathname.startsWith('/settings/')

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' } })
    } finally {
      router.push('/login')
      router.refresh()
    }
  }

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      {/* Users who ask their device to reduce motion get no sliding or scaling. */}
      <MotionConfig reducedMotion="user">
        <LayoutGroup>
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
                    <NavItem
                      key={href}
                      href={href}
                      label={label}
                      Icon={Icon}
                      active={active}
                      collapsed={collapsed}
                      pillId={pillId}
                      onNavigate={onNavigate}
                    />
                  )
                })}
            </nav>

            {/* Settings and sign out */}
            <div className="sidebar-bottom mt-auto pt-4 border-t border-[var(--border)]">
              {!collapsed && <p className="nav-group-label">GENERAL</p>}
              <div className="space-y-1">
                {/* Every settings page lives behind this one entry; the pages share their own menu. */}
                <NavItem
                  href="/settings/user"
                  label="Settings"
                  Icon={Settings}
                  active={settingsActive}
                  collapsed={collapsed}
                  pillId={pillId}
                  onNavigate={onNavigate}
                />

                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="nav-item cursor-pointer text-left w-full text-rose-500 hover:text-rose-600 hover:bg-rose-50/50"
                  title="Log out"
                  aria-label={collapsed ? 'Log out' : undefined}
                >
                  <LogOut size={16} className="shrink-0" />
                  <NavLabel collapsed={collapsed}>Log out</NavLabel>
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
        </LayoutGroup>
      </MotionConfig>
    </LazyMotion>
  )
}
