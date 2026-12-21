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

import { SignaturePeople } from '@/modules/settings/components/SignaturePeople'
import { PhotoError } from '@/lib/signature/browser'
import type { SignatoryPerson } from '@/lib/signatories'
import type { ReviewedSignature } from '@/lib/signature/api'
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

/** A signature kept by name. */
const person = (over: Partial<SignatoryPerson> = {}): SignatoryPerson => ({
  name: 'Selva Prakash',
  image: 'data:image/png;base64,SELVA',
  forInvoice: true,
  forCertificate: false,
  hasAccount: false,
  replacedOn: [],
  ...over,
})

/** A signature a team member saved themselves. */
const account = (over: Partial<ReviewedSignature> = {}): ReviewedSignature => ({
  image: 'data:image/png;base64,AAAA',
  width: 300,
  height: 100,
  status: 'approved',
  forInvoice: false,
  forCertificate: false,
  forLogSheet: true,
  updatedAt: '2026-12-21T10:00:00Z',
  profileId: '33333333-3333-4333-8333-333333333333',
  name: 'Pravin Kumar',
  role: 'moderator',
  olderDocuments: [],
  ...over,
})

type Call = { method: string; url: string; body?: Record<string, unknown> }
const calls: Call[] = []
let people: SignatoryPerson[] = []
let signatures: ReviewedSignature[] = []
type Answer = () => { status: number; body: unknown }
const ok =
  (body: unknown): Answer =>
  () => ({ status: 200, body })
