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

import { NamedSignatures } from '@/modules/settings/components/NamedSignatures'
import { PhotoError } from '@/lib/signature/browser'
import type { SignatoryPerson } from '@/lib/signatories'
import { fakePhotoSource, paperWithInk, type FakePhoto } from '../helpers/fake-photo'

/** A pen stroke across a 480 x 240 sheet, as a camera would see a signature. */
const signaturePhoto = (): FakePhoto =>
  fakePhotoSource(
    paperWithInk(
      480,
      240,
      Array.from({ length: 360 }, (_, i) => ({
        x: 60 + i,
        y: Math.round(118 + 40 * Math.sin((60 + i) / 22)),
        w: 1,
        h: 5,
      })),
    ),
  )

const person = (over: Partial<SignatoryPerson> = {}): SignatoryPerson => ({
  name: 'Selva Prakash',
  image: 'data:image/png;base64,SELVA',
  forInvoice: true,
  forCertificate: false,
  hasAccount: false,
  replacedOn: [],
  ...over,
})

type Call = { method: string; url: string; body?: Record<string, unknown> }
const calls: Call[] = []
let people: SignatoryPerson[] = []
let putAnswer: () => { status: number; body: unknown } = () => ({ status: 200, body: { data: { saved: true } } })
let deleteAnswer: () => { status: number; body: unknown } = () => ({ status: 200, body: { data: { removed: true } } })
let listFails = false

