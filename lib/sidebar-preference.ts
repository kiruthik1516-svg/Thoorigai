/**
 * The folded (icon rail) state of the sidebar is remembered in a cookie rather than localStorage so the server can
 * render the right width on the first paint, with no expanded-then-folded flash on reload.
 */
export const SIDEBAR_COOKIE = 'sidebar-collapsed'

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

/** True only for the exact value this module writes; anything else (missing, tampered) reads as expanded. */
export function parseSidebarCollapsed(value: string | undefined): boolean {
  return value === '1'
}

/** The `document.cookie` assignment string for the given state. */
export function serializeSidebarCollapsed(collapsed: boolean, secure: boolean): string {
  return `${SIDEBAR_COOKIE}=${collapsed ? '1' : '0'}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax${secure ? '; secure' : ''}`
}