let putAnswer: Answer
let deleteNamedAnswer: Answer
let patchAnswer: Answer
let deleteOwnAnswer: Answer
let peopleFails = false
let signaturesFail = false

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
  signatures = []
  putAnswer = ok({ data: { saved: true } })
  deleteNamedAnswer = ok({ data: { removed: true } })
  patchAnswer = ok({ data: { approved: true } })
  deleteOwnAnswer = ok({ data: { removed: true } })
  peopleFails = false
  signaturesFail = false
  redirectIfMfaAsked.mockReturnValue(false)
  photo.next = signaturePhoto()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      const reply = ({ status, body }: { status: number; body: unknown }) =>
        new Response(JSON.stringify(body), { status })
      if (url === '/api/admin/signatories') {
        if (method === 'GET')
          return peopleFails ? reply({ status: 500, body: {} }) : reply({ status: 200, body: { data: { people } } })
        return reply((method === 'PUT' ? putAnswer : deleteNamedAnswer)())
      }
      if (url === '/api/admin/signatures') {
        if (method === 'GET') {
          return signaturesFail
            ? reply({ status: 500, body: {} })
            : reply({ status: 200, body: { data: { signatures } } })
        }
        return reply((method === 'PATCH' ? patchAnswer : deleteOwnAnswer)())
      }
      return new Response('{}', { status: 500 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** One person's row, found by the name at its top. */
const row = (name: string) => within(screen.getByText(name, { selector: 'p' }).closest('li')!)
/** The part of a row that holds the signature they saved themselves, or the one kept by name. */
const ownBlock = (name: string) => within(screen.getByRole('region', { name: `${name}’s own signature` }))
const keptBlock = (name: string) => within(screen.getByRole('region', { name: `${name} kept by name` }))
const writes = () => calls.filter((call) => call.method !== 'GET')
const choose = (label: string | RegExp) =>
  fireEvent.change(screen.getByLabelText(label), {
    target: { files: [new File(['x'], 'signature.jpg', { type: 'image/jpeg' })] },
  })

describe('SignaturePeople: one row for each person', () => {
  it('puts a team member’s own signature and the one kept under their name in a single row', async () => {
    signatures = [
      account({
        profileId: 'k',
        name: 'Kiruthik Kumar M',
        role: 'admin',
        forInvoice: true,
        forCertificate: true,
        forLogSheet: true,
        olderDocuments: ['invoice'],
      }),
    ]
    people = [
      person({
        name: 'Kiruthik Kumar M',
        image: 'data:image/png;base64,KEPT',
        hasAccount: true,
        replacedOn: ['invoice'],
      }),
    ]
    render(<SignaturePeople />)
    expect(await screen.findByAltText('Kiruthik Kumar M’s signature')).toHaveAttribute(
      'src',
      'data:image/png;base64,AAAA',
    )

    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getAllByText('Kiruthik Kumar M', { selector: 'p' })).toHaveLength(1)
    const kiruthik = row('Kiruthik Kumar M')
    expect(kiruthik.getByText('Admin')).toBeInTheDocument()
    expect(kiruthik.getByAltText('Kiruthik Kumar M’s signature kept by name')).toHaveAttribute(
      'src',
      'data:image/png;base64,KEPT',
    )
    expect(kiruthik.getByText('Saved by them')).toBeInTheDocument()
    expect(kiruthik.getByText('Kept by name')).toBeInTheDocument()

    // Each signature keeps its own switches, and says what the other one replaces.
    expect(ownBlock('Kiruthik Kumar M').getByLabelText(/Invoices/)).toHaveAccessibleName(/has an older one on file/)
    expect(ownBlock('Kiruthik Kumar M').getByLabelText('Attendance log sheets')).toBeChecked()
    expect(keptBlock('Kiruthik Kumar M').getByLabelText(/Invoices/)).toHaveAccessibleName(
      /their own signature is used instead/,
    )
    expect(keptBlock('Kiruthik Kumar M').queryByLabelText('Attendance log sheets')).not.toBeInTheDocument()
  })

  it('changes only the signature whose controls were used, and keeps the row when the other one is removed', async () => {
    signatures = [account({ profileId: 'k', name: 'Kiruthik Kumar M', role: 'admin' })]
    people = [person({ name: 'Kiruthik Kumar M', hasAccount: true })]
    render(<SignaturePeople />)
    await screen.findByAltText('Kiruthik Kumar M’s signature')

    // The saved signature: switch on certificates and save. Only the account route is called.
    fireEvent.click(ownBlock('Kiruthik Kumar M').getByLabelText('Certificates'))
    signatures = [account({ profileId: 'k', name: 'Kiruthik Kumar M', role: 'admin', forCertificate: true })]
    fireEvent.click(ownBlock('Kiruthik Kumar M').getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Saved Kiruthik Kumar M’s settings.')).toBeInTheDocument()
    expect(writes()).toEqual([
      {
        method: 'PATCH',
        url: '/api/admin/signatures',
        body: { profileId: 'k', forInvoice: false, forCertificate: true, forLogSheet: true },
      },
    ])

    // The one kept by name: remove it. Only the by-name route is called, and the row stays with the saved one.
    calls.length = 0
    fireEvent.click(keptBlock('Kiruthik Kumar M').getByRole('button', { name: 'Remove older one' }))
    people = []
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('Removed Kiruthik Kumar M’s signature.')).toBeInTheDocument()
    expect(writes()).toEqual([{ method: 'DELETE', url: '/api/admin/signatories', body: { name: 'Kiruthik Kumar M' } }])
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.queryByRole('region', { name: 'Kiruthik Kumar M kept by name' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Kiruthik Kumar M’s own signature' })).toBeInTheDocument()
  })

  it('keeps a name two accounts share apart, and says why', async () => {
    signatures = [account({ profileId: 'a' }), account({ profileId: 'b' })]
    people = [person({ name: 'Pravin Kumar', hasAccount: true })]
    render(<SignaturePeople />)
    await screen.findAllByAltText('Pravin Kumar’s signature')
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText(/same name as 2 team members/)).toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: 'Pravin Kumar kept by name' })).toHaveLength(1)
  })

  it('shows what is loaded when the other list cannot be, and says which went wrong', async () => {
    signatures = [account({ profileId: 'a', name: 'Anita Roy', role: 'staff' })]
    peopleFails = true
    render(<SignaturePeople />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the signatures.')
    expect(screen.getByAltText('Anita Roy’s signature')).toBeInTheDocument()
    expect(screen.queryByText('Nobody has a signature yet.')).not.toBeInTheDocument()
  })

  it('says so when nobody has a signature, and when nothing can be loaded', async () => {
    people = []
    const { unmount } = render(<SignaturePeople />)
    expect(await screen.findByText('Nobody has a signature yet.')).toBeInTheDocument()
    unmount()
    peopleFails = true
    signaturesFail = true
    render(<SignaturePeople />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the signatures.')
    expect(screen.queryByText('Nobody has a signature yet.')).not.toBeInTheDocument()
  })
})

describe('SignaturePeople: team members’ own signatures', () => {
  it('lists what is waiting first, with the switches the person started with', async () => {
    people = []
    signatures = [
      account({ profileId: 'z', name: 'Zara Ali', forInvoice: true, forLogSheet: false }),
      account({ status: 'pending', name: 'Anita Roy', role: 'staff', profileId: 'a' }),
    ]
    render(<SignaturePeople />)
    expect(await screen.findByAltText('Anita Roy’s signature')).toBeInTheDocument()
    expect(screen.getByText('1 waiting for you.', { exact: false })).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    const anita = within(items[0])
    expect(anita.getByText('Staff')).toBeInTheDocument()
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
    people = []
    const waiting = account({ status: 'pending', profileId: 'a', name: 'Anita Roy', role: 'staff' })
    signatures = [waiting]
    render(<SignaturePeople />)
    await screen.findByAltText('Anita Roy’s signature')
    signatures = [{ ...waiting, status: 'approved', forCertificate: true }]

    fireEvent.click(screen.getByLabelText('Certificates'))
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(await screen.findByText('Approved Anita Roy’s signature.')).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'PATCH')!.body).toEqual({
      profileId: 'a',
      forInvoice: false,
      forCertificate: true,
      forLogSheet: true,
    })
    expect(screen.getByText('Approved')).toBeInTheDocument()
  })

  it('offers Save only after a switch of an approved signature is changed', async () => {
    people = []
    signatures = [account({ profileId: 'a', name: 'Anita Roy' })]
    render(<SignaturePeople />)
    await screen.findByAltText('Anita Roy’s signature')
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Invoices'))
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Invoices'))
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('points out the older signature a new one replaces', async () => {
    people = []
    signatures = [account({ status: 'pending', olderDocuments: ['certificate'] })]
    render(<SignaturePeople />)
    await screen.findByAltText('Pravin Kumar’s signature')
    expect(screen.getAllByText(/has an older one on file/i)).toHaveLength(1)
    expect(screen.getByLabelText(/Certificates/)).toBeInTheDocument()
  })

  it('declines after a confirmation', async () => {
    people = []
    signatures = [account({ status: 'pending', profileId: 'a' })]
    render(<SignaturePeople />)
    await screen.findByAltText('Pravin Kumar’s signature')
    signatures = []
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    expect(writes()).toHaveLength(0)
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Decline' }))
    expect(await screen.findByText('Removed Pravin Kumar’s signature.')).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'DELETE')!.body).toEqual({ profileId: 'a' })
    expect(await screen.findByText('Nobody has a signature yet.')).toBeInTheDocument()
  })

  it('shows the server’s reason when something fails', async () => {
    people = []
    signatures = [account({ status: 'pending', profileId: 'a' })]
    patchAnswer = () => ({ status: 404, body: { error: { message: 'That signature was not found.' } } })
    render(<SignaturePeople />)
    await screen.findByAltText('Pravin Kumar’s signature')
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That signature was not found.')
  })
})

