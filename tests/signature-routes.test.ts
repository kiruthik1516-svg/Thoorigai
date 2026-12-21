import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
// The handlers are called directly (signing in, CSRF, rate limits and MFA are covered by the withApi tests); what each
// route declares to withApi (who may call it, the body, the code check) is kept on the handler to be checked here, and
// an error a handler throws is answered the way withApi answers it.
vi.mock('@/lib/http/handler', async () => {
  const { AppError } = await import('@/lib/http/errors')
  return {
    withApi: (options: unknown, handler: (context: unknown) => unknown) =>
      Object.assign(
        async (context: unknown) => {
          try {
            const result = await handler(context)
            return result instanceof Response ? result : Response.json({ data: result })
          } catch (error) {
            if (error instanceof AppError) {
              return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status })
            }
            return Response.json(
              { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } },
              { status: 500 },
            )
          }
        },
        { options },
      ),
  }
})
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
vi.mock('@sentry/nextjs', () => ({ withScope: vi.fn(), captureException: vi.fn() }))

import { GET as listSignatures } from '@/app/api/signatures/route'
import { DELETE as removeOwn, GET as getOwn, PUT as saveOwn } from '@/app/api/user/signature/route'
import { DELETE as removeAny, GET as listForAdmin, PATCH as approve } from '@/app/api/admin/signatures/route'
import { DELETE as removePerson, GET as listPeople, PUT as savePerson } from '@/app/api/admin/signatories/route'
import { encodePngDataUrl } from '@/lib/signature/encode'

type Route = ((context: Record<string, unknown>) => Promise<Response>) & {
  options: { roles: string[]; recentMfa?: boolean; userRateLimit?: { limit: number }; body?: { safeParse: Function } }
}
const route = (handler: unknown) => handler as Route

type DbError = { code?: string; message: string } | null
const state = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
  failTable: null as string | null,
  rpcCalls: [] as { fn: string; args: unknown }[],
  rpcError: null as DbError,
}))

const query = (table: string) => {
  const result = () =>
    state.failTable === table
      ? { data: null, error: { message: 'relation exploded', code: 'XX000' } }
      : { data: state.tables[table] ?? null, error: null }
  const q: Record<string, unknown> = {}
  for (const method of ['select', 'eq', 'is', 'order']) q[method] = () => q
  q.maybeSingle = async () => result()
  q.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result()).then(resolve, reject)
  return q
}
const supabase = {
  from: (table: string) => query(table),
  rpc: async (fn: string, args: unknown) => {
    state.rpcCalls.push({ fn, args })
    return { error: state.rpcError }
  },
}
const asUser = { supabase, user: { id: 'u-me' } }

const row = (over: Record<string, unknown> = {}) => ({
  image: 'data:image/png;base64,AAAA',
  width: 300,
  height: 100,
  status: 'approved',
  for_invoice: true,
  for_certificate: false,
  for_log_sheet: true,
  updated_at: '2026-12-21T10:00:00Z',
  ...over,
})

/** A signature-shaped PNG, made the way the browser makes it. */
async function pngDataUrl(width = 120, height = 40) {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let x = 10; x < width - 10; x++) {
    const o = (20 * width + x) * 4
    rgba.set([22, 36, 100, 255], o)
  }
  return encodePngDataUrl(rgba, width, height)
}

beforeEach(() => {
  state.tables = {}
  state.failTable = null
  state.rpcCalls = []
  state.rpcError = null
})

