import { describe, expect, it } from 'vitest'
import { MANAGER_SESSION_MAX_AGE_SECONDS, authenticatedAt, isManagerSessionExpired } from './session-age'

const now = 1_800_000_000
const old = now - MANAGER_SESSION_MAX_AGE_SECONDS - 1
const fresh = now - 60

describe('admin and moderator session age (F-27)', () => {
  it('reads the latest sign-in time from amr', () => {
    expect(
      authenticatedAt({
        amr: [
          { method: 'password', timestamp: 100 },
          { method: 'otp', timestamp: 200 },
        ],
      }),
    ).toBe(200)
    expect(authenticatedAt({})).toBeNull()
  })

  it.each(['admin', 'moderator'])('expires %s sessions older than 12 hours', (role) => {
    expect(isManagerSessionExpired({ app_metadata: { role }, amr: [{ timestamp: old }] }, now)).toBe(true)
    expect(isManagerSessionExpired({ app_metadata: { role }, amr: [{ timestamp: fresh }] }, now)).toBe(false)
  })

  it('leaves staff and pending sessions and tokens without amr alone', () => {
    const veryOld = now - MANAGER_SESSION_MAX_AGE_SECONDS * 3
    expect(isManagerSessionExpired({ app_metadata: { role: 'staff' }, amr: [{ timestamp: veryOld }] }, now)).toBe(false)
    expect(isManagerSessionExpired({ app_metadata: { role: 'pending' }, amr: [{ timestamp: veryOld }] }, now)).toBe(
      false,
    )
    expect(isManagerSessionExpired({ app_metadata: { role: 'moderator' } }, now)).toBe(false)
  })
})
