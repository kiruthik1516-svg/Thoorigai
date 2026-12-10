/** A production build driven by Playwright against a local Supabase: some protections are switched off for it. */
export function isLocalPlaywrightRun() {
  try {
    const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname
    return process.env.PLAYWRIGHT_TEST === '1' && ['127.0.0.1', 'localhost', '::1'].includes(host)
  } catch {
    return false
  }
}
