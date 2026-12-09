import { describe, expect, it } from 'vitest'
import { can, rolesFor } from '@/lib/auth/permissions'

describe('integrations permission', () => {
  it('belongs to admins alone', () => {
    expect(rolesFor('integrations', 'manage')).toEqual(['admin'])
    for (const role of ['moderator', 'staff', 'pending'] as const) {
      expect(can(role, 'integrations', 'manage')).toBe(false)
    }
  })
})
