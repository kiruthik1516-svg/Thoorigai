import { test, expect, type Page } from '@playwright/test'

const aside = (page: Page) => page.locator('.app-shell-inner > aside.sidebar')
const menuButton = (page: Page) => page.getByRole('button', { name: 'Toggle navigation', exact: true })
const drawer = (page: Page) => page.getByRole('dialog', { name: 'Navigation Menu', exact: true })

test.describe('sidebar on a wide screen', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('opens the group that holds the current page and marks the page', async ({ page }) => {
    await page.goto('/attendance')
    await expect(aside(page).getByRole('button', { name: 'Students', exact: true })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    await expect(aside(page).locator('[aria-current="page"]')).toHaveText('Attendance')
    // one highlight, never two
    await expect(aside(page).locator('.nav-pill')).toHaveCount(1)
  })

  test('the fold button shrinks it to the icon rail, and a group press unfolds it again', async ({ page }) => {
    await page.goto('/students')
    await expect(aside(page)).toHaveCSS('width', '256px')
    await menuButton(page).click()
    await expect(aside(page)).toHaveCSS('width', '68px')
    // folded state survives moving to another page
    await aside(page).getByRole('link', { name: 'Dashboard', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(aside(page)).toHaveCSS('width', '68px')
    await aside(page).getByRole('button', { name: 'Students', exact: true }).click()
    await expect(aside(page)).toHaveCSS('width', '256px')
    await expect(aside(page).getByRole('button', { name: 'Students', exact: true })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  test('the folded choice is remembered after a reload, with no expanded flash', async ({ page }) => {
    await page.goto('/students')
    await menuButton(page).click()
    await expect(aside(page)).toHaveCSS('width', '68px')
    await page.reload()
    // the server renders the remembered width, so the first paint is already the rail
    await expect(aside(page)).toHaveCSS('width', '68px')
    await menuButton(page).click()
    await expect(aside(page)).toHaveCSS('width', '256px')
    await page.reload()
    await expect(aside(page)).toHaveCSS('width', '256px')
  })

  test('Ctrl+B folds and unfolds, but not while typing in a field', async ({ page }) => {
    await page.goto('/students')
    await page.keyboard.press('Control+b')
    await expect(aside(page)).toHaveCSS('width', '68px')
    await page.keyboard.press('Control+b')
    await expect(aside(page)).toHaveCSS('width', '256px')
    await page.locator('.topbar input').first().focus()
    await page.keyboard.press('Control+b')
    await expect(aside(page)).toHaveCSS('width', '256px')
  })

  test('folded labels are hidden from assistive technology but icons keep their names', async ({ page }) => {
    await page.goto('/students')
    await menuButton(page).click()
    await expect(aside(page)).toHaveCSS('width', '68px')
    await expect(aside(page).getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible()
    await expect(aside(page).getByRole('button', { name: 'Log out', exact: true })).toBeVisible()
    await expect(aside(page).locator('.nav-label:not([aria-hidden="true"])')).toHaveCount(0)
  })

  test('a many-times-pressed fold button settles on a clean width', async ({ page }) => {
    await page.goto('/students')
    for (let i = 0; i < 6; i++) await menuButton(page).click({ delay: 0 })
    await expect(async () => {
      const width = await aside(page).evaluate((el) => Math.round(el.getBoundingClientRect().width))
      expect([68, 256]).toContain(width)
    }).toPass()
  })

  test('the sidebar does not move while the next page is loading', async ({ page }) => {
    await page.goto('/students')
    await menuButton(page).click()
    await expect(aside(page)).toHaveCSS('width', '68px')
    await page.route(/_rsc=/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800))
      await route.continue().catch(() => undefined)
    })
    await aside(page).getByRole('link', { name: 'Dashboard', exact: true }).click()
    for (let i = 0; i < 10; i++) {
      expect(await aside(page).evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(68)
      await page.waitForTimeout(100)
    }
    await page.unroute(/_rsc=/)
  })

  test('shrinking below the breakpoint with the drawer open closes it; the fold choice is kept', async ({ page }) => {
    await page.goto('/students')
    await menuButton(page).click()
    await expect(aside(page)).toHaveCSS('width', '68px')
    await page.setViewportSize({ width: 800, height: 900 })
    await menuButton(page).click()
    await expect(drawer(page)).toBeVisible()
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(drawer(page)).toHaveCount(0)
    await expect(aside(page)).toHaveCSS('width', '68px')
  })
})

test.describe('sidebar at exactly 1024px', () => {
  test.use({ viewport: { width: 1024, height: 768 } })

  test('still folds to the 68px rail (the 1024px width rule must not win)', async ({ page }) => {
    await page.goto('/students')
    await expect(aside(page)).toHaveCSS('width', '220px')
    await menuButton(page).click()
    await expect(aside(page)).toHaveCSS('width', '68px')
  })
})

for (const [label, size] of [
  ['phone 390×844', { width: 390, height: 844 }],
  ['tablet portrait 834×1194', { width: 834, height: 1194 }],
  ['tablet 800×1000', { width: 800, height: 1000 }],
  ['phone sideways 932×430', { width: 932, height: 430 }],
] as const) {
  test.describe(`sidebar drawer on ${label}`, () => {
    test.use({ viewport: size })

    test('the permanent sidebar is hidden and the drawer holds the full menu', async ({ page }) => {
      await page.goto('/students')
      await expect(aside(page)).toBeHidden()
      await menuButton(page).click()
      await expect(drawer(page)).toBeVisible()
      await expect(drawer(page).getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible()
      await expect(drawer(page).getByRole('button', { name: 'Students', exact: true })).toHaveAttribute(
        'aria-expanded',
        'true',
      )
      await expect(drawer(page).getByRole('link', { name: 'Attendance', exact: true })).toBeVisible()
      await expect(drawer(page).getByRole('button', { name: 'Log out', exact: true })).toBeAttached()
    })

    test('Escape, the dimmed area and choosing a page all close it', async ({ page }) => {
      await page.goto('/students')
      await menuButton(page).click()
      await expect(drawer(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(drawer(page)).toHaveCount(0)

      await menuButton(page).click()
      await expect(drawer(page)).toBeVisible()
      await page.mouse.click(size.width - 4, Math.round(size.height / 2))
      await expect(drawer(page)).toHaveCount(0)

      await menuButton(page).click()
      await drawer(page).getByRole('link', { name: 'Attendance', exact: true }).click()
      await expect(page).toHaveURL(/\/attendance/)
      await expect(drawer(page)).toHaveCount(0)
    })
  })
}

test.describe('sidebar menus by role', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('staff see only the groups and pages their role may open', async ({ page }) => {
    await page.goto('/')
    const nav = aside(page).getByRole('navigation', { name: 'Main navigation', exact: true })
    await expect(nav.getByRole('button', { name: 'Finance', exact: true })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Reports', exact: true })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'User settings', exact: true })).toBeVisible()

    // Staff read Daily updates and the Calendar, so Team is a group for them, without the Audit Log.
    const team = nav.getByRole('button', { name: 'Team', exact: true })
    await team.click()
    await expect(team).toHaveAttribute('aria-expanded', 'true')
    await expect(nav.getByRole('link', { name: 'Daily updates', exact: true })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Calendar', exact: true })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Audit Log', exact: true })).toHaveCount(0)
  })

  test('an admin has six entries, and opening one group closes the previous one', async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL,
      storageState: 'tests/.auth/admin.json',
      viewport: { width: 1440, height: 900 },
    })
    const page = await context.newPage()
    try {
      await page.goto('/')
      const nav = aside(page).getByRole('navigation', { name: 'Main navigation', exact: true })
      await expect(nav.locator('> *')).toHaveCount(6)
      await nav.getByRole('button', { name: 'Finance', exact: true }).click()
      await expect(nav.getByRole('button', { name: 'Finance', exact: true })).toHaveAttribute('aria-expanded', 'true')
      await nav.getByRole('button', { name: 'Settings', exact: true }).click()
      await expect(nav.getByRole('button', { name: 'Finance', exact: true })).toHaveAttribute('aria-expanded', 'false')
      await expect(nav.getByRole('button', { name: 'Settings', exact: true })).toHaveAttribute('aria-expanded', 'true')
      await expect(nav.locator('ul.sub-nav')).toHaveCount(1)
    } finally {
      await context.close()
    }
  })
})
