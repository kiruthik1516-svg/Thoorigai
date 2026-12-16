import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { PDFDocument } from 'pdf-lib'

/**
 * The public credential pages (/verify/[code]) in every state a visitor can meet: a valid certificate, a valid
 * invoice, the same two after they are revoked or cancelled, an unknown code and a malformed one. The
 * "temporarily unavailable" state needs the database down, so it is covered by lib/verification/lookup.test.ts.
 */

const NOT_VERIFIED = "We couldn't verify this credential"

const seriousViolations = async (page: Page) => {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  return results.violations.filter((item) => ['serious', 'critical'].includes(item.impact ?? ''))
}

/** Pages printed to PDF: one /Type /Page object per page (the /Pages tree node does not match). */
const pdfPageCount = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type\s*\/Page(?![a-z])/g)?.length ?? 0

type Issued = {
  name: string
  certificate: { id: string; certificateId: string; verificationCode: string }
  invoice: { id: string; invoice: string; verificationCode: string }
}

/** Enrols a student, pays the course fee in two instalments and issues a certificate with both signatories. */
async function issueCredentials(admin: APIRequestContext, origin: string): Promise<Issued> {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-9)
  const name = `E2E Holder ${suffix}`
  const headers = { origin, 'content-type': 'application/json' }

  const created = await admin.post('/api/students', {
    headers,
    data: {
      name,
      phone: `8${suffix}`,
      course: 'Professional Course',
      batch: '2026-06-01',
      total: 42000,
      knowledgeTags: [],
    },
  })
  expect(created.status()).toBe(201)
  const registerId = (await created.json()).data.data.registerId as number

  const enrolled = await admin.get(`/api/students?page=1&pageSize=5&search=${encodeURIComponent(name)}`)
  const fee = ((await enrolled.json()).data as Array<{ registerId: number; total: number }>).find(
    (student) => student.registerId === registerId,
  )!.total

  const pay = async (amount: number) => {
    const response = await admin.post('/api/payments', {
      headers: { ...headers, 'Idempotency-Key': `e2e-${crypto.randomUUID()}` },
      data: { studentId: registerId, amount, method: 'UPI', date: '2026-06-01' },
    })
    expect(response.status()).toBe(201)
    return (await response.json()).data as { id: string; invoice: string; verification_code: string }
  }
  const first = await pay(1000)
  await pay(fee - 1000)

  const issued = await admin.post('/api/certificates', {
    headers,
    data: {
      studentRegisterId: registerId,
      startDate: '2026-06-01',
      endDate: '2026-09-28',
      issueDate: '2026-09-29',
      skills: ['Python', 'SQL'],
      directorName: 'E2E Director',
      trainerName: 'E2E Trainer',
    },
  })
  expect(issued.status()).toBe(201)
  const certificate = (await issued.json()).data as { id: string; certificateId: string; verificationCode: string }
  expect(certificate.verificationCode).toBeTruthy()
  expect(first.verification_code).toBeTruthy()

  return {
    name,
    certificate,
    invoice: { id: first.id, invoice: first.invoice, verificationCode: first.verification_code },
  }
}

