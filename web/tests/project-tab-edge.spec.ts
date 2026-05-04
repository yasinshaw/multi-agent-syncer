import { test, expect, type Page } from '@playwright/test'

const BASE_URL = 'http://localhost:3457'

test.describe('Project Tab - Edge Cases', () => {
  let page: Page
  const errors: string[] = []

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage()
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('pageerror', err => errors.push(err.message))
    await page.goto(BASE_URL)
    await page.waitForSelector('#content-area')
  })

  test.afterAll(async () => {
    await page.close()
  })

  test.beforeEach(() => { errors.length = 0 })

  test('switch global -> project -> global -> project preserves state', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const items = page.locator('.project-dropdown-item')
    if (await items.count() === 0) test.skip(true, 'No projects')
    await items.first().click()
    await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })

    const firstProjectPath = await page.locator('#project-path-input').inputValue()

    await page.click('button[data-tab="global"]')
    await page.waitForTimeout(300)
    await expect(page.locator('#project-bar')).toBeHidden()

    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    await expect(page.locator('#project-path-input')).toHaveValue(firstProjectPath)
    await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })

    expect(errors.length).toBe(0)
  })

  test('project with no agents shows helpful message', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    await page.fill('#project-path-input', '/tmp')
    await page.click('#btn-load-project')
    await page.waitForTimeout(1000)

    const emptyEl = page.locator('#empty')
    const contentEl = page.locator('#content-area')

    await expect(emptyEl).toBeVisible()
    await expect(contentEl).toBeHidden()

    const msg = await page.locator('#empty-msg').textContent()
    expect(msg).toContain('No agents detected')

    expect(errors.length).toBe(0)
  })

  test('dropdown does NOT auto-open when project already loaded', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const items = page.locator('.project-dropdown-item')
    if (await items.count() > 0) {
      await items.first().click()
      await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })
    }

    await page.click('button[data-tab="global"]')
    await page.waitForTimeout(300)
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const dropdown = page.locator('#project-dropdown')
    await expect(dropdown).toBeHidden()
  })

  test('selected project has highlight in dropdown', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const items = page.locator('.project-dropdown-item')
    if (await items.count() === 0) test.skip(true, 'No projects')

    await items.first().click()
    await page.waitForTimeout(500)

    await page.click('#btn-toggle-dropdown')
    await page.waitForTimeout(300)

    const loadedPath = await page.locator('#project-path-input').inputValue()
    const matchingItem = page.locator(`.project-dropdown-item[data-path="${loadedPath}"]`)
    if (await matchingItem.count() > 0) {
      await expect(matchingItem).toHaveClass(/active/)
    }
  })

  test('typing in path input opens dropdown and filters', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    // Path input is now also the filter input
    const pathInput = page.locator('#project-path-input')
    await pathInput.fill('quant')
    await page.waitForTimeout(300)

    // Dropdown should be open
    await expect(page.locator('#project-dropdown')).toBeVisible()

    // Items should match filter
    const dropdownItems = page.locator('.project-dropdown-item')
    for (let i = 0; i < await dropdownItems.count(); i++) {
      const p = await dropdownItems.nth(i).getAttribute('data-path')
      expect(p?.toLowerCase()).toContain('quant')
    }

    // Clear - dropdown stays open
    await pathInput.clear()
    await page.waitForTimeout(300)
  })

  test('clicking dropdown item fills path and loads project', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    // Open dropdown if not auto-opened
    const dropdown = page.locator('#project-dropdown')
    if (!await dropdown.isVisible()) {
      await page.click('#btn-toggle-dropdown')
      await page.waitForTimeout(300)
    }

    const items = page.locator('.project-dropdown-item')
    if (await items.count() === 0) test.skip(true, 'No projects')

    const dropdownPath = await items.first().getAttribute('data-path')
    await items.first().click()
    await page.waitForTimeout(500)

    const pathAfterClick = await page.locator('#project-path-input').inputValue()
    expect(pathAfterClick).toBe(dropdownPath)

    await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })
  })

  test('search clears on tab switch', async () => {
    await page.click('button[data-tab="global"]')
    await page.fill('#search', 'hookify')
    await page.waitForTimeout(300)

    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const searchValue = await page.locator('#search').inputValue()
    expect(searchValue).toBe('')
  })

  test('legend icons have pointer-events none', async () => {
    const legendIcons = page.locator('.legend-icon')
    for (let i = 0; i < await legendIcons.count(); i++) {
      const pe = await legendIcons.nth(i).evaluate(el => getComputedStyle(el).pointerEvents)
      expect(pe).toBe('none')
    }
  })

  test('no console errors during normal usage', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    // Open dropdown if not auto-opened
    const dropdown = page.locator('#project-dropdown')
    if (!await dropdown.isVisible()) {
      await page.click('#btn-toggle-dropdown')
      await page.waitForTimeout(300)
    }

    const items = page.locator('.project-dropdown-item')
    if (await items.count() > 0) {
      await items.first().click()
      await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })
    }

    await page.click('#btn-refresh')
    await page.waitForTimeout(500)
    await page.fill('#search', 'test')
    await page.waitForTimeout(300)
    await page.fill('#search', '')
    await page.waitForTimeout(300)

    expect(errors.length).toBe(0)
  })
})
