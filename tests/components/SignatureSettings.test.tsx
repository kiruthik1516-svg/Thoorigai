// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

const redirectIfMfaAsked = vi.hoisted(() => vi.fn(() => false))
vi.mock('@/lib/auth/mfa-redirect', () => ({ redirectIfMfaAsked }))

const photo = vi.hoisted(() => ({
  next: null as null | { rgba: Uint8ClampedArray; width: number; height: number } | Error,
}))
vi.mock('@/lib/signature/browser', async () => {
  const actual = await vi.importActual<typeof import('@/lib/signature/browser')>('@/lib/signature/browser')
  return {
    ...actual,
    readPhoto: async () => {
      if (photo.next instanceof Error) throw photo.next
      return photo.next!
    },
  }
})

import { SignatureCard } from '@/modules/settings/components/SignatureCard'
import { SignatureApprovals } from '@/modules/settings/components/SignatureApprovals'
import { PhotoError } from '@/lib/signature/browser'
import type { OwnSignature, ReviewedSignature } from '@/lib/signature/api'

/** Dark blue pen strokes on white paper, as a camera would see a signature. */
function signaturePhoto(withInk = true) {
  const width = 480
  const height = 240
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255)
  if (withInk) {
    for (let x = 60; x < 420; x++) {
      const y = Math.round(120 + 40 * Math.sin(x / 22))
      for (let dy = -2; dy <= 2; dy++) rgba.set([20, 30, 120, 255], ((y + dy) * width + x) * 4)
    }
  }
  return { rgba, width, height }
}

const own = (over: Partial<OwnSignature> = {}): OwnSignature => ({
  image: 'data:image/png;base64,AAAA',
  width: 300,
  height: 100,
  status: 'approved',
  forInvoice: false,
  forCertificate: false,
  forLogSheet: true,
  updatedAt: '2026-12-21T10:00:00Z',
  ...over,
})

type Call = { method: string; url: string; body?: unknown }
const calls: Call[] = []
const responses = new Map<string, () => { status?: number; body: unknown }>()
const answer = (method: string, url: string, body: unknown, status = 200) =>
  responses.set(`${method} ${url}`, () => ({ status, body }))