beforeEach(() => {
  calls.length = 0
  people = [
    person(),
    person({
      name: 'Christy Jenisha',
      image: 'data:image/png;base64,CHRISTY',
      forInvoice: false,
      forCertificate: true,
    }),
  ]
  putAnswer = () => ({ status: 200, body: { data: { saved: true } } })
  deleteAnswer = () => ({ status: 200, body: { data: { removed: true } } })
  listFails = false
  redirectIfMfaAsked.mockReturnValue(false)
  photo.next = signaturePhoto()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      if (url !== '/api/admin/signatories') return new Response('{}', { status: 500 })
      if (method === 'GET') {
        if (listFails) return new Response('{}', { status: 500 })
        return new Response(JSON.stringify({ data: { people } }))
      }
      const { status, body } = method === 'PUT' ? putAnswer() : deleteAnswer()
      return new Response(JSON.stringify(body), { status })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const row = (name: string) => within(screen.getByText(name, { selector: 'p' }).closest('li')!)
const writes = () => calls.filter((call) => call.method !== 'GET')
const choose = (label: string | RegExp) =>
  fireEvent.change(screen.getByLabelText(label), {
    target: { files: [new File(['x'], 'signature.jpg', { type: 'image/jpeg' })] },
  })

describe('NamedSignatures', () => {
  it('lists each person with their picture and the documents they sign', async () => {
    render(<NamedSignatures />)
    expect(await screen.findByAltText('Selva Prakash’s signature')).toHaveAttribute(
      'src',
      'data:image/png;base64,SELVA',
    )
    expect(screen.getByAltText('Christy Jenisha’s signature')).toBeInTheDocument()
    expect(row('Selva Prakash').getByRole('checkbox', { name: 'Invoices' })).toBeChecked()
    expect(row('Selva Prakash').getByRole('checkbox', { name: 'Certificates' })).not.toBeChecked()
    expect(row('Christy Jenisha').getByRole('checkbox', { name: 'Certificates' })).toBeChecked()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('says who has an account, and where their own signature is used instead', async () => {
    people = [person({ name: 'Kokila M', hasAccount: true, forCertificate: true, replacedOn: ['invoice'] })]
    render(<NamedSignatures />)
    await screen.findByText('Kokila M')
    expect(screen.getByText('Has an account')).toBeInTheDocument()
    expect(screen.getByText(/Invoices/)).toHaveTextContent('their own signature is used instead')
    expect(screen.getByText(/Certificates/)).not.toHaveTextContent('their own signature')
  })

  it('says so when nobody is kept by name, and when the list cannot be loaded', async () => {
    people = []
    const { unmount } = render(<NamedSignatures />)
    expect(await screen.findByText('No signatures are kept by name.')).toBeInTheDocument()
    unmount()
    listFails = true
    render(<NamedSignatures />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the signatures.')
  })

  it('saves a change of documents without a picture, then shows the list again', async () => {
    render(<NamedSignatures />)
    await screen.findByText('Selva Prakash')
    fireEvent.click(row('Selva Prakash').getByRole('checkbox', { name: 'Certificates' }))
    people = [person({ forCertificate: true }), people[1]]
    fireEvent.click(row('Selva Prakash').getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Saved Selva Prakash’s settings.')).toBeInTheDocument()
    expect(writes()).toEqual([
      {
        method: 'PUT',
        url: '/api/admin/signatories',
        body: { name: 'Selva Prakash', forInvoice: true, forCertificate: true },
      },
    ])
    expect(row('Selva Prakash').queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('will not save a person with no document, and points to removing them', async () => {
    render(<NamedSignatures />)
    await screen.findByText('Selva Prakash')
    fireEvent.click(row('Selva Prakash').getByRole('checkbox', { name: 'Invoices' }))
    expect(screen.getByText(/choose a document, or remove the person/i)).toBeInTheDocument()
    expect(row('Selva Prakash').getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('removes a person after a confirmation', async () => {
    render(<NamedSignatures />)
    await screen.findByText('Selva Prakash')
    fireEvent.click(row('Selva Prakash').getByRole('button', { name: 'Remove' }))
    expect(writes()).toHaveLength(0)
    people = [people[1]]
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('Removed Selva Prakash’s signature.')).toBeInTheDocument()
    expect(writes()).toEqual([{ method: 'DELETE', url: '/api/admin/signatories', body: { name: 'Selva Prakash' } }])
    expect(screen.queryByAltText('Selva Prakash’s signature')).not.toBeInTheDocument()
  })

  it('shows what the server said when a change fails, and nothing when the sign-in code page takes over', async () => {
    render(<NamedSignatures />)
    await screen.findByText('Selva Prakash')
    fireEvent.click(row('Selva Prakash').getByRole('checkbox', { name: 'Certificates' }))

    putAnswer = () => ({ status: 400, body: { error: { code: 'VALIDATION_ERROR', message: 'Choose a document.' } } })
    fireEvent.click(row('Selva Prakash').getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/choose a document|could not save/i)

    redirectIfMfaAsked.mockReturnValue(true)
    putAnswer = () => ({ status: 403, body: { error: { code: 'MFA_REQUIRED', message: 'Enter your code.' } } })
    fireEvent.click(row('Selva Prakash').getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(redirectIfMfaAsked).toHaveBeenCalled())
    expect(screen.queryByText(/^Saved /)).not.toBeInTheDocument()
  })

  describe('adding a person', () => {
    const open = async () => {
      render(<NamedSignatures />)
      await screen.findByText('Selva Prakash')
      fireEvent.click(screen.getByRole('button', { name: 'Add a person' }))
      return within(screen.getByRole('region', { name: 'Add a person' }))
    }

    it('saves the previewed picture with the name and documents entered', async () => {
      const form = await open()
      fireEvent.change(form.getByLabelText('Name'), { target: { value: '  Ada   Lovelace ' } })
      fireEvent.click(form.getByRole('checkbox', { name: 'Certificates' }))
      choose(/Choose a picture of Ada/)
      const preview = await screen.findByAltText('Preview of the cleaned signature')
      people = [...people, person({ name: 'Ada Lovelace', forInvoice: false, forCertificate: true })]
      fireEvent.click(screen.getByRole('button', { name: 'Save signature' }))

      expect(await screen.findByText('Saved Ada Lovelace’s signature.')).toBeInTheDocument()
      expect(writes()).toEqual([
        {
          method: 'PUT',
          url: '/api/admin/signatories',
          body: { name: 'Ada Lovelace', image: preview.getAttribute('src'), forInvoice: false, forCertificate: true },
        },
      ])
      // The form is closed and the new person is in the list.
      expect(screen.queryByRole('region', { name: 'Add a person' })).not.toBeInTheDocument()
      expect(screen.getByAltText('Ada Lovelace’s signature')).toBeInTheDocument()
    })

    it('needs a name and a document before the picture can be saved', async () => {
      const form = await open()
      choose(/Choose a picture of the new signature/)
      await screen.findByAltText('Preview of the cleaned signature')
      const save = screen.getByRole('button', { name: 'Save signature' })
      expect(save).toBeDisabled()
      expect(screen.getByText(/enter the name and choose a document/i)).toBeInTheDocument()
      fireEvent.change(form.getByLabelText('Name'), { target: { value: 'Ada' } })
      expect(save).toBeDisabled()
      fireEvent.click(form.getByRole('checkbox', { name: 'Invoices' }))
      expect(save).toBeEnabled()
      expect(screen.queryByText(/enter the name and choose a document/i)).not.toBeInTheDocument()
    })

    it('lets go of the photo and keeps the form when the picture is cancelled, and closes the form on Cancel', async () => {
      const opened = signaturePhoto()
      photo.next = opened
      const form = await open()
      fireEvent.change(form.getByLabelText('Name'), { target: { value: 'Ada' } })
      choose(/Choose a picture of Ada/)
      await screen.findByAltText('Preview of the cleaned signature')
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(opened.close).toHaveBeenCalledTimes(1))
      expect(form.getByLabelText('Name')).toHaveValue('Ada')
      fireEvent.click(form.getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('region', { name: 'Add a person' })).not.toBeInTheDocument()
      expect(writes()).toHaveLength(0)
    })

    it('says why a picture could not be opened', async () => {
      photo.next = new PhotoError('That picture is too big. Choose one under 20 MB.')
      await open()
      choose(/Choose a picture of the new signature/)
      expect(await screen.findByRole('alert')).toHaveTextContent('That picture is too big')
    })

    it('keeps the form open and shows the reason when saving fails', async () => {
      const form = await open()
      fireEvent.change(form.getByLabelText('Name'), { target: { value: 'Ada' } })
      fireEvent.click(form.getByRole('checkbox', { name: 'Invoices' }))
      choose(/Choose a picture of Ada/)
      await screen.findByAltText('Preview of the cleaned signature')
      putAnswer = () => ({ status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } } })
      fireEvent.click(screen.getByRole('button', { name: 'Save signature' }))
      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(screen.getByRole('region', { name: 'Add a person' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Save signature' })).toBeEnabled()
    })
  })

  describe('replacing a picture', () => {
    it('saves the new picture for that person with the documents they already sign', async () => {
      render(<NamedSignatures />)
      await screen.findByText('Christy Jenisha')
      choose('Choose a picture of Christy Jenisha’s signature')
      const preview = await screen.findByAltText('Preview of the cleaned signature')
      expect(screen.getByText('New picture for Christy Jenisha')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Save signature' }))

      expect(await screen.findByText('Saved the new picture for Christy Jenisha.')).toBeInTheDocument()
      expect(writes()).toEqual([
        {
          method: 'PUT',
          url: '/api/admin/signatories',
          body: {
            name: 'Christy Jenisha',
            image: preview.getAttribute('src'),
            forInvoice: false,
            forCertificate: true,
          },
        },
      ])
      expect(screen.queryByText('New picture for Christy Jenisha')).not.toBeInTheDocument()
    })

    it('leaves the other people alone while a picture is being framed, and lets go of the photo on Cancel', async () => {
      const opened = signaturePhoto()
      photo.next = opened
      render(<NamedSignatures />)
      await screen.findByText('Christy Jenisha')
      choose('Choose a picture of Selva Prakash’s signature')
      await screen.findByAltText('Preview of the cleaned signature')
      expect(row('Christy Jenisha').getByRole('button', { name: 'Remove' })).toBeDisabled()
      expect(screen.queryByRole('button', { name: 'Add a person' })).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(opened.close).toHaveBeenCalledTimes(1))
      expect(row('Christy Jenisha').getByRole('button', { name: 'Remove' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Add a person' })).toBeInTheDocument()
    })
  })
})
