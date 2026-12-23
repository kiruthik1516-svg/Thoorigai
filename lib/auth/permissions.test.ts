import { describe, expect, it } from 'vitest'
import { assignableRoles, can, canManageAccount, permissions, rolesFor } from './permissions'
import { requireRole } from './requireRole'

describe('permissions matrix', () => {
  it('allows declared resource actions and denies missing actions', () => {
    expect(can('admin', 'audit', 'delete')).toBe(true)
    expect(can('staff', 'courses', 'create')).toBe(false)
    expect(can('staff', 'students', 'read')).toBe(true)
    expect(can(undefined, 'students', 'read')).toBe(false)
    expect(can('pending', 'students', 'read')).toBe(false)
  })

  it('derives route role sets from the same matrix used by the UI', () => {
    expect(rolesFor('courses', 'read')).toEqual(['admin', 'moderator'])
    expect(rolesFor('courses', 'delete')).toEqual(['admin'])
    expect(Object.keys(permissions)).toEqual(['admin', 'moderator', 'staff', 'pending'])
  })

  it('requires authentication and enforces route roles', () => {
    expect(() => requireRole(undefined, ['admin'])).toThrowError('Authentication is required.')
    expect(() => requireRole('staff', ['admin'])).toThrowError('You are not allowed')
    expect(() => requireRole('admin', ['admin'])).not.toThrow()
  })
})

// The access plan decided on 2026-12-04. The database enforces the same rules
// (supabase/tests/role_hierarchy.test.sql).
describe('moderators', () => {
  it.each([
    ['students', 'read'],
    ['students', 'create'],
    ['students', 'update'],
    ['payments', 'read'],
    ['payments', 'create'],
    ['courses', 'create'],
    ['courses', 'update'],
    ['certificates', 'create'],
    ['attendance', 'update'],
    ['assessments', 'grade'],
    ['materials', 'delete'],
    ['reports', 'export'],
    ['gst', 'read'],
    ['users', 'read'],
    ['users', 'create'],
    ['users', 'update'],
    ['catalog', 'update'],
  ] as const)('can %s: %s', (resource, action) => {
    expect(can('moderator', resource, action)).toBe(true)
  })

  it.each([
    ['students', 'delete'],
    // Cancelling a payment and changing a fee.
    ['payments', 'update'],
    ['courses', 'delete'],
    // Revoking a certificate.
    ['certificates', 'update'],
    ['audit', 'read'],
    ['gst', 'update'],
    ['brand', 'update'],
    // Approving team signatures and choosing the documents they appear on.
    ['signatures', 'manage'],
    // Permanently removing a user.
    ['users', 'delete'],
  ] as const)('cannot %s: %s (admin only)', (resource, action) => {
    expect(can('moderator', resource, action)).toBe(false)
    expect(can('admin', resource, action)).toBe(true)
  })
})

describe('signatures', () => {
  it('are managed by admins only, never by staff or pending accounts', () => {
    expect(rolesFor('signatures', 'manage')).toEqual(['admin'])
    expect(can('staff', 'signatures', 'manage')).toBe(false)
    expect(can('pending', 'signatures', 'manage')).toBe(false)
  })
})

describe('calendar', () => {
  it('is read by the whole team and changed by admins and moderators only', () => {
    expect(rolesFor('calendar', 'read')).toEqual(['admin', 'moderator', 'staff'])
    expect(rolesFor('calendar', 'create')).toEqual(['admin', 'moderator'])
    expect(rolesFor('calendar', 'update')).toEqual(['admin', 'moderator'])
    expect(rolesFor('calendar', 'delete')).toEqual(['admin', 'moderator'])
    expect(can('pending', 'calendar', 'read')).toBe(false)
  })
})

describe('managing accounts', () => {
  it('lets admins give and manage every role', () => {
    expect(assignableRoles('admin')).toEqual(['admin', 'moderator', 'staff', 'pending'])
    expect(canManageAccount('admin', 'admin')).toBe(true)
    expect(canManageAccount('admin', 'moderator')).toBe(true)
  })

  it('limits moderators to staff and pending accounts', () => {
    expect(assignableRoles('moderator')).toEqual(['staff', 'pending'])
    expect(canManageAccount('moderator', 'staff')).toBe(true)
    expect(canManageAccount('moderator', 'pending')).toBe(true)
    expect(canManageAccount('moderator', 'moderator')).toBe(false)
    expect(canManageAccount('moderator', 'admin')).toBe(false)
  })

  it('gives staff and pending accounts no account management', () => {
    expect(assignableRoles('staff')).toEqual([])
    expect(assignableRoles('pending')).toEqual([])
    expect(canManageAccount('staff', 'pending')).toBe(false)
    expect(canManageAccount(undefined, 'staff')).toBe(false)
  })
})