test.describe('public credential pages', () => {
  // Later tests revoke and cancel what the first ones check, so they run in order on one set of records.
  test.describe.configure({ mode: 'serial' })
  test.use({ storageState: { cookies: [], origins: [] } })

  let admin: APIRequestContext
  let issued: Issued

  test.beforeAll(async ({ playwright, baseURL }) => {
    admin = await playwright.request.newContext({ baseURL, storageState: 'tests/.auth/admin.json' })
    issued = await issueCredentials(admin, baseURL!)
  })

  test.afterAll(async () => {
    await admin?.dispose()
  })

  test('a valid certificate shows the issued certificate, its details and share actions', async ({ page }) => {
    await page.goto(`/verify/${issued.certificate.verificationCode}`)

    await expect(page.getByText('Verified certificate', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Professional Course' })).toBeVisible()
    await expect(page).toHaveTitle(new RegExp(issued.name))
    // Shared on LinkedIn and resumes, but never indexed.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)

    const artwork = page.getByRole('img', {
      name: `Certificate of completion for Professional Course, awarded to ${issued.name}`,
    })
    await expect(artwork).toBeVisible()
    for (const text of [issued.name, issued.certificate.certificateId, 'E2E Director', 'E2E Trainer']) {
      await expect(artwork).toContainText(text)
    }
    // The QR printed on the certificate is drawn on the server and points back at this page.
    await expect(artwork.locator('.cert-qr img')).toHaveAttribute('src', /^data:image\/png;base64,/)

    const details = page.locator('dl')
    await expect(details).toContainText(issued.name)
    await expect(details).toContainText(issued.certificate.certificateId)
    await expect(details).toContainText('Python')
    await expect(details).toContainText('SQL')

    const addToProfile = page.getByRole('link', { name: 'Add to LinkedIn profile (opens in a new tab)' })
    await expect(addToProfile).toHaveAttribute('target', '_blank')
    await expect(addToProfile).toHaveAttribute('rel', /noopener/)
    await expect(addToProfile).toHaveAttribute('href', /^https:\/\/www\.linkedin\.com\/profile\/add\?/)
    await page.getByRole('button', { name: 'Share' }).click()
    await expect(page.getByRole('link', { name: 'LinkedIn (opens in a new tab)', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'WhatsApp (opens in a new tab)' })).toHaveAttribute(
      'href',
      /^https:\/\/wa\.me\/\?text=/,
    )
    await expect(page.getByRole('link', { name: 'Email' })).toHaveAttribute('href', /^mailto:\?subject=/)
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Download' })).toBeVisible()

    expect(await seriousViolations(page)).toEqual([])
  })

  test('Download saves the certificate as a one-page PDF', async ({ page }) => {
    await page.goto(`/verify/${issued.certificate.verificationCode}`)

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download' }).click(),
    ])
    expect(download.suggestedFilename()).toBe(`${issued.name} - certificate.pdf`)
    const pdf = await readFile(await download.path())
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1)
  })

  test('on a phone the certificate fits the screen, under the verified banner', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto(`/verify/${issued.certificate.verificationCode}`)

    const banner = page.getByText('Verified certificate', { exact: true })
    const artwork = page.getByRole('img', { name: /^Certificate of completion/ })
    await expect(artwork).toBeVisible()
    const bannerBox = (await banner.boundingBox())!
    const artworkBox = (await artwork.boundingBox())!
    expect(bannerBox.y).toBeLessThan(artworkBox.y)
    expect(artworkBox.x).toBeGreaterThanOrEqual(0)
    expect(artworkBox.x + artworkBox.width).toBeLessThanOrEqual(360)
    // Scaled to the stage: the drawing's right edge is inside the stage, not clipped by it.
    const drawing = (await artwork.locator('.ttk-certificate').boundingBox())!
    expect(drawing.x + drawing.width).toBeLessThanOrEqual(artworkBox.x + artworkBox.width + 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

    expect(await seriousViolations(page)).toEqual([])
  })

  test('printing gives the certificate alone, on one A4 page', async ({ page }) => {
    await page.goto(`/verify/${issued.certificate.verificationCode}`)
    await expect(page.getByRole('img', { name: /^Certificate of completion/ })).toBeVisible()

    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('.cert-print-root .ttk-certificate')).toBeVisible()
    await expect(page.locator('.cert-print-root')).toContainText(issued.name)
    await expect(page.getByText('Verified certificate', { exact: true })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Download' })).toBeHidden()

    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true })
    expect(pdfPageCount(pdf)).toBe(1)
  })

  test('the share preview image renders for a valid certificate', async ({ page, request }) => {
    await page.goto(`/verify/${issued.certificate.verificationCode}`)
    const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content')
    expect(ogImage).toBeTruthy()
    const { pathname, search } = new URL(ogImage!)
    expect(pathname).toMatch(new RegExp(`^/verify/${issued.certificate.verificationCode}/opengraph-image`))
    await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200')

    const image = await request.get(`${pathname}${search}`)
    expect(image.status()).toBe(200)
    expect(image.headers()['content-type']).toBe('image/png')
    expect((await image.body()).subarray(1, 4).toString('latin1')).toBe('PNG')
  })

  test('a valid invoice shows what to compare against the paper copy', async ({ page }) => {
    await page.goto(`/verify/${issued.invoice.verificationCode}`)

    await expect(page.getByText('Verified invoice', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Invoice ${issued.invoice.invoice}`)
    const details = page.locator('dl')
    await expect(details).toContainText(issued.name)
    await expect(details).toContainText('Professional Course')
    // The amount on the invoice, GST included (so not simply the ₹1,000 paid when GST is charged on top).
    await expect(details).toContainText(/Amount paid \(incl\. GST\)₹[\d,]+\.\d{2}/)
    // An invoice shows what someone paid: nothing to post or add to a profile, so no LinkedIn links at all.
    await expect(page.getByRole('link', { name: /LinkedIn/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Download' })).toBeVisible()
    // The invoice as printed, with the fields only the full lookup returns.
    const sheet = page.getByRole('img', { name: new RegExp(`^Invoice ${issued.invoice.invoice}`) })
    await expect(sheet).toBeVisible()
    await expect(sheet).toContainText('Customer Copy')
    await expect(sheet).toContainText(issued.name)
    await expect(sheet).toContainText(/TAI-\d+/)
    await expect(sheet).toContainText('Balance to be paid')
    await expect(page.getByRole('img', { name: /^Certificate of completion/ })).toHaveCount(0)
    // Sharing an invoice offers no social network either.
    await page.getByRole('button', { name: 'Share' }).click()
    await expect(page.getByRole('link', { name: 'WhatsApp (opens in a new tab)' })).toBeVisible()
    await expect(page.getByRole('link', { name: /LinkedIn/ })).toHaveCount(0)

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download' }).click(),
    ])
    expect(download.suggestedFilename()).toBe(`${issued.name} - ${issued.invoice.invoice}.pdf`)
    expect((await PDFDocument.load(await readFile(await download.path()))).getPageCount()).toBe(1)

    expect(await seriousViolations(page)).toEqual([])
  })

  test('a revoked certificate stops verifying at once', async ({ page, baseURL }) => {
    await page.goto(`/verify/${issued.certificate.verificationCode}`)
    await expect(page.getByText('Verified certificate', { exact: true })).toBeVisible()

    const revoked = await admin.patch('/api/certificates', {
      headers: { origin: baseURL!, 'content-type': 'application/json' },
      data: { id: issued.certificate.id, reason: 'E2E revocation check' },
    })
    expect(revoked.status()).toBe(200)

    // The lookup is cached; revoking must clear it, not wait for the cache to expire.
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: NOT_VERIFIED })).toBeVisible()
    await expect(page.getByText('Verified certificate', { exact: true })).toHaveCount(0)
    await expect(page.getByText(issued.name)).toHaveCount(0)
    const api = await page.request.get(`/api/verify/${issued.certificate.verificationCode}`)
    expect((await api.json()).data).toMatchObject({ status: 'Invalid' })
  })

  test('a cancelled invoice stops verifying at once', async ({ page, baseURL }) => {
    await page.goto(`/verify/${issued.invoice.verificationCode}`)
    await expect(page.getByText('Verified invoice', { exact: true })).toBeVisible()

    const cancelled = await admin.post('/api/payments/cancel', {
      headers: { origin: baseURL!, 'content-type': 'application/json' },
      data: { paymentId: issued.invoice.id, reason: 'E2E cancellation check' },
    })
    expect(cancelled.status()).toBe(200)

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: NOT_VERIFIED })).toBeVisible()
    await expect(page.getByText(issued.name)).toHaveCount(0)
  })
})

test.describe('credential codes that do not verify', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  for (const [what, path] of [
    ['an unknown code', '/verify/NoSuchCode42'],
    ['a malformed code', '/verify/not%20a%20code!'],
  ] as const) {
    test(`${what} shows the not-verified page, kept out of search engines`, async ({ page }) => {
      const response = await page.goto(path)
      expect(response?.status()).toBe(200)
      await expect(page.getByRole('heading', { level: 1, name: NOT_VERIFIED })).toBeVisible()
      await expect(page).toHaveTitle(/Credential not verified/)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
      // The visitor can try again from here.
      await expect(page.getByRole('search', { name: 'Verify a credential' })).toBeVisible()
      expect(await seriousViolations(page)).toEqual([])
    })
  }

  test('the verify page offers a QR scanner, with the camera allowed there and nowhere else', async ({ page }) => {
    const response = await page.goto('/verify')
    expect(response?.headers()['permissions-policy']).toContain('camera=(self)')
    await expect(page.getByRole('button', { name: 'Scan QR code' })).toBeVisible()
    // Typing the code is folded away until asked for.
    await expect(page.getByLabel('Credential code or link')).toBeHidden()
    expect(await seriousViolations(page)).toEqual([])

    const elsewhere = await page.goto('/verify/NoSuchCode42')
    expect(elsewhere?.headers()['permissions-policy']).toContain('camera=()')
  })

  test('the verify form accepts a pasted link and explains a bad entry', async ({ page, baseURL }) => {
    await page.goto('/verify')
    await page.getByText('Type the code instead').click()
    expect(await seriousViolations(page)).toEqual([])

    const input = page.getByLabel('Credential code or link')
    await input.fill('not a code at all!')
    await page.getByRole('button', { name: 'Verify' }).click()
    await expect(page.getByText('That does not look like a credential code.')).toBeVisible()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(await seriousViolations(page)).toEqual([])

    await input.fill(`${baseURL}/verify/NoSuchCode42`)
    await page.getByRole('button', { name: 'Verify' }).click()
    await expect(page).toHaveURL(/\/verify\/NoSuchCode42$/)
    await expect(page.getByRole('heading', { level: 1, name: NOT_VERIFIED })).toBeVisible()
  })
})
