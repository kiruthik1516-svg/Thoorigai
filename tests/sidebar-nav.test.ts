import { describe, expect, it } from 'vitest'
import { activeEntryKey, navEntries } from '@/components/sidebar-nav'

const labels = (role: 'admin' | 'moderator' | 'staff') =>
  navEntries(role).map((entry) => [entry.label, entry.children.map((child) => child.label)] as const)

describe('navEntries', () => {
  it('shows an admin six main entries holding every page', () => {
    const entries = navEntries('admin')
    expect(entries.map((entry) => entry.label)).toEqual([
      'Dashboard',
      'Students',
      'Courses',
      'Finance',
      'Team',
      'Settings',
    ])
    expect(entries.flatMap((entry) => entry.children)).toHaveLength(20)
  })

  it('lists each page once', () => {
    const hrefs = navEntries('admin').flatMap((entry) => entry.children.map((child) => child.href))
    expect(new Set(hrefs).size).toBe(hrefs.length)
  })

  it('only holds pages the role may open, and drops entries left empty', () => {
    for (const role of ['moderator', 'staff'] as const) {
      for (const [, pages] of labels(role)) expect(pages.length).toBeGreaterThan(0)
    }
    const staff = navEntries('staff').flatMap((entry) => entry.children.map((child) => child.href))
    expect(staff).toContain('/settings/user')
    expect(staff).not.toContain('/invoices')
    expect(staff).not.toContain('/settings/users')
    expect(staff).not.toContain('/audit-log')
  })

  it('gives staff a Team group of Daily updates and the Calendar, and no Audit Log', () => {
    const team = navEntries('staff').find((entry) => entry.key === 'team')
    expect(team?.children.map((child) => child.label)).toEqual(['Daily updates', 'Calendar'])
  })
})

describe('activeEntryKey', () => {
  const entries = navEntries('admin')

  it('finds the entry holding the current page, including pages below it', () => {
    expect(activeEntryKey(entries, '/students/abc')).toBe('students')
    expect(activeEntryKey(entries, '/invoices')).toBe('finance')
    expect(activeEntryKey(entries, '/settings/gst')).toBe('settings')
    expect(activeEntryKey(entries, '/')).toBe('dashboard')
  })

  it('sends a course materials page to Course materials, not Courses', () => {
    const key = activeEntryKey(entries, '/courses/c1/materials')
    expect(key).toBe('courses')
    const courses = entries.find((entry) => entry.key === 'courses')!
    const active = courses.children.filter((child) => child.isActive('/courses/c1/materials')).map((c) => c.label)
    expect(active).toEqual(['Course materials'])
  })

  it('is null for an unknown page', () => {
    expect(activeEntryKey(entries, '/nowhere')).toBeNull()
  })
})
