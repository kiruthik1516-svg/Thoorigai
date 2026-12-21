import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '@/lib/types'
import { can, type Action, type Resource } from '@/lib/auth/permissions'

const state = vi.hoisted(() => ({ role: 'admin' as Role }))

class Redirected extends Error {}

vi.mock('@/lib/auth/current-profile', () => ({
  // The real guard sends anyone without the permission to the "no access" page.
  requirePermission: async (resource: Resource, action: Action) => {
    if (!can(state.role, resource, action)) throw new Redirected(`/no-access?section=${resource}&action=${action}`)
    return { role: state.role }
  },
}))
vi.mock('@/modules/settings/components/SignatureApprovals', () => ({ SignatureApprovals: () => null }))
vi.mock('@/modules/settings/components/NamedSignatures', () => ({ NamedSignatures: () => null }))

const { default: SignaturesSettingsPage } = await import('@/app/(dashboard)/settings/signatures/page')

describe('Settings > Signatures page', () => {
  beforeEach(() => {
    state.role = 'admin'
  })

  it('opens for an admin', async () => {
    await expect(SignaturesSettingsPage()).resolves.toBeTruthy()
  })

  it.each(['moderator', 'staff', 'pending'] as const)('turns a %s away to the no-access page', async (role) => {
    state.role = role
    await expect(SignaturesSettingsPage()).rejects.toThrow('/no-access?section=signatures&action=manage')
  })
})
