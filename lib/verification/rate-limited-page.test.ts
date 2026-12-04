import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  clientEnv: { NEXT_PUBLIC_APP_URL: 'https://app.test', NEXT_PUBLIC_VERIFY_BASE_URL: 'https://verify.test' },
}))

import { rateLimitedPageHtml } from './rate-limited-page'

describe('rateLimitedPageHtml', () => {
  it('is a complete, unindexed page that says how long to wait', () => {
    const html = rateLimitedPageHtml(42)
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<meta name="robots" content="noindex, nofollow">')
    expect(html).toContain('<h1')
    expect(html).toContain('Try again in 42 seconds')
    expect(html).toContain('says nothing about whether a credential is valid')
  })

  it('rounds the wait up and says "a minute" for a minute or more', () => {
    expect(rateLimitedPageHtml(0.2)).toContain('Try again in 1 second.')
    expect(rateLimitedPageHtml(60)).toContain('Try again in a minute')
    expect(rateLimitedPageHtml(300)).toContain('Try again in a minute')
  })

  it('runs no scripts and uses no <style> element (the CSP would block one without a nonce)', () => {
    const html = rateLimitedPageHtml(30)
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/<style/i)
  })
})