describe('SignaturePeople: signatures kept by name', () => {
  it('lists each person with their picture and the documents they sign', async () => {
    render(<SignaturePeople />)
    expect(await screen.findByAltText('Selva Prakash’s signature kept by name')).toHaveAttribute(
      'src',
      'data:image/png;base64,SELVA',
    )
    expect(screen.getByAltText('Christy Jenisha’s signature kept by name')).toBeInTheDocument()
    expect(row('Selva Prakash').getByText('Does not sign in')).toBeInTheDocument()
    expect(row('Selva Prakash').getByRole('checkbox', { name: 'Invoices' })).toBeChecked()
    expect(row('Selva Prakash').getByRole('checkbox', { name: 'Certificates' })).not.toBeChecked()
    expect(row('Christy Jenisha').getByRole('checkbox', { name: 'Certificates' })).toBeChecked()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    // With no saved signature beside it there is no need to name the block.
    expect(screen.queryByText('Kept by name')).not.toBeInTheDocument()
  })

  it('says who has an account, and where their own signature is used instead', async () => {
    people = [person({ name: 'Kokila M', hasAccount: true, forCertificate: true, replacedOn: ['invoice'] })]
    render(<SignaturePeople />)
    await screen.findByText('Kokila M')
    expect(screen.getByText('Has an account, but has not saved their own signature')).toBeInTheDocument()
    expect(screen.getByText(/Invoices/)).toHaveTextContent('their own signature is used instead')
    expect(screen.getByText(/Certificates/)).not.toHaveTextContent('their own signature')
  })

  it('saves a change of documents without a picture, then shows the list again', async () => {
    render(<SignaturePeople />)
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
    render(<SignaturePeople />)
    await screen.findByText('Selva Prakash')
    fireEvent.click(row('Selva Prakash').getByRole('checkbox', { name: 'Invoices' }))
    expect(screen.getByText(/choose a document, or remove the person/i)).toBeInTheDocument()
    expect(row('Selva Prakash').getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('removes a person after a confirmation', async () => {
    render(<SignaturePeople />)
    await screen.findByText('Selva Prakash')
    fireEvent.click(row('Selva Prakash').getByRole('button', { name: 'Remove' }))
    expect(writes()).toHaveLength(0)
    people = [people[1]]
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('Removed Selva Prakash’s signature.')).toBeInTheDocument()
    expect(writes()).toEqual([{ method: 'DELETE', url: '/api/admin/signatories', body: { name: 'Selva Prakash' } }])
    expect(screen.queryByAltText('Selva Prakash’s signature kept by name')).not.toBeInTheDocument()
  })

  it('shows what the server said when a change fails, and nothing when the sign-in code page takes over', async () => {
    render(<SignaturePeople />)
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
      render(<SignaturePeople />)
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
      expect(screen.getByAltText('Ada Lovelace’s signature kept by name')).toBeInTheDocument()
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
      render(<SignaturePeople />)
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
      signatures = [account({ profileId: 'a', name: 'Anita Roy', role: 'staff' })]
      render(<SignaturePeople />)
      await screen.findByText('Christy Jenisha')
      choose('Choose a picture of Selva Prakash’s signature')
      await screen.findByAltText('Preview of the cleaned signature')
      expect(row('Christy Jenisha').getByRole('button', { name: 'Remove' })).toBeDisabled()
      // A team member's saved signature is held too, so nothing changes under the picture being framed.
      expect(row('Anita Roy').getByRole('button', { name: 'Remove' })).toBeDisabled()
      expect(screen.queryByRole('button', { name: 'Add a person' })).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(opened.close).toHaveBeenCalledTimes(1))
      expect(row('Christy Jenisha').getByRole('button', { name: 'Remove' })).toBeEnabled()
      expect(row('Anita Roy').getByRole('button', { name: 'Remove' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Add a person' })).toBeInTheDocument()
    })
  })
})
