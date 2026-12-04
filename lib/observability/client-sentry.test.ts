// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sdk = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  withScope: vi.fn(),
  tags: {} as Record<string, string>,
}))
vi.mock('@sentry/nextjs', () => ({
  init: sdk.init,
  captureException: sdk.captureException,
  withScope: (callback: (scope: { setTag: (key: string, value: string) => void }) => void) => {
    sdk.withScope()
    callback({ setTag: (key, value) => (sdk.tags[key] = value) })
  },
}))

/** A fresh copy of the module, so each test starts with Sentry not loaded. */
const freshModule = async () => {
  vi.resetModules()
  return import('./client-sentry')
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const throwUncaught = (error: Error) => window.dispatchEvent(new ErrorEvent('error', { error, message: error.message }))

describe('client Sentry loading', () => {
  beforeEach(() => {
    sdk.init.mockClear()
    sdk.captureException.mockClear()
    sdk.withScope.mockClear()
    sdk.tags = {}
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    window.history.replaceState(null, '', '/')
  })

  it('loads once, with personal data collection off, however often it is asked for', async () => {
    const { loadSentry } = await freshModule()
    await Promise.all([loadSentry(), loadSentry()])
    expect(sdk.init).toHaveBeenCalledTimes(1)
    expect(sdk.init.mock.calls[0][0]).toMatchObject({
      dataCollection: { userInfo: false, cookies: false, httpHeaders: false },
      beforeSend: expect.any(Function),
    })
  })

  it('on a public credential page, does not load until an error happens, then sends that error', async () => {
    window.history.replaceState(null, '', '/verify/SomeCode123')
    const { startSentryAfterLoad } = await freshModule()
    startSentryAfterLoad()
    window.dispatchEvent(new Event('load'))
    await flush()
    expect(sdk.init).not.toHaveBeenCalled()

    const error = new Error('boom')
    throwUncaught(error)
    await vi.waitFor(() => expect(sdk.init).toHaveBeenCalledTimes(1))
    expect(sdk.captureException).toHaveBeenCalledWith(error)
  })

  it('elsewhere, loads when the browser is idle after the page has loaded', async () => {
    const idle = vi.fn((callback: () => void) => callback())
    vi.stubGlobal('requestIdleCallback', idle)
    const { startSentryAfterLoad } = await freshModule()
    startSentryAfterLoad()
    // jsdom has finished loading, so the idle callback is scheduled straight away.
    await vi.waitFor(() => expect(sdk.init).toHaveBeenCalledTimes(1))
    expect(idle).toHaveBeenCalledTimes(1)
  })

  it('keeps errors from before Sentry started and sends them when it does', async () => {
    vi.stubGlobal('requestIdleCallback', undefined)
    vi.useFakeTimers()
    try {
      const { startSentryAfterLoad } = await freshModule()
      startSentryAfterLoad()
      const early = new Error('before start')
      throwUncaught(early)
      window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: 'rejected' }))
      expect(sdk.init).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1000)
    } finally {
      vi.useRealTimers()
    }
    await vi.waitFor(() => expect(sdk.captureException).toHaveBeenCalledWith(expect.any(Error)))
    expect(sdk.captureException).toHaveBeenCalledWith('rejected')
  })

  it('reports an error boundary error with its tags, loading Sentry first', async () => {
    const { reportClientError } = await freshModule()
    const error = new Error('render failed')
    reportClientError(error, (scope) => scope.setTag('route', '/verify'))
    await vi.waitFor(() => expect(sdk.captureException).toHaveBeenCalledWith(error))
    expect(sdk.init).toHaveBeenCalledTimes(1)
    expect(sdk.tags).toEqual({ route: '/verify' })
  })
})