describe('/api/user/signature', () => {
  it('is for any signed-in team member, and saving or removing needs a recent code', () => {
    expect(route(getOwn).options.roles).toEqual(['admin', 'moderator', 'staff'])
    expect(route(saveOwn).options).toMatchObject({ recentMfa: true, userRateLimit: { limit: 10 } })
    expect(route(removeOwn).options).toMatchObject({ recentMfa: true })
    expect(route(saveOwn).options.roles).toEqual(['admin', 'moderator', 'staff'])
  })

  it('GET answers the own signature, or null', async () => {
    state.tables.user_signatures = row()
    expect(await (await route(getOwn)(asUser)).json()).toEqual({
      data: {
        signature: {
          image: 'data:image/png;base64,AAAA',
          width: 300,
          height: 100,
          status: 'approved',
          forInvoice: true,
          forCertificate: false,
          forLogSheet: true,
          updatedAt: '2026-12-21T10:00:00Z',
        },
      },
    })
    state.tables.user_signatures = null
    expect(await (await route(getOwn)(asUser)).json()).toEqual({ data: { signature: null } })
  })

  it('PUT stores the cleaned picture through the database function, with the size the server read', async () => {
    const image = await pngDataUrl(120, 40)
    state.tables.user_signatures = row({ status: 'pending', for_invoice: false })
    const res = await route(saveOwn)({ ...asUser, body: { image } })
    expect(res.status).toBe(200)
    expect(state.rpcCalls).toEqual([{ fn: 'save_my_signature', args: { p_image: image, p_width: 120, p_height: 40 } }])
    expect((await res.json()).data.signature.status).toBe('pending')
  })

  it('PUT rebuilds the file and drops anything extra it carried', async () => {
    const image = await pngDataUrl()
    // A text part is added after the header: it must not be stored.
    const bytes = Buffer.from(image.split(',')[1], 'base64')
    const { crc32 } = await import('@/lib/security/png')
    const type = Buffer.from('tEXt')
    const body = Buffer.concat([type, Buffer.from('Comment\0secret location')])
    const part = Buffer.alloc(12 + body.length - 4)
    part.writeUInt32BE(body.length - 4, 0)
    body.copy(part, 4)
    part.writeUInt32BE(crc32(new Uint8Array(body)), 8 + body.length - 4)
    const withText = Buffer.concat([bytes.subarray(0, 33), part, bytes.subarray(33)])

    await route(saveOwn)({ ...asUser, body: { image: `data:image/png;base64,${withText.toString('base64')}` } })
    const sent = (state.rpcCalls[0].args as { p_image: string }).p_image
    expect(Buffer.from(sent.split(',')[1], 'base64').includes(Buffer.from('secret'))).toBe(false)
    expect(sent).toBe(image)
  })

  it('PUT refuses what is not a signature picture, without calling the database', async () => {
    for (const image of ['data:image/jpeg;base64,/9j/4AAQ', 'hello', 'data:image/png;base64,AAAA']) {
      const res = await route(saveOwn)({ ...asUser, body: { image } })
      expect(res.status).toBe(400)
    }
    expect(state.rpcCalls).toHaveLength(0)
  })

  it('PUT answers what the database said without its wording of unexpected errors', async () => {
    const image = await pngDataUrl()
    state.rpcError = { code: '22023', message: 'The signature must be a PNG image under 400 KB' }
    expect((await route(saveOwn)({ ...asUser, body: { image } })).status).toBe(400)
    state.rpcError = { code: '42501', message: 'permission denied for table user_signatures' }
    const forbidden = await route(saveOwn)({ ...asUser, body: { image } })
    expect(forbidden.status).toBe(403)
    expect(JSON.stringify(await forbidden.json())).not.toContain('user_signatures')
    state.rpcError = { code: 'XX000', message: 'relation exploded' }
    const broken = await route(saveOwn)({ ...asUser, body: { image } })
    expect(broken.status).toBe(500)
    expect(JSON.stringify(await broken.json())).not.toContain('exploded')
  })

  it('DELETE removes the signed-in person’s own, never anyone else’s', async () => {
    const res = await route(removeOwn)(asUser)
    expect(res.status).toBe(200)
    expect(state.rpcCalls).toEqual([{ fn: 'remove_signature', args: { p_profile_id: 'u-me' } }])
    expect((await res.json()).data).toEqual({ signature: null })
  })

  it('DELETE with nothing to remove is a 404', async () => {
    state.rpcError = { code: 'P0002', message: 'Signature not found' }
    expect((await route(removeOwn)(asUser)).status).toBe(404)
  })
})

