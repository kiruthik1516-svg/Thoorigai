import { test, expect } from '@playwright/test'

// The daily update flow end to end: a staff member posts, an admin finds it in the team view and marks it seen.
// Runs as the seeded staff session (playwright.config.ts); the admin uses a second browser context.
test('staff post a daily update and an admin marks it as seen', async ({ page, browser, baseURL }) => {
  const text = `E2E: took the morning batch ${Date.now()}`

  await page.goto('/daily-updates')
  await page.getByLabel(/What I did/).fill(text)
  await page.getByRole('button', { name: /^(Post update|Save changes)$/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Update saved.' })).toBeVisible()

  const context = await browser.newContext({ baseURL, storageState: 'tests/.auth/admin.json' })
  const admin = await context.newPage()
  try {
    await admin.goto('/daily-updates?view=team')
    const card = admin.locator('article').filter({ hasText: text })
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: /Mark as seen/ }).click()
    await expect(card.getByText(/Seen by \S/)).toBeVisible()

    // The week grid: Monday to Saturday for everyone (a Sunday update is not in it, so only the grid is checked).
    await admin.getByRole('link', { name: 'Week', exact: true }).click()
    await expect(admin.getByRole('heading', { name: /^Week of / })).toBeVisible()
    await expect(admin.getByRole('table')).toBeVisible()
    await expect(admin.getByRole('columnheader')).toHaveCount(7)
  } finally {
    await context.close()
  }
})

test('staff cannot open the team view', async ({ page }) => {
  await page.goto('/daily-updates?view=team')
  await expect(page.getByRole('heading', { name: 'Your update' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Team' })).toHaveCount(0)
})
