import { describe, expect, it } from 'vitest'
import { GOOGLE_SCOPES, missingScopes } from './scopes'

describe('missingScopes', () => {
  it('is empty when every API scope was allowed', () => {
    const granted = `openid https://www.googleapis.com/auth/userinfo.email ${GOOGLE_SCOPES.filter((s) => s.includes('/auth/')).join(' ')}`
    expect(missingScopes(granted)).toEqual([])
  })

  it('lists what was left unticked', () => {
    const missing = missingScopes('openid https://www.googleapis.com/auth/drive')
    expect(missing).toEqual([
      'https://www.googleapis.com/auth/forms.body',
      'https://www.googleapis.com/auth/forms.responses.readonly',
    ])
  })

  it('asks for everything when nothing came back', () => {
    expect(missingScopes('')).toHaveLength(3)
  })
})