describe('/api/admin/signatures', () => {
  const id = '33333333-3333-4333-8333-333333333333'

  it('is admin only, and changes need a recent code', () => {
    for (const handler of [listForAdmin, approve, removeAny]) expect(route(handler).options.roles).toEqual(['admin'])
    expect(route(approve).options.recentMfa).toBe(true)
    expect(route(removeAny).options.recentMfa).toBe(true)
  })

  it('GET lists the ones waiting first, with the documents an older signature of the same name is on', async () => {
    state.tables.user_signatures = [
      { ...row(), profile_id: 'b', profiles: { full_name: 'Zara Ali', role: 'moderator' } },
      {
        ...row({ status: 'pending', for_invoice: false }),
        profile_id: 'c',
        profiles: { full_name: 'Pravin Kumar', role: 'moderator' },
      },
      { ...row({ status: 'pending' }), profile_id: 'a', profiles: { full_name: 'Anita Roy', role: 'staff' } },
    ]
    state.tables.signatories = [
      { name: 'Pravin  KUMAR', document: 'certificate' },
      { name: 'Someone Else', document: 'invoice' },
    ]
    const { signatures } = (await (await route(listForAdmin)(asUser)).json()).data
    expect(signatures.map((s: { name: string }) => s.name)).toEqual(['Anita Roy', 'Pravin Kumar', 'Zara Ali'])
    expect(signatures[1]).toMatchObject({
      profileId: 'c',
      role: 'moderator',
      status: 'pending',
      olderDocuments: ['certificate'],
    })
    expect(signatures[0].olderDocuments).toEqual([])
  })

  it('GET fails without leaking the database error', async () => {
    state.failTable = 'user_signatures'
    const res = await route(listForAdmin)(asUser)
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('exploded')
  })

  it('PATCH approves with the documents chosen', async () => {
    const body = { profileId: id, forInvoice: false, forCertificate: true, forLogSheet: true }
    const res = await route(approve)({ ...asUser, body })
    expect(res.status).toBe(200)
    expect(state.rpcCalls).toEqual([
      {
        fn: 'approve_signature',
        args: { p_profile_id: id, p_for_invoice: false, p_for_certificate: true, p_for_log_sheet: true },
      },
    ])
  })

  it('PATCH and DELETE need a real id, and PATCH needs all three choices', () => {
    const body = route(approve).options.body!
    expect(body.safeParse({ profileId: id, forInvoice: true, forCertificate: true, forLogSheet: true }).success).toBe(
      true,
    )
    expect(
      body.safeParse({ profileId: 'nope', forInvoice: true, forCertificate: true, forLogSheet: true }).success,
    ).toBe(false)
    expect(body.safeParse({ profileId: id, forInvoice: true, forCertificate: true }).success).toBe(false)
    expect(body.safeParse({ profileId: id, forInvoice: 'yes', forCertificate: true, forLogSheet: true }).success).toBe(
      false,
    )
    const removeBody = route(removeAny).options.body!
    expect(removeBody.safeParse({ profileId: id }).success).toBe(true)
    expect(removeBody.safeParse({ profileId: 'nope' }).success).toBe(false)
  })

  it('PATCH and DELETE answer a missing signature as not found', async () => {
    state.rpcError = { code: 'P0002', message: 'Signature not found' }
    expect(
      (
        await route(approve)({
          ...asUser,
          body: { profileId: id, forInvoice: true, forCertificate: true, forLogSheet: true },
        })
      ).status,
    ).toBe(404)
    expect((await route(removeAny)({ ...asUser, body: { profileId: id } })).status).toBe(404)
  })

  it('DELETE removes the chosen person’s signature', async () => {
    expect((await route(removeAny)({ ...asUser, body: { profileId: id } })).status).toBe(200)
    expect(state.rpcCalls).toEqual([{ fn: 'remove_signature', args: { p_profile_id: id } }])
  })

  it('a non-admin refused by the database is a 403', async () => {
    state.rpcError = { code: '42501', message: 'Admin access is required' }
    expect((await route(removeAny)({ ...asUser, body: { profileId: id } })).status).toBe(403)
  })
})

