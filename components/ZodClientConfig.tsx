'use client'

import { config } from 'zod'

// zod compiles validators with `new Function` when it can. The sign-in and dashboard pages forbid eval (CSP), so the
// probe is blocked: harmless, but browsers log it and it shows up as a CSP violation. Browsers skip the probe here.
// Server rendering keeps the faster compiled validators.
if (typeof window !== 'undefined') config({ jitless: true })

export function ZodClientConfig() {
  return null
}
