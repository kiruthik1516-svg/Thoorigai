import { test, expect } from '@playwright/test'

test('staff JWT permits assigned role capabilities and blocks financial and course management data', async ({
  playwright,
  baseURL,
}) => {
  const staff = await playwright.request.newContext({ baseURL, storageState: 'tests/.auth/staff.json' })
  try {
    const students = await staff.get('/api/students?page=1&pageSize=5')
    expect(students.status()).toBe(200)
    const payments = await staff.get('/api/payments?page=1&pageSize=5')
    expect(payments.status()).toBe(403)
    const certificates = await staff.get('/api/certificates?page=1&pageSize=5')
    expect(certificates.status()).toBe(403)
    const courses = await staff.get('/api/courses?page=1&pageSize=5')
    expect(courses.status()).toBe(403)
  } finally {
    await staff.dispose()
  }
})

test('admin can access payments, courses, certificates, and students', async ({ playwright, baseURL }) => {
  const admin = await playwright.request.newContext({ baseURL, storageState: 'tests/.auth/admin.json' })
  try {
    expect((await admin.get('/api/students?page=1&pageSize=5')).status()).toBe(200)
    expect((await admin.get('/api/payments?page=1&pageSize=5')).status()).toBe(200)
    expect((await admin.get('/api/courses?page=1&pageSize=5')).status()).toBe(200)
    expect((await admin.get('/api/certificates?page=1&pageSize=5')).status()).toBe(200)
  } finally {
    await admin.dispose()
  }
})

test('real seeded staff JWT follows the API read-permission matrix', async ({ playwright, baseURL }) => {
  const staff = await playwright.request.newContext({ baseURL, storageState: 'tests/.auth/staff.json' })
  const staffAllowed = [
    '/api/students?page=1&pageSize=5',
    '/api/attendance?page=1&pageSize=5',
    '/api/assessments?page=1&pageSize=5',
    '/api/course-materials?page=1&pageSize=5',
    '/api/reports',
    '/api/reports/export?startDate=2026-09-01&endDate=2026-09-29',
    '/api/reports/academic?startDate=2026-09-01&endDate=2026-09-29',
    '/api/session',
  ]
  const staffDenied = [
    '/api/payments?page=1&pageSize=5',
    '/api/courses?page=1&pageSize=5',
    '/api/certificates?page=1&pageSize=5',
    '/api/gst',
    '/api/admin/users',
  ]
  try {
    for (const path of staffAllowed) expect((await staff.get(path)).status(), `staff ${path}`).toBe(200)
    for (const path of staffDenied) expect((await staff.get(path)).status(), `staff ${path}`).toBe(403)
  } finally {
    await staff.dispose()
  }
})

test('anonymous JWT context receives 401 from every protected feature API', async ({ playwright, baseURL }) => {
  const anonymous = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } })
  const protectedRoutes = [
    '/api/session',
    '/api/students?page=1&pageSize=5',
    '/api/payments?page=1&pageSize=5',
    '/api/courses?page=1&pageSize=5',
    '/api/certificates?page=1&pageSize=5',
    '/api/attendance?page=1&pageSize=5',
    '/api/assessments?page=1&pageSize=5',
    '/api/course-materials?page=1&pageSize=5',
    '/api/reports',
    '/api/reports/academic?startDate=2026-09-01&endDate=2026-09-29',
    '/api/gst',
    '/api/admin/users',
  ]
  try {
    for (const path of protectedRoutes) expect((await anonymous.get(path)).status(), `anonymous ${path}`).toBe(401)
  } finally {
    await anonymous.dispose()
  }
})

test('staff opening an admin-only page are told why, not silently sent to the dashboard', async ({ browser }) => {
  const context = await browser.newContext({ storageState: 'tests/.auth/staff.json' })
  const page = await context.newPage()
  try {
    await page.goto('/audit-log')
    await expect(page).toHaveURL(/\/no-access\?section=audit&action=read$/)
    await expect(page.getByRole('heading', { name: "You don't have access to this page" })).toBeVisible()
    await expect(page.getByText('The audit log is not available to your role (Staff).')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Go to the dashboard' })).toBeVisible()
  } finally {
    await context.close()
  }
})

test('an unknown address shows the branded 404 with a way back', async ({ page }) => {
  const response = await page.goto('/this-page-does-not-exist')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Verify a credential' })).toHaveAttribute('href', '/verify')
})