describe('/api/admin/signatories', () => {
  it('is admin only, and changes need a recent code and are rate limited', () => {
    for (const handler of [listPeople, savePerson, removePerson])
      expect(route(handler).options.roles).toEqual(['admin'])
    expect(route(savePerson).options).toMatchObject({ recentMfa: true, userRateLimit: { limit: 20 } })
    expect(route(removePerson).options).toMatchObject({ recentMfa: true, userRateLimit: { limit: 20 } })
  })

  it('GET groups the older signatures by person, and says who has an account and whose own signature replaces them', async () => {
    state.tables.signatories = [
      { name: 'Selva Prakash', document: 'invoice', image: 'data:image/png;base64,selva' },
      { name: 'Kokila M', document: 'invoice', image: 'data:image/png;base64,kokila' },
      { name: 'Kokila  M', document: 'certificate', image: 'data:image/png;base64,kokila2' },
    ]
    state.tables.user_signatures = [
      {
        profile_id: 'p1',
        image: 'data:image/png;base64,own',
        for_invoice: true,
        for_certificate: false,
        for_log_sheet: true,
        profiles: { full_name: ' Kokila M ' },
      },
    ]
    state.tables.profiles = [{ full_name: 'Kokila M' }, { full_name: null }, { full_name: 'Someone Else' }]
    const { people } = (await (await route(listPeople)(asUser)).json()).data
    expect(people).toEqual([
      {
        name: 'Kokila M',
        image: 'data:image/png;base64,kokila',
        forInvoice: true,
        forCertificate: true,
        hasAccount: true,
        replacedOn: ['invoice'],
      },
      {
        name: 'Selva Prakash',
        image: 'data:image/png;base64,selva',
        forInvoice: true,
        forCertificate: false,
        hasAccount: false,
        replacedOn: [],
      },
    ])
  })

  it('GET is an empty list when nobody is kept by name, and fails without leaking the database error', async () => {
    expect((await (await route(listPeople)(asUser)).json()).data).toEqual({ people: [] })
    for (const table of ['signatories', 'user_signatures', 'profiles']) {
      state.failTable = table
      const res = await route(listPeople)(asUser)
      expect(res.status).toBe(500)
      expect(JSON.stringify(await res.json())).not.toContain('exploded')
    }
  })

  it('PUT stores the cleaned picture for the person, with the documents chosen', async () => {
    const image = await pngDataUrl(120, 40)
    const res = await route(savePerson)({
      ...asUser,
      body: { name: 'Christy Jenisha', image, forInvoice: false, forCertificate: true },
    })
    expect(res.status).toBe(200)
    expect(state.rpcCalls).toEqual([
      {
        fn: 'save_signatory',
        args: { p_name: 'Christy Jenisha', p_for_invoice: false, p_for_certificate: true, p_image: image },
      },
    ])
  })

  it('PUT with no picture only changes the documents, and leaves the picture out of the call', async () => {
    await route(savePerson)({
      ...asUser,
      body: { name: 'Christy Jenisha', forInvoice: true, forCertificate: true },
    })
    expect(state.rpcCalls).toEqual([
      { fn: 'save_signatory', args: { p_name: 'Christy Jenisha', p_for_invoice: true, p_for_certificate: true } },
    ])
  })

  it('PUT rebuilds the file, and refuses what is not a signature picture without calling the database', async () => {
    const image = await pngDataUrl()
    await route(savePerson)({ ...asUser, body: { name: 'A B', image, forInvoice: true, forCertificate: false } })
    expect((state.rpcCalls[0].args as { p_image: string }).p_image).toBe(image)
    state.rpcCalls = []
    for (const bad of ['data:image/jpeg;base64,/9j/4AAQ', 'hello', 'data:image/png;base64,AAAA']) {
      const res = await route(savePerson)({
        ...asUser,
        body: { name: 'A B', image: bad, forInvoice: true, forCertificate: false },
      })
      expect(res.status).toBe(400)
    }
    expect(state.rpcCalls).toHaveLength(0)
  })

  it('PUT and DELETE need a name, tidy it, and PUT needs both switches', () => {
    const save = route(savePerson).options.body!
    const parsed = save.safeParse({ name: '  Ada   Lovelace ', forInvoice: true, forCertificate: false }) as {
      success: boolean
      data: { name: string }
    }
    expect(parsed.success).toBe(true)
    expect(parsed.data.name).toBe('Ada Lovelace')
    expect(save.safeParse({ name: '   ', forInvoice: true, forCertificate: false }).success).toBe(false)
    expect(save.safeParse({ name: 'x'.repeat(101), forInvoice: true, forCertificate: false }).success).toBe(false)
    expect(save.safeParse({ name: 'Ada', forInvoice: true }).success).toBe(false)
    expect(save.safeParse({ name: 'Ada', forInvoice: 'yes', forCertificate: false }).success).toBe(false)
    const remove = route(removePerson).options.body!
    expect(remove.safeParse({ name: 'Ada' }).success).toBe(true)
    expect(remove.safeParse({ name: '' }).success).toBe(false)
    expect(remove.safeParse({}).success).toBe(false)
  })

  it('answers what the database said, without its wording of unexpected errors', async () => {
    const body = { name: 'Ada', forInvoice: true, forCertificate: false }
    state.rpcError = { code: '22023', message: 'Choose a picture of the signature' }
    const refused = await route(savePerson)({ ...asUser, body })
    expect(refused.status).toBe(400)
    expect(JSON.stringify(await refused.json())).toContain('Choose a picture of the signature')
    state.rpcError = { code: '42501', message: 'permission denied for table signatories' }
    const forbidden = await route(savePerson)({ ...asUser, body })
    expect(forbidden.status).toBe(403)
    expect(JSON.stringify(await forbidden.json())).not.toContain('signatories')
    state.rpcError = { code: 'XX000', message: 'relation exploded' }
    const broken = await route(savePerson)({ ...asUser, body })
    expect(broken.status).toBe(500)
    expect(JSON.stringify(await broken.json())).not.toContain('exploded')
  })

  it('DELETE removes the person, and a missing one is a 404', async () => {
    expect((await route(removePerson)({ ...asUser, body: { name: 'Ada' } })).status).toBe(200)
    expect(state.rpcCalls).toEqual([{ fn: 'remove_signatory', args: { p_name: 'Ada' } }])
    state.rpcError = { code: 'P0002', message: 'Signature not found' }
    expect((await route(removePerson)({ ...asUser, body: { name: 'Ada' } })).status).toBe(404)
  })
})

