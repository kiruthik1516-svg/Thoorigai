import { test, expect } from '@playwright/test'

test('staff can load a roster and mark a student present', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/attendance')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  // Only the visible panel: during navigation the page can briefly hold a second, hidden copy of the
  // marking form (seen once in CI), and a bare selector then matches two course dropdowns.
  const panel = page.locator('#panel-marking:visible')
  const course = panel.locator('select[name="courseId"]')
  await expect(course).toBeVisible()
  const options = await course.locator('option').count()
  expect(options).toBeGreaterThan(1)
  await course.selectOption({ index: 1 })
  await panel.locator('input[name="date"]').fill(new Date().toISOString().slice(0, 10))
  await panel.getByRole('button', { name: 'Load roster' }).click()
  // Phones show a card per student and wider screens a table row; both carry data-roster-student.
  const student = page
    .locator('[data-roster-student]:visible')
    .filter({ has: page.getByRole('button', { name: /^Present for / }) })
    .first()
  await expect(student).toBeVisible()
  const refresh = page.waitForResponse((response) => {
    const request = response.request()
    return (
      request.method() === 'GET' &&
      request.headers()['rsc'] === '1' &&
      new URL(response.url()).pathname === '/attendance'
    )
  })
  await student.getByRole('button', { name: /^Present for / }).click()
  await expect(page.locator('p[role="status"]:visible')).toContainText('Attendance saved')
  const refreshedRoster = await refresh
  expect(refreshedRoster.ok()).toBe(true)
  // The records live on their own tab and list what this person marked.
  await page.goto('/attendance?tab=records')
  await expect(
    page
      .getByRole('heading', { name: 'Attendance records' })
      .locator('xpath=following::tbody[1]')
      // Records show the day as "Tue, 8 Dec 2026".
      .getByText(
        new Date().toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'Asia/Kolkata',
        }),
      )
      .first(),
  ).toBeVisible()
})
