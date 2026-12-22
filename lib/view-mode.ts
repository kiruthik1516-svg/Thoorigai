/**
 * Table / cards choice for a list, remembered in a cookie (not localStorage) so the server renders the saved
 * layout on the first paint, with no flash when going back and forth or reloading.
 */
export type ViewMode = 'table' | 'grid'

/** Cookie names, one per list that remembers its view. */
export const MATERIALS_VIEW_COOKIE = 'materials-view'
export const RECORD_PAYMENT_VIEW_COOKIE = 'record-payment-view'

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

/** Only the exact values this module writes count; anything else means "no choice yet". */
export function parseViewMode(value: string | undefined): ViewMode | null {
  return value === 'table' || value === 'grid' ? value : null
}

/** The `document.cookie` assignment string for a list's chosen view. */
export function serializeViewMode(cookieName: string, view: ViewMode, secure: boolean): string {
  return `${cookieName}=${view}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax${secure ? '; secure' : ''}`
}
