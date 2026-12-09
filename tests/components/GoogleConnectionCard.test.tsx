// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { GoogleConnectionCard } from '@/modules/integrations/components/GoogleConnectionCard'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }))

afterEach(() => {
  cleanup()
  refresh.mockClear()
  vi.unstubAllGlobals()
})

const connection = {
  accountEmail: 'master@example.com',
  scopes: [],
  status: 'connected' as const,
  lastError: null,
  lastCheckedAt: null,
  connectedAt: '2026-12-01T10:00:00Z',
}
const base = { configured: true, redirectUri: 'https://app.test/api/integrations/google/callback', outcome: null }

describe('GoogleConnectionCard', () => {
  it('shows the setup steps and the redirect URI until the server is configured', () => {
    render(<GoogleConnectionCard {...base} connection={null} configured={false} />)
    expect(screen.getByText('Set up Google sign-in')).toBeInTheDocument()
    expect(screen.getByText(base.redirectUri)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Connect Google account/ })).toBeNull()
  })

  it('offers Connect when configured but not connected', () => {
    render(<GoogleConnectionCard {...base} connection={null} />)
    expect(screen.getByRole('link', { name: /Connect Google account/ })).toHaveAttribute(
      'href',
      '/api/integrations/google/connect',
    )
  })

  it('shows the connected account and the outcome message', () => {
    render(
      <GoogleConnectionCard
        {...base}
        connection={connection}
        outcome={{ tone: 'success', message: 'Google account connected.' }}
      />,
    )
    expect(screen.getByText('master@example.com')).toBeInTheDocument()
    expect(screen.getAllByText('Connected').length).toBeGreaterThan(0)
    expect(screen.queryByText('Needs reconnecting')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Google account connected.')
  })

  it('says when the login needs reconnecting', () => {
    render(<GoogleConnectionCard {...base} connection={{ ...connection, status: 'needs_reconnect' }} />)
    expect(screen.getByText('Needs reconnecting')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Reconnect/ })).toBeInTheDocument()
  })

  it('tests the connection and shows storage', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: {
                ok: true,
                email: 'master@example.com',
                storage: { usedBytes: 1024 ** 3, limitBytes: 15 * 1024 ** 3 },
              },
            }),
            { status: 200 },
          ),
      ),
    )
    render(<GoogleConnectionCard {...base} connection={connection} />)
    await user.click(screen.getByRole('button', { name: /Test connection/ }))
    expect(await screen.findByText(/Google accepted the login/)).toBeInTheDocument()
    expect(screen.getByText('1.0 GB')).toBeInTheDocument()
    expect(refresh).toHaveBeenCalled()
  })

  it('asks before disconnecting', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { disconnected: true } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<GoogleConnectionCard {...base} connection={connection} />)
    await user.click(screen.getByRole('button', { name: /Disconnect/ }))
    expect(fetchMock).not.toHaveBeenCalled()
    await user.click(screen.getAllByRole('button', { name: /^Disconnect$/ }).at(-1)!)
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/integrations/google/disconnect',
        expect.objectContaining({ method: 'POST' }),
      ),
    )
  })
})