beforeEach(() => {
  calls.length = 0
  responses.clear()
  redirectIfMfaAsked.mockReturnValue(false)
  photo.next = signaturePhoto()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      const found = responses.get(`${method} ${url}`)
      if (!found) return new Response(JSON.stringify({ error: { message: 'unexpected call' } }), { status: 500 })
      const { status = 200, body } = found()
      return new Response(JSON.stringify(body), { status })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const choosePicture = () =>
  fireEvent.change(screen.getByLabelText('Choose a picture of your signature'), {
    target: { files: [new File(['x'], 'signature.jpg', { type: 'image/jpeg' })] },
  })

describe('SignatureCard', () => {
  it('tells an admin theirs is used at once, and anyone else that an admin approves it', async () => {
    answer('GET', '/api/user/signature', { data: { signature: null } })
    const { unmount } = render(<SignatureCard isAdmin />)
    expect(
      await screen.findByText(/as an admin, yours is used on invoices, certificates and log sheets/i),
    ).toBeInTheDocument()
    unmount()
    render(<SignatureCard isAdmin={false} />)
    expect(await screen.findByText(/an admin approves it and chooses the documents/i)).toBeInTheDocument()
  })

  it('shows a saved signature and where it is used', async () => {
    answer('GET', '/api/user/signature', { data: { signature: own({ forInvoice: true, forLogSheet: true }) } })
    render(<SignatureCard isAdmin={false} />)
    expect(await screen.findByAltText('Your saved signature')).toHaveAttribute('src', 'data:image/png;base64,AAAA')
    expect(screen.getByText('Approved. Used on invoices and attendance log sheets.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Replace with a picture' })).toBeEnabled()
  })

  it('says a signature is waiting for approval', async () => {
    answer('GET', '/api/user/signature', { data: { signature: own({ status: 'pending' }) } })
    render(<SignatureCard isAdmin={false} />)
    expect(await screen.findByText(/waiting for an admin to approve it/i)).toBeInTheDocument()
  })

  it('cleans a chosen picture, previews it and saves exactly the previewed PNG', async () => {
    answer('GET', '/api/user/signature', { data: { signature: null } })
    answer('PUT', '/api/user/signature', { data: { signature: own({ status: 'pending' }) } })
    render(<SignatureCard isAdmin={false} />)
    await screen.findByText(/no signature saved/i)

    choosePicture()
    const preview = await screen.findByAltText('Preview of your cleaned signature')
    const previewed = preview.getAttribute('src')!
    expect(previewed).toMatch(/^data:image\/png;base64,/)
    // The same picture is shown at the sizes it prints at.
    expect(screen.getByLabelText('The signature at the size it prints')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save signature' }))
    expect(await screen.findByText(/an admin has to approve it before it is used/i)).toBeInTheDocument()
    const put = calls.find((call) => call.method === 'PUT')!
    expect(put.body).toEqual({ image: previewed })
    // Back to the saved view; the photo editor is gone.
    expect(screen.queryByAltText('Preview of your cleaned signature')).not.toBeInTheDocument()
  })

  it('an admin sees where theirs is used after saving', async () => {
    answer('GET', '/api/user/signature', { data: { signature: null } })
    answer('PUT', '/api/user/signature', {
      data: { signature: own({ forInvoice: true, forCertificate: true, forLogSheet: true }) },
    })
    render(<SignatureCard isAdmin />)
    await screen.findByText(/no signature saved/i)
    choosePicture()
    await screen.findByAltText('Preview of your cleaned signature')
    fireEvent.click(screen.getByRole('button', { name: 'Save signature' }))
    expect(
      await screen.findByText('Saved. It is used on invoices, certificates and attendance log sheets.'),
    ).toBeInTheDocument()
  })

  it('cannot save a picture with no signature in it, and says what to do', async () => {
    answer('GET', '/api/user/signature', { data: { signature: null } })
    photo.next = signaturePhoto(false)
    render(<SignatureCard isAdmin />)
    await screen.findByText(/no signature saved/i)
    choosePicture()
    expect(await screen.findByText(/no signature was found in this picture/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save signature' })).toBeDisabled()
    // Cancel goes back to choosing.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Choose a picture' })).toBeInTheDocument()
  })

  it('says why a picture could not be opened', async () => {
    answer('GET', '/api/user/signature', { data: { signature: null } })
    photo.next = new PhotoError('That picture is too big. Choose one under 20 MB.')
    render(<SignatureCard isAdmin />)
    await screen.findByText(/no signature saved/i)
    choosePicture()
    expect(await screen.findByRole('alert')).toHaveTextContent('That picture is too big')
    photo.next = new Error('decode failed')
    choosePicture()
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/could not open that picture/i))
  })

  it('shows what the server said when saving fails, and goes to the code page when it asks for one', async () => {
    answer('GET', '/api/user/signature', { data: { signature: null } })
    answer('PUT', '/api/user/signature', { error: { message: 'That is not a signature image we can use.' } }, 400)
    render(<SignatureCard isAdmin />)
    await screen.findByText(/no signature saved/i)
    choosePicture()
    await screen.findByAltText('Preview of your cleaned signature')
    fireEvent.click(screen.getByRole('button', { name: 'Save signature' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That is not a signature image we can use.')
    // Still editing, so nothing is lost.
    expect(screen.getByAltText('Preview of your cleaned signature')).toBeInTheDocument()

    redirectIfMfaAsked.mockReturnValue(true)
    answer('PUT', '/api/user/signature', { error: { code: 'MFA_REAUTH_REQUIRED', message: 'Confirm your code.' } }, 403)
    fireEvent.click(screen.getByRole('button', { name: 'Save signature' }))
    await waitFor(() => expect(redirectIfMfaAsked).toHaveBeenCalled())
  })

  it('removes the signature after a confirmation', async () => {
    answer('GET', '/api/user/signature', { data: { signature: own() } })
    answer('DELETE', '/api/user/signature', { data: { signature: null } })
    render(<SignatureCard isAdmin={false} />)
    await screen.findByAltText('Your saved signature')
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('Your signature was removed.')).toBeInTheDocument()
    expect(screen.queryByAltText('Your saved signature')).not.toBeInTheDocument()
  })
})

describe('SignatureApprovals', () => {
  const review = (over: Partial<ReviewedSignature>): ReviewedSignature => ({
    ...own(),
    profileId: '33333333-3333-4333-8333-333333333333',
    name: 'Pravin Kumar',
    role: 'moderator',
    olderDocuments: [],
    ...over,
  })

  it('lists what is waiting with the switches the person started with', async () => {
    answer('GET', '/api/admin/signatures', {
      data: {
        signatures: [
          review({ status: 'pending', name: 'Anita Roy', role: 'staff', profileId: 'a' }),
          review({ name: 'Zara Ali', profileId: 'z', forInvoice: true, forLogSheet: false }),
        ],
      },
    })
    render(<SignatureApprovals />)
    expect(await screen.findByAltText("Anita Roy's signature")).toBeInTheDocument()
    expect(screen.getByText('1 waiting for you.', { exact: false })).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    const anita = within(items[0])
    expect(anita.getByText('Waiting')).toBeInTheDocument()
    expect(anita.getByLabelText('Attendance log sheets')).toBeChecked()
    expect(anita.getByLabelText('Invoices')).not.toBeChecked()
    const zara = within(items[1])
    expect(zara.getByText('Approved')).toBeInTheDocument()
    expect(zara.getByLabelText('Invoices')).toBeChecked()
    expect(zara.getByLabelText('Attendance log sheets')).not.toBeChecked()
    // Nothing changed yet, so an approved one has nothing to save.
    expect(zara.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('approves a waiting signature for the documents the admin switches on', async () => {
    const waiting = review({ status: 'pending', profileId: 'a', name: 'Anita Roy', role: 'staff' })
    answer('GET', '/api/admin/signatures', { data: { signatures: [waiting] } })
    answer('PATCH', '/api/admin/signatures', { data: { approved: true } })
    render(<SignatureApprovals />)
    await screen.findByAltText("Anita Roy's signature")
    answer('GET', '/api/admin/signatures', {
      data: { signatures: [{ ...waiting, status: 'approved', forCertificate: true }] },
    })

    fireEvent.click(screen.getByLabelText('Certificates'))
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(await screen.findByText("Approved Anita Roy's signature.")).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'PATCH')!.body).toEqual({
      profileId: 'a',
      forInvoice: false,
      forCertificate: true,
      forLogSheet: true,
    })
    expect(screen.getByText('Approved')).toBeInTheDocument()
  })

  it('offers Save only after a switch of an approved signature is changed', async () => {
    answer('GET', '/api/admin/signatures', { data: { signatures: [review({ profileId: 'a', name: 'Anita Roy' })] } })
    render(<SignatureApprovals />)
    await screen.findByAltText("Anita Roy's signature")
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Invoices'))
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Invoices'))
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('points out the older signature a new one replaces', async () => {
    answer('GET', '/api/admin/signatures', {
      data: { signatures: [review({ status: 'pending', olderDocuments: ['certificate'] })] },
    })
    render(<SignatureApprovals />)
    await screen.findByAltText("Pravin Kumar's signature")
    expect(screen.getAllByText(/has an older one on file/i)).toHaveLength(1)
    expect(screen.getByLabelText(/Certificates/)).toBeInTheDocument()
  })

  it('declines after a confirmation', async () => {
    answer('GET', '/api/admin/signatures', { data: { signatures: [review({ status: 'pending', profileId: 'a' })] } })
    answer('DELETE', '/api/admin/signatures', { data: { removed: true } })
    render(<SignatureApprovals />)
    await screen.findByAltText("Pravin Kumar's signature")
    answer('GET', '/api/admin/signatures', { data: { signatures: [] } })
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Decline' }))
    expect(await screen.findByText("Removed Pravin Kumar's signature.")).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'DELETE')!.body).toEqual({ profileId: 'a' })
    expect(await screen.findByText('Nobody has saved a signature yet.')).toBeInTheDocument()
  })

  it('shows the server’s reason when something fails', async () => {
    answer('GET', '/api/admin/signatures', { data: { signatures: [review({ status: 'pending', profileId: 'a' })] } })
    answer('PATCH', '/api/admin/signatures', { error: { message: 'That signature was not found.' } }, 404)
    render(<SignatureApprovals />)
    await screen.findByAltText("Pravin Kumar's signature")
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That signature was not found.')
  })
})
