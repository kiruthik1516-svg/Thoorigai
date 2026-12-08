'use client'

import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { AnimatePresence, LayoutGroup, LazyMotion, MotionConfig, type Variants } from 'motion/react'
import * as m from 'motion/react-m'
import { ChevronRight, LogOut, type LucideIcon } from 'lucide-react'
import { brand } from '@/lib/brand'
import type { Role } from '@/lib/types'
import { activeEntryKey, navEntries, type NavEntry } from './sidebar-nav'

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

/** A group's pages unfold from the top, arriving one after another. */
const SUBMENU_VARIANTS: Variants = {
  closed: {
    opacity: 0,
    clipPath: 'inset(0 0 100% 0 round 8px)',
    transition: { duration: 0.14, ease: EASE_OUT, staggerChildren: 0.025, staggerDirection: -1 },
  },
  open: {
    opacity: 1,
    clipPath: 'inset(0 0 0% 0 round 8px)',
    transition: { duration: 0.2, ease: EASE_OUT, delayChildren: 0.035, staggerChildren: 0.04 },
  },
}

const SUBMENU_ITEM_VARIANTS: Variants = {
  closed: { opacity: 0, y: -6, filter: 'blur(3px)' },
  open: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.18, ease: EASE_OUT } },
}

/**
 * A main entry with several pages. The pages fold open beneath it; the highlight rests on the entry while it is
 * folded and glides down to the current page while it is open. From the icon rail, pressing it first unfolds the
 * rail, because 68px has no room for the pages.
 */
function NavGroup({
  entry,
  open,
  collapsed,
  pillId,
  pathname,
  onToggle,
  onNavigate,
}: {
  entry: NavEntry
  open: boolean
  collapsed: boolean
  pillId: string
  pathname: string
  onToggle: () => void
  onNavigate?: () => void
}) {
  const listId = useId()
  const { Icon } = entry
  const active = entry.children.some((child) => child.isActive(pathname))
  const expanded = open && !collapsed

  return (
    <div>
      <m.button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-label={collapsed ? entry.label : undefined}
        className={`nav-item cursor-pointer${active ? ' active' : ''}`}
        title={entry.label}
        whileTap={{ scale: 0.98 }}
      >
        {active && !expanded && (
          <m.span layoutId={pillId} transition={PILL_SPRING} className="nav-pill" aria-hidden="true" />
        )}
        <Icon size={16} className="shrink-0" />
        <NavLabel collapsed={collapsed}>{entry.label}</NavLabel>
        <m.span
          aria-hidden="true"
          initial={false}
          animate={{ rotate: expanded ? 90 : 0, opacity: collapsed ? 0 : 1, width: collapsed ? 0 : 16 }}
          transition={LABEL_FADE}
          className="nav-chevron"
        >
          <ChevronRight size={14} />
        </m.span>
      </m.button>

      <AnimatePresence initial={false}>
        {expanded && (
          <m.ul
            id={listId}
            key={`${entry.key}-pages`}
            variants={SUBMENU_VARIANTS}
            initial="closed"
            animate="open"
            exit="closed"
            className="sub-nav"
            aria-label={entry.label}
          >
            {entry.children.map((child) => {
              const current = child.isActive(pathname)
              return (
                <m.li key={child.href} variants={SUBMENU_ITEM_VARIANTS} className="sub-nav-li">
                  <MotionLink
                    href={child.href}
                    onClick={onNavigate}
                    aria-current={current ? 'page' : undefined}
                    className={`sub-item${current ? ' active' : ''}`}
                    whileTap={{ scale: 0.98 }}
                  >
                    {current && (
                      <m.span layoutId={pillId} transition={PILL_SPRING} className="nav-pill" aria-hidden="true" />
                    )}
                    <child.Icon size={14} className="shrink-0" />
                    <span className="truncate">{child.label}</span>
                  </MotionLink>
                </m.li>
              )
            })}
          </m.ul>
        )}
      </AnimatePresence>
    </div>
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
  /** Asks the shell to unfold the icon rail (opening a group needs the room). */
  onRequestExpand?: () => void
}) {
  const pathname = usePathname()
  const router = useRouter()
  // The desktop sidebar and the phone drawer can both exist; each needs its own highlight.
  const pillId = `${useId()}-active`
  const entries = useMemo(() => navEntries(role), [role])
  const currentKey = activeEntryKey(entries, pathname)
  // One group is open at a time, and it is the one holding the page you are on.
  const [openKey, setOpenKey] = useState<string | null>(currentKey)

  useEffect(() => {
    if (currentKey) setOpenKey(currentKey)
  }, [currentKey])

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
              {entries.map((entry) => {
                // A group with a single page is just that page.
                if (entry.children.length === 1) {
                  const [only] = entry.children
                  return (
                    <NavItem
                      key={entry.key}
                      href={only.href}
                      label={only.label}
                      Icon={only.Icon}
                      active={only.isActive(pathname)}
                      collapsed={collapsed}
                      pillId={pillId}
                      onNavigate={onNavigate}
                    />
                  )
                }
                return (
                  <NavGroup
                    key={entry.key}
                    entry={entry}
                    open={openKey === entry.key}
                    collapsed={collapsed}
                    pillId={pillId}
                    pathname={pathname}
                    onNavigate={onNavigate}
                    onToggle={() => {
                      if (collapsed) {
                        onRequestExpand?.()
                        setOpenKey(entry.key)
                      } else {
                        setOpenKey((current) => (current === entry.key ? null : entry.key))
                      }
                    }}
                  />
                )
              })}
            </nav>

            {/* Sign out and who is signed in */}
            <div className="sidebar-bottom mt-auto pt-4 border-t border-[var(--border)]">
              <div className="space-y-1">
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
