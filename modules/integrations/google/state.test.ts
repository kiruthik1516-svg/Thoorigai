import { describe, expect, it } from 'vitest'
import { encodeOAuthCookie, OAUTH_MAX_AGE_SECONDS, readOAuthCookie } from './state'

const request = { state: 'abc123', verifier: 'verifier-xyz' }

describe('OAuth state cookie', () => {
  it('returns the verifier when the state matches', () => {
    const cookie = encodeOAuthCookie(request, 1_000)
    expect(readOAuthCookie(cookie, 'abc123', 2_000)).toEqual({ verifier: 'verifier-xyz' })
  })

  it('refuses a different state, a missing cookie and a missing state', () => {
    const cookie = encodeOAuthCookie(request, 1_000)
    expect(readOAuthCookie(cookie, 'other!', 2_000)).toBeNull()
    expect(readOAuthCookie(cookie, 'abc12', 2_000)).toBeNull()
    expect(readOAuthCookie(undefined, 'abc123')).toBeNull()
    expect(readOAuthCookie(cookie, null)).toBeNull()
  })

  it('refuses an expired cookie', () => {
    const cookie = encodeOAuthCookie(request, 1_000)
    expect(readOAuthCookie(cookie, 'abc123', 1_000 + OAUTH_MAX_AGE_SECONDS * 1000 + 1)).toBeNull()
  })

  it('refuses garbage', () => {
    expect(readOAuthCookie('not-base64-json', 'abc123')).toBeNull()
    expect(readOAuthCookie(Buffer.from('{"state":1}').toString('base64url'), 'abc123')).toBeNull()
  })
})
