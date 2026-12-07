'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, Palette, X } from 'lucide-react'
import type { Role } from '@/lib/types'
import { useDialog } from '@/lib/hooks/useDialog'
import { useTheme } from '@/lib/ThemeContext'
import { isSettingsLinkActive, settingsGroups } from '../settings-nav'

const rowClass =
  'flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium transition-colors cursor-pointer'

/** The settings pages as a grouped list, plus the way into the theme panel. */
function SettingsNavList({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const pathname = usePathname()
  const { openSettings } = useTheme()
  const groups = settingsGroups(role)
  return (
    <nav aria-label="Settings" className="space-y-5">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-[var(--mute)]">{group.label}</p>
          <ul className="space-y-0.5">
            {group.links.map(({ label, href, Icon }) => {
              const active = isSettingsLinkActive(pathname, href)
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={`${rowClass} ${
                      active
                        ? 'bg-[var(--panel)] font-bold text-[var(--g1)]'
                        : 'text-[var(--mute)] hover:bg-[var(--panel)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Icon size={16} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </Link>
                </li>
              )
            })}
            {group.label === 'Personal' && (
              <li>
                {/* The header's theme button is hidden on phones; this is the way in from here. */}
                <button
                  type="button"
                  onClick={() => {
                    onNavigate?.()
                    openSettings()
                  }}
                  className={`${rowClass} text-[var(--mute)] hover:bg-[var(--panel)] hover:text-[var(--text)]`}
                >
                  <Palette size={16} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">Theme &amp; appearance</span>
                </button>
              </li>
            )}
          </ul>
        </div>
      ))}
    </nav>
  )
}

/**
 * Frame for every /settings page. From the xl breakpoint the settings menu sits beside the page; below it the
 * menu lives behind a hamburger button and slides in, so the page itself keeps the full width.
 */
export function SettingsShell({ role, children }: { role: Role; children: ReactNode }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const drawerRef = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDialog(open, close, drawerRef)

  // A page was chosen: close the drawer.
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  const current = settingsGroups(role)
    .flatMap((group) => group.links)
    .find((link) => isSettingsLinkActive(pathname, link.href))

  return (
    <div className="xl:grid xl:grid-cols-[14rem_minmax(0,1fr)] xl:gap-8">
      <aside className="hidden xl:block">
        <div className="sticky top-2">
          <SettingsNavList role={role} />
        </div>
      </aside>

      <div className="min-w-0">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="mb-4 inline-flex min-h-11 items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--text)] shadow-xs cursor-pointer xl:hidden"
        >
          <Menu size={16} aria-hidden="true" />
          <span>Settings menu</span>
          {current && <span className="font-medium text-[var(--mute)]">· {current.label}</span>}
        </button>
        {children}
      </div>

      {open && (
        <div
          ref={drawerRef}
          className="mobile-drawer fixed inset-0 z-50 flex xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Settings menu"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm animate-in fade-in"
            onClick={close}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] animate-in flex-col border-r border-[var(--border)] bg-[var(--shell)] shadow-2xl duration-200 slide-in-from-left">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 pb-2 pt-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[var(--mute)]">Settings</span>
              <button
                type="button"
                onClick={close}
                className="touch-target grid place-items-center rounded-lg text-[var(--mute)] transition-colors hover:text-[var(--text)] cursor-pointer"
                aria-label="Close settings menu"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <SettingsNavList role={role} onNavigate={close} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
