// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import MfaPage from '@/app/(auth)/mfa/page'

vi.mock('@/components/auth/AuthShell', () => ({ AuthShell: ({ children }: { children: React.ReactNode }) => children }))

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
let verifyCalls: { factorId: string; code: string }[]

beforeEach(() => {
  verifyCalls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/auth/mfa/verify') {
        verifyCalls.push(JSON.parse(String(init?.body)))
        return json(400, { error: { message: 'That code did not work.' } })
      }
      return json(200, { data: { factorId: 'factor-1' } })
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
})

describe('sign-in code page', () => {
  it('checks the code by itself on the sixth digit, once', async () => {
    const user = userEvent.setup()
    render(<MfaPage />)
    const input = await screen.findByLabelText('6-digit code')

    await user.type(input, '12345')
    expect(verifyCalls).toHaveLength(0)

    await user.type(input, '6')
    expect(await screen.findByRole('alert')).toHaveTextContent('That code did not work.')
    expect(verifyCalls).toEqual([{ factorId: 'factor-1', code: '123456' }])
  })

  it('clears a wrong code and checks the next one the same way', async () => {
    const user = userEvent.setup()
    render(<MfaPage />)
    const input = await screen.findByLabelText('6-digit code')

    await user.type(input, '111111')
    await screen.findByRole('alert')
    expect(input).toHaveValue('')

    await user.type(input, '222222')
    await vi.waitFor(() => expect(verifyCalls).toHaveLength(2))
    expect(verifyCalls[1].code).toBe('222222')
  })

  it('checks a pasted code and ignores anything that is not a digit', async () => {
    const user = userEvent.setup()
    render(<MfaPage />)
    const input = await screen.findByLabelText('6-digit code')
    await user.click(input)
    await user.paste('654 321')
    await vi.waitFor(() => expect(verifyCalls).toHaveLength(1))
    expect(verifyCalls[0].code).toBe('654321')
  })
})
