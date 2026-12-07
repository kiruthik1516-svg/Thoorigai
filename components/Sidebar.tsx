'use client'

import { useEffect, useId, useState, type ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { AnimatePresence, LayoutGroup, LazyMotion, MotionConfig, type Variants } from 'motion/react'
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
  ChevronUp,
  LogOut,
  NotebookPen,
  type LucideIcon,
} from 'lucide-react'
import { brand } from '@/lib/brand'
import { can, type Resource } from '@/lib/auth/permissions'
import type { Role } from '@/lib/types'
import { isSettingsLinkActive, settingsGroups } from '@/modules/settings/settings-nav'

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

const EASE_OUT = [0.22, 1, 0.36, 1] as const

/** The panel grows upward out of the Settings row; its pages arrive bottom-first, nearest the row. */
const PANEL_VARIANTS: Variants = {
  closed: {
    opacity: 0,
    y: 10,
    scale: 0.96,
    transition: { duration: 0.14, ease: EASE_OUT, staggerChildren: 0.02 },
  },
  open: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.22, ease: EASE_OUT, delayChildren: 0.03, staggerChildren: 0.035, staggerDirection: -1 },
  },
}

const PANEL_ITEM_VARIANTS: Variants = {
  closed: { opacity: 0, y: 6 },
  open: { opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT } },
}

/**
 * "Settings" opens a panel above its row (the row sits at the bottom of the sidebar, so there is no room below).
 * The panel covers menu items, so it has its own surface and the rest of the sidebar dims behind it. It closes on
 * an outside click, Escape, or choosing a page. Opened from the icon rail it first unfolds the rail: 68px is too
 * narrow to hold the pages.
 */
function SettingsGroup({
  role,
  active,
  collapsed,
  pillId,
  pathname,
  onNavigate,
  onRequestExpand,
}: {
  role: Role
  active: boolean
  collapsed: boolean
  pillId: string
  pathname: string
  onNavigate?: () => void
  onRequestExpand?: () => void
}) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const links = settingsGroups(role).flatMap((group) => group.links)
  const expanded = open && !collapsed

  // Any navigation, by any route, puts the panel away.
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!expanded) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [expanded])

  return (
    <>
      <AnimatePresence initial={false}>
        {expanded && (
          <m.div
            key="settings-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setOpen(false)}
            className="sub-overlay"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <div className="settings-group">
        <AnimatePresence initial={false}>
          {expanded && (
            <m.ul
              id={listId}
              key="settings-pages"
              variants={PANEL_VARIANTS}
              initial="closed"
              animate="open"
              exit="closed"
              className="settings-panel"
              aria-label="Settings pages"
            >
              {links.map(({ label, href, Icon }) => {
                const current = isSettingsLinkActive(pathname, href)
                return (
                  <m.li key={href} variants={PANEL_ITEM_VARIANTS} className="sub-nav-li">
                    <MotionLink
                      href={href}
                      onClick={onNavigate}
                      aria-current={current ? 'page' : undefined}
                      className={`sub-item${current ? ' active' : ''}`}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Icon size={14} className="shrink-0" />
                      <span className="truncate">{label}</span>
                    </MotionLink>
                  </m.li>
                )
              })}
            </m.ul>
          )}
        </AnimatePresence>

        <m.button
          type="button"
          onClick={() => {
            if (collapsed) {
              onRequestExpand?.()
              setOpen(true)
            } else {
              setOpen((value) => !value)
            }
          }}
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-label={collapsed ? 'Settings' : undefined}
          className={`nav-item cursor-pointer${active ? ' active' : ''}`}
          title="Settings"
          whileTap={{ scale: 0.98 }}
        >
          {active && <m.span layoutId={pillId} transition={PILL_SPRING} className="nav-pill" aria-hidden="true" />}
          <Settings size={16} className="shrink-0" />
          <NavLabel collapsed={collapsed}>Settings</NavLabel>
          <m.span
            aria-hidden="true"
            initial={false}
            animate={{ rotate: expanded ? 180 : 0, opacity: collapsed ? 0 : 1, width: collapsed ? 0 : 16 }}
            transition={LABEL_FADE}
            className="nav-chevron"
          >
            <ChevronUp size={14} />
          </m.span>
        </m.button>
      </div>
    </>
  )
}

export function Sidebar({
  role,
  collapsed = false,
  onNavigate,
  onRequestExpand,
}: {
  role: Role
  collapsed?: boolean
  onNavigate?: () => void
  /** Asks the shell to unfold the icon rail (opening Settings needs the room). */
  onRequestExpand?: () => void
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
                <SettingsGroup
                  role={role}
                  active={settingsActive}
                  collapsed={collapsed}
                  pillId={pillId}
                  pathname={pathname}
                  onNavigate={onNavigate}
                  onRequestExpand={onRequestExpand}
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
