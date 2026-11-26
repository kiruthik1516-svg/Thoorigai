// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { RecoveryLinkRedirect } from '@/components/auth/RecoveryLinkRedirect'

const replace = vi.fn()

function openAt(path: string) {
  window.history.replaceState(null, '', path)
}

beforeEach(() => {
  replace.mockClear()
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      get pathname() {
        return new URL(window.document.URL).pathname
      },
      get hash() {
        return new URL(window.document.URL).hash
      },
      replace,
    },
  })
})
afterEach(cleanup)

describe('RecoveryLinkRedirect', () => {
  it('forwards a recovery link that landed anywhere else to the reset form, keeping the session', () => {
    openAt('/login#access_token=a&refresh_token=b&type=recovery')
    render(<RecoveryLinkRedirect />)
    expect(replace).toHaveBeenCalledWith('/reset-password#access_token=a&refresh_token=b&type=recovery')
  })

  it('leaves the reset page alone', () => {
    openAt('/reset-password#access_token=a&refresh_token=b&type=recovery')
    render(<RecoveryLinkRedirect />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('ignores other sign-in links and plain pages', () => {
    openAt('/login#access_token=a&refresh_token=b&type=invite')
    render(<RecoveryLinkRedirect />)
    openAt('/students')
    render(<RecoveryLinkRedirect />)
    expect(replace).not.toHaveBeenCalled()
  })
})
