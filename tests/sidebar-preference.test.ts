import { describe, expect, it } from 'vitest'
import { SIDEBAR_COOKIE, parseSidebarCollapsed, serializeSidebarCollapsed } from '@/lib/sidebar-preference'

describe('sidebar fold preference', () => {
  it('reads only the exact folded value as folded', () => {
    expect(parseSidebarCollapsed('1')).toBe(true)
    expect(parseSidebarCollapsed('0')).toBe(false)
    expect(parseSidebarCollapsed(undefined)).toBe(false)
    expect(parseSidebarCollapsed('true')).toBe(false)
    expect(parseSidebarCollapsed('')).toBe(false)
  })

  it('writes a year-long, site-wide, same-site cookie', () => {
    const cookie = serializeSidebarCollapsed(true, false)
    expect(cookie).toContain(`${SIDEBAR_COOKIE}=1`)
    expect(cookie).toContain('path=/')
    expect(cookie).toContain('max-age=31536000')
    expect(cookie).toContain('samesite=lax')
    expect(cookie).not.toContain('secure')
    expect(serializeSidebarCollapsed(false, true)).toContain(`${SIDEBAR_COOKIE}=0`)
  })

  it('marks the cookie secure on https', () => {
    expect(serializeSidebarCollapsed(true, true)).toContain('; secure')
  })

  it('round-trips through the parser', () => {
    for (const state of [true, false]) {
      const value = serializeSidebarCollapsed(state, false).split(';')[0].split('=')[1]
      expect(parseSidebarCollapsed(value)).toBe(state)
    }
  })
})