describe('GET /api/signatures', () => {
  it('is for the people who print documents, as before', () => {
    expect(route(listSignatures).options.roles).toEqual(['admin', 'moderator'])
  })

  it('lists the older signatures with the approved ones people saved, one entry for each document it is on', async () => {
    state.tables.signatories = [
      { name: 'Selva Prakash', document: 'invoice', image: 'data:image/png;base64,selva' },
      { name: 'Pravin Kumar', document: 'certificate', image: 'data:image/png;base64,pravin-old' },
    ]
    state.tables.user_signatures = [
      {
        profile_id: 'p1',
        image: 'data:image/png;base64,pravin-new',
        for_invoice: false,
        for_certificate: true,
        for_log_sheet: true,
        profiles: { full_name: '  Pravin Kumar ' },
      },
      {
        profile_id: 'p2',
        image: 'data:image/png;base64,nameless',
        for_invoice: true,
        for_certificate: true,
        for_log_sheet: true,
        profiles: { full_name: '  ' },
      },
    ]
    const res = await route(listSignatures)(asUser)
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    const { data } = await res.json()
    expect(data).toEqual([
      { name: 'Selva Prakash', document: 'invoice', image: 'data:image/png;base64,selva' },
      { name: 'Pravin Kumar', document: 'certificate', image: 'data:image/png;base64,pravin-new', profileId: 'p1' },
      { name: 'Pravin Kumar', document: 'log-sheet', image: 'data:image/png;base64,pravin-new', profileId: 'p1' },
    ])
  })

  it('still answers with the older signatures when nobody has saved their own', async () => {
    state.tables.signatories = [{ name: 'Selva Prakash', document: 'invoice', image: 'data:image/png;base64,selva' }]
    expect((await (await route(listSignatures)(asUser)).json()).data).toHaveLength(1)
  })

  it('fails without leaking the database error', async () => {
    for (const table of ['signatories', 'user_signatures']) {
      state.failTable = table
      const res = await route(listSignatures)(asUser)
      expect(res.status).toBe(500)
      expect(JSON.stringify(await res.json())).not.toContain('exploded')
    }
  })
})
