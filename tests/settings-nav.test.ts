import { describe, expect, it } from 'vitest'
import { isSettingsLinkActive, settingsGroups } from '@/modules/settings/settings-nav'
import type { Role } from '@/lib/types'

const hrefs = (role: Role) => settingsGroups(role).flatMap((g) => g.links.map((l) => l.href))

describe('settingsGroups', () => {
  it('every role can open its own user settings', () => {
    for (const role of ['admin', 'moderator', 'staff'] as Role[]) {
      expect(hrefs(role)).toContain('/settings/user')
    }
  })

  it('only offers pages the role is allowed to open', () => {
    const all = [
      '/settings/user',
      '/settings/brand',
      '/settings/gst',
      '/settings/users',
      '/settings/trainers',
      '/settings/signatures',
      '/settings/course-categories',
      '/settings/skills',
    ]
    expect(hrefs('admin').sort()).toEqual(all.sort())
    expect(hrefs('staff')).not.toContain('/settings/users')
    expect(hrefs('staff')).not.toContain('/settings/brand')
  })

  it('offers the Signatures page to admins only', () => {
    expect(hrefs('admin')).toContain('/settings/signatures')
    expect(hrefs('moderator')).not.toContain('/settings/signatures')
    expect(hrefs('staff')).not.toContain('/settings/signatures')
  })

  it('leaves out groups with no pages', () => {
    for (const role of ['admin', 'moderator', 'staff'] as Role[]) {
      for (const group of settingsGroups(role)) expect(group.links.length).toBeGreaterThan(0)
    }
  })

  it('lists each page once', () => {
    const list = hrefs('admin')
    expect(new Set(list).size).toBe(list.length)
  })
})

describe('isSettingsLinkActive', () => {
  it('matches the page and pages below it, not look-alike prefixes', () => {
    expect(isSettingsLinkActive('/settings/users', '/settings/users')).toBe(true)
    expect(isSettingsLinkActive('/settings/users/abc', '/settings/users')).toBe(true)
    expect(isSettingsLinkActive('/settings/user', '/settings/users')).toBe(false)
    expect(isSettingsLinkActive('/settings/users', '/settings/user')).toBe(false)
  })
})
