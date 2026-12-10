import { test, expect } from '@playwright/test'
import { formatIndiaDate } from '../lib/dates'

test('staff can load a roster and mark a student present', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/attendance')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  // Only the visible panel: during navigation the page can briefly hold a second, hidden copy of the
  // marking form (seen once in CI), and a bare selector then matches two course dropdowns.
  const panel = page.locator('#panel-marking:visible')
  const course = panel.locator('select[name="courseId"]')
  await expect(course).toBeVisible()
  // A seeded course with students. The first course in the list is not safe: its seed batch has ended.
  await course.selectOption({ label: 'Professional Course' })
  await panel.locator('input[name="date"]').fill(new Date().toISOString().slice(0, 10))
  await panel.getByRole('button', { name: 'Load roster' }).click()
  // Phones show a card per student and wider screens a table row; both carry data-roster-student.
  const student = page
    .locator('[data-roster-student]:visible')
    .filter({ has: page.getByRole('button', { name: /^Present for / }) })
    .first()
  // Ended batches, and students with no class that weekday, stay hidden until asked for. Seed dates are
  // fixed, so which applies depends on the day the test runs.
  const showHidden = page.locator('[data-testid="toggle-ended-students"]:visible')
  await expect(student.or(showHidden).first()).toBeVisible()
  if (!(await student.isVisible())) await showHidden.click()
  await expect(student).toBeVisible()
  const refresh = page.waitForResponse((response) => {
    const request = response.request()
    return (
      request.method() === 'GET' &&
      request.headers()['rsc'] === '1' &&
      new URL(response.url()).pathname === '/attendance'
    )
  })
  const present = student.getByRole('button', { name: /^Present for / })
  // A retried run finds the mark from the earlier attempt, and clicking it again would clear it.
  if ((await present.getAttribute('aria-pressed')) === 'true') {
    await present.click()
    await expect(page.locator('p[role="status"]:visible')).toContainText('Attendance cleared')
  }
  await present.click()
  await expect(page.locator('p[role="status"]:visible')).toContainText('Attendance saved')
  const refreshedRoster = await refresh
  expect(refreshedRoster.ok()).toBe(true)
  // The records live on their own tab and list what this person marked.
  await page.goto('/attendance?tab=records')
  await expect(
    page
      .getByRole('heading', { name: 'Attendance records' })
      .locator('xpath=following::tbody[1]')
      .getByText(formatIndiaDate(new Date().toISOString().slice(0, 10)))
      .first(),
  ).toBeVisible()
})
