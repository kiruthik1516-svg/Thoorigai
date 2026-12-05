import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '@/lib/types'
import { can, rolesFor, type Action, type Resource } from '@/lib/auth/permissions'

const state = vi.hoisted(() => ({ role: 'admin' as Role }))

class Redirected extends Error {}

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found')
  },
}))
vi.mock('@/lib/auth/current-profile', () => ({
  // The real guard sends anyone without the permission to the "no access" page.
  requirePermission: async (resource: Resource, action: Action) => {
    if (!can(state.role, resource, action)) throw new Redirected(`/no-access?section=${resource}&action=${action}`)
    return { role: state.role }
  },
}))
vi.mock('@/modules/students/service', () => ({
  getStudentDetail: async () => ({ student: { registerId: 7 } }),
}))
vi.mock('@/modules/certificates/components/CertificatePrintDynamic', () => ({
  CertificatePrintDynamic: () => null,
}))

const { default: NewCertificatePage } = await import('@/app/(dashboard)/students/[registerId]/certificate/page')
const open = () => NewCertificatePage({ params: Promise.resolve({ registerId: '7' }) } as never)

describe('issue certificate page', () => {
  beforeEach(() => {
    state.role = 'admin'
  })

  it('opens for everyone the certificates API lets issue one (admins and moderators)', async () => {
    expect(rolesFor('certificates', 'create')).toEqual(['admin', 'moderator'])
    for (const role of rolesFor('certificates', 'create')) {
      state.role = role
      await expect(open()).resolves.toBeTruthy()
    }
  })

  it('sends staff back to the dashboard', async () => {
    state.role = 'staff'
    await expect(open()).rejects.toBeInstanceOf(Redirected)
  })
})
