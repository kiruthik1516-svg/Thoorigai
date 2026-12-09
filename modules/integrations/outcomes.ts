/** What the settings page says after a Google sign-in attempt (`?google=<outcome>`). */
export type GoogleOutcome = { tone: 'success' | 'error'; message: string }

const OUTCOMES: Record<string, GoogleOutcome> = {
  connected: { tone: 'success', message: 'Google account connected.' },
  denied: { tone: 'error', message: 'Google sign-in was cancelled. Nothing was changed.' },
  expired: { tone: 'error', message: 'That sign-in link expired. Start again with Connect.' },
  no_refresh: {
    tone: 'error',
    message:
      'Google did not give long-term access. Remove this app from your Google account’s third-party access list, then connect again.',
  },
  missing_scopes: {
    tone: 'error',
    message: 'Some access was left unticked on the Google screen. Connect again and allow every item.',
  },
  not_configured: { tone: 'error', message: 'Google sign-in is not set up on the server yet. See the steps below.' },
  forbidden: { tone: 'error', message: 'Only admins can connect the Google account.' },
  failed: { tone: 'error', message: 'Connecting to Google failed. Try again, and check the server log if it repeats.' },
}

export function googleOutcome(value: string | string[] | undefined): GoogleOutcome | null {
  const key = Array.isArray(value) ? value[0] : value
  return key ? (OUTCOMES[key] ?? null) : null
}

/** 1.5 GB, 320 MB. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}
