// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

const redirectIfMfaAsked = vi.hoisted(() => vi.fn(() => false))
vi.mock('@/lib/auth/mfa-redirect', () => ({ redirectIfMfaAsked }))

const photo = vi.hoisted(() => ({ next: null as unknown }))
vi.mock('@/lib/signature/browser', async () => {
  const actual = await vi.importActual<typeof import('@/lib/signature/browser')>('@/lib/signature/browser')
  return {
    ...actual,
    // jsdom has no canvas: the frame's picture is not painted, and a photo is opened from the test's own pixels.
    paintPixels: vi.fn(),
    openPhoto: async () => {
      if (photo.next instanceof Error) throw photo.next
      return (photo.next as FakePhoto).source
    },
  }
})

import { SignatureCard } from '@/modules/settings/components/SignatureCard'
import { SignatureApprovals } from '@/modules/settings/components/SignatureApprovals'
import { PhotoError } from '@/lib/signature/browser'
import { sanitizeSignaturePng } from '@/lib/security/png'
import type { OwnSignature, ReviewedSignature } from '@/lib/signature/api'
import { fakePhotoSource, paperWithInk, type FakePhoto } from '../helpers/fake-photo'

/** A pen stroke across a 480 x 240 sheet, as a camera would see a signature (or a blank sheet). */
function signaturePhoto(withInk = true): FakePhoto {
  return fakePhotoSource(
    paperWithInk(
      480,
      240,
      withInk
        ? Array.from({ length: 360 }, (_, i) => ({
            x: 60 + i,
            y: Math.round(118 + 40 * Math.sin((60 + i) / 22)),
            w: 1,
            h: 5,
          }))
        : [],
    ),
  )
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

// Each key press cleans the photo again, which is slow on a busy runner with coverage on.
describe('SignatureCard framing', { timeout: 30_000 }, () => {
  const PREVIEW = 'Preview of your cleaned signature'

  /** A signature on the left of a sheet, and a bar of other writing on the right. */
  function signedWithAStrayMark() {
    return fakePhotoSource(
      paperWithInk(480, 240, [
        ...Array.from({ length: 160 }, (_, i) => ({
          x: 40 + i,
          y: Math.round(110 + 35 * Math.sin(i / 14)),
          w: 1,
          h: 5,
        })),
        { x: 380, y: 112, w: 60, h: 25 },
      ]),
    )
  }
  const widthOf = (img: HTMLElement) => sanitizeSignaturePng(img.getAttribute('src')!)!.width
  const open = async () => {
    answer('GET', '/api/user/signature', { data: { signature: null } })
    render(<SignatureCard isAdmin />)
    await screen.findByText(/no signature saved/i)
    choosePicture()
    return screen.findByAltText(PREVIEW)
  }
  const edge = (name: string) => screen.getByRole('button', { name: `Crop frame, ${name}` })
  const squeeze = (name: string, key: string, presses: number) => {
    for (let i = 0; i < presses; i++) fireEvent.keyDown(edge(name), { key, shiftKey: true })
  }

  it('shows the photo with a frame round all of it, to start with', async () => {
    const opened = signedWithAStrayMark()
    photo.next = opened
    await open()
    expect(screen.getByRole('group', { name: 'Crop frame' })).toHaveStyle({
      left: '0%',
      top: '0%',
      width: '100%',
      height: '100%',
    })
    // The part used is cut from the photo at working size; the whole photo is cut small, for the frame to sit on.
    const sizes = opened.render.mock.calls.map(([, , max]) => max)
    expect(sizes).toContain(1600)
    expect(sizes).toContain(900)
    expect(screen.getByRole('button', { name: 'Reset frame' })).toBeDisabled()
  })

  it('leaves out a mark outside the frame, and saves the signature as previewed', async () => {
    photo.next = signedWithAStrayMark()
    answer('PUT', '/api/user/signature', { data: { signature: own({ status: 'pending' }) } })
    const whole = widthOf(await open())

    // Move the right edge in (Shift is five percent a press): the bar of other writing is outside the frame.
    squeeze('right edge', 'ArrowLeft', 8)
    await waitFor(() => expect(widthOf(screen.getByAltText(PREVIEW))).toBeLessThan(whole * 0.6))

    const framed = screen.getByAltText(PREVIEW).getAttribute('src')
    fireEvent.click(screen.getByRole('button', { name: 'Save signature' }))
    await screen.findByText(/an admin has to approve it before it is used/i)
    expect(calls.find((call) => call.method === 'PUT')!.body).toEqual({ image: framed })
  })

  it('moves the frame with the arrow keys on its edges, corners and middle', async () => {
    photo.next = signedWithAStrayMark()
    await open()
    squeeze('right edge', 'ArrowLeft', 4) // right edge to 80%
    squeeze('bottom left corner', 'ArrowUp', 2) // bottom edge to 90%
    squeeze('bottom left corner', 'ArrowRight', 2) // left edge to 10%
    expect(screen.getByRole('group', { name: 'Crop frame' })).toHaveStyle({
      left: '10%',
      top: '0%',
      width: '70%',
      height: '90%',
    })
    fireEvent.keyDown(screen.getByRole('button', { name: 'Move the crop frame' }), {
      key: 'ArrowRight',
      shiftKey: true,
    })
    expect(screen.getByRole('group', { name: 'Crop frame' })).toHaveStyle({ left: '15%', width: '70%' })
    // A key that is not an arrow does nothing.
    fireEvent.keyDown(edge('top edge'), { key: 'Enter' })
    expect(screen.getByRole('group', { name: 'Crop frame' })).toHaveStyle({ top: '0%', height: '90%' })
  })

  it('turns a sideways photo, and the frame stays on the same part of it', async () => {
    const opened = signedWithAStrayMark()
    photo.next = opened
    await open()
    squeeze('right edge', 'ArrowLeft', 10) // the left half
    expect(screen.getByRole('group', { name: 'Crop frame' })).toHaveStyle({ width: '50%', height: '100%' })

    fireEvent.click(screen.getByRole('button', { name: 'Turn right' }))
    // Turned a quarter clockwise, the left half of the photo is its top half.
    expect(screen.getByRole('group', { name: 'Crop frame' })).toHaveStyle({
      left: '0%',
      top: '0%',
      width: '100%',
      height: '50%',
    })
    await waitFor(() =>
      expect(
        opened.render.mock.calls.some(
          ([r, turns]) => turns === 1 && Math.abs(r.w - 1) < 1e-9 && Math.abs(r.h - 0.5) < 1e-9,
        ),
      ).toBe(true),
    )

    // Turn left twice: from one turn right, that is one turn left of upright (three turns right).
    fireEvent.click(screen.getByRole('button', { name: 'Turn left' }))
    fireEvent.click(screen.getByRole('button', { name: 'Turn left' }))
    await waitFor(() => expect(opened.render.mock.calls.at(-1)![1]).toBe(3))
  })

  it('puts the frame back round the whole photo', async () => {
    const opened = signedWithAStrayMark()
    photo.next = opened
    await open()
    squeeze('top edge', 'ArrowDown', 3)
    const reset = screen.getByRole('button', { name: 'Reset frame' })
    expect(reset).toBeEnabled()
    fireEvent.click(reset)
    expect(screen.getByRole('group', { name: 'Crop frame' })).toHaveStyle({ top: '0%', height: '100%' })
    expect(reset).toBeDisabled()
  })

  it('warns when the frame cuts through the signature', async () => {
    photo.next = signedWithAStrayMark()
    await open()
    // Squeeze from the left to 25% of the way through the signature.
    squeeze('left edge', 'ArrowRight', 3)
    squeeze('right edge', 'ArrowLeft', 11)
    expect(await screen.findByText(/runs into the edge of the frame/i)).toBeInTheDocument()
  })

  it('finds nothing in an empty frame, and will not save it', async () => {
    photo.next = signedWithAStrayMark()
    await open()
    // The empty strip at the bottom of the sheet holds no ink.
    squeeze('top edge', 'ArrowDown', 17)
    expect(await screen.findByText(/no signature was found in this picture/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save signature' })).toBeDisabled()
  })

  it('lets go of the photo when it is cancelled, replaced, saved or the page is left', async () => {
    const first = signedWithAStrayMark()
    photo.next = first
    await open()
    expect(first.close).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(first.close).toHaveBeenCalledTimes(1))

    // Replaced by another while still framing the first.
    const second = signedWithAStrayMark()
    photo.next = second
    choosePicture()
    await screen.findByAltText(PREVIEW)
    const third = signedWithAStrayMark()
    photo.next = third
    fireEvent.click(screen.getByRole('button', { name: 'Turn right' }))
    expect(second.close).not.toHaveBeenCalled()

    // Left with a photo open.
    cleanup()
    expect(second.close).toHaveBeenCalledTimes(1)
  })

  it('lets go of the photo once the signature is saved', async () => {
    const opened = signedWithAStrayMark()
    photo.next = opened
    answer('PUT', '/api/user/signature', { data: { signature: own({ status: 'pending' }) } })
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Save signature' }))
    await screen.findByText(/an admin has to approve it before it is used/i)
    await waitFor(() => expect(opened.close).toHaveBeenCalledTimes(1))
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
