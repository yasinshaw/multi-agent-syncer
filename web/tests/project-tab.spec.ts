import { test, expect, type Page } from '@playwright/test'

const BASE_URL = 'http://localhost:3457'

test.describe('Project Tab', () => {
  let page: Page

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage()
    await page.goto(BASE_URL)
    await page.waitForSelector('#content-area')
  })

  test.afterAll(async () => {
    await page.close()
  })

  test('should switch to Project tab and show project bar', async () => {
    await page.click('button[data-tab="project"]')
    await expect(page.locator('#project-bar')).toBeVisible()
    await expect(page.locator('.tab.active')).toHaveAttribute('data-tab', 'project')
  })

  test('dropdown does NOT auto-open when default project is configured', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)
    // Server started with --project, so dropdown should not auto-open
    const dropdown = page.locator('#project-dropdown')
    expect(await dropdown.isVisible()).toBeFalsy()
  })

  test('should NOT auto-open dropdown when project is already loaded', async () => {
    // First load a project
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)
    const items = page.locator('.project-dropdown-item')
    if (await items.count() > 0) {
      await items.first().click()
      await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })
    }

    // Switch away and back
    await page.click('button[data-tab="global"]')
    await page.waitForTimeout(300)
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const dropdown = page.locator('#project-dropdown')
    const isVisible = await dropdown.isVisible()
    expect(isVisible).toBeFalsy()
  })

  test('should filter projects by typing in path input (opens dropdown)', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    // Type in the path input - this should open dropdown and filter
    const pathInput = page.locator('#project-path-input')
    await pathInput.fill('quant')
    await page.waitForTimeout(300)

    // Dropdown should be open
    const dropdown = page.locator('#project-dropdown')
    await expect(dropdown).toBeVisible()

    // All visible items should contain 'quant'
    const items = page.locator('.project-dropdown-item')
    const count = await items.count()
    for (let i = 0; i < count; i++) {
      const p = await items.nth(i).getAttribute('data-path')
      expect(p?.toLowerCase()).toContain('quant')
    }

    // Clear filter
    await pathInput.clear()
    await page.waitForTimeout(300)
  })

  test('should select project from dropdown and load', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    // Open dropdown if not auto-opened
    const dropdown = page.locator('#project-dropdown')
    if (!await dropdown.isVisible()) {
      await page.click('#btn-toggle-dropdown')
      await page.waitForTimeout(300)
    }

    const items = page.locator('.project-dropdown-item')
    const count = await items.count()
    if (count === 0) {
      test.skip(true, 'No detected projects')
    }

    const firstPath = await items.first().getAttribute('data-path')
    await items.first().click()

    await expect(page.locator('#project-path-input')).toHaveValue(firstPath!)
    await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })
  })

  test('should highlight selected project in dropdown', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    // Open dropdown via toggle button (since project is already loaded)
    await page.click('#btn-toggle-dropdown')
    await page.waitForTimeout(300)

    const items = page.locator('.project-dropdown-item')
    if (await items.count() === 0) test.skip(true, 'No projects')

    // The currently loaded project should have 'active' class
    const loadedPath = await page.locator('#project-path-input').inputValue()
    const matchingItem = page.locator(`.project-dropdown-item[data-path="${loadedPath}"]`)
    if (await matchingItem.count() > 0) {
      await expect(matchingItem).toHaveClass(/active/)
    }
  })

  test('should validate project path - invalid path', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    await page.fill('#project-path-input', '/nonexistent/path/that/does/not/exist')
    await page.click('#btn-load-project')

    await page.waitForTimeout(500)
    const toast = page.locator('.toast.error, .toast')
    expect(await toast.count()).toBeGreaterThan(0)
  })

  test('should validate project path - empty path', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    await page.fill('#project-path-input', '')
    await page.click('#btn-load-project')

    await page.waitForTimeout(500)
    const toast = page.locator('.toast.error, .toast')
    expect(await toast.count()).toBeGreaterThan(0)
  })

  test('should load valid project path via Enter key', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    await page.fill('#project-path-input', '/Users/yasin/code/quant2')
    await page.press('#project-path-input', 'Enter')

    await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })
  })

  test('should have browse button visible in project bar', async () => {
    await page.click('button[data-tab="project"]')
    await expect(page.locator('#btn-browse-project')).toBeVisible()
  })

  test('should toggle dropdown with button', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const dropdown = page.locator('#project-dropdown')
    const toggleBtn = page.locator('#btn-toggle-dropdown')

    if (await dropdown.isVisible()) {
      await toggleBtn.click()
      await expect(dropdown).toBeHidden()
    }

    await toggleBtn.click()
    await expect(dropdown).toBeVisible()

    await toggleBtn.click()
    await expect(dropdown).toBeHidden()
  })

  test('should close dropdown when clicking outside', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const dropdown = page.locator('#project-dropdown')
    if (!await dropdown.isVisible()) {
      await page.click('#btn-toggle-dropdown')
      await expect(dropdown).toBeVisible()
    }

    await page.click('h1')
    await expect(dropdown).toBeHidden()
  })

  test('should show no-agents message for project without agent dirs', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    await page.fill('#project-path-input', '/tmp')
    await page.click('#btn-load-project')
    await page.waitForTimeout(1000)

    const emptyEl = page.locator('#empty')
    const emptyMsg = await page.locator('#empty-msg').textContent()
    await expect(emptyEl).toBeVisible()
    expect(emptyMsg).toContain('No agents detected')
  })

  test('should show skill matrix after loading project', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const items = page.locator('.project-dropdown-item')
    if (await items.count() === 0) test.skip(true, 'No detected projects')

    await items.first().click()
    await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })

    const rows = page.locator('#matrix tbody tr')
    expect(await rows.count()).toBeGreaterThan(0)
  })

  test('should sync/unsync skills in project mode', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const items = page.locator('.project-dropdown-item')
    if (await items.count() === 0) test.skip(true, 'No detected projects')

    await items.first().click()
    await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })

    const firstCheckbox = page.locator('.skill-checkbox').first()
    if (await firstCheckbox.count() === 0) test.skip(true, 'No skills')

    await firstCheckbox.check()
    await expect(page.locator('#btn-sync-selected')).toBeEnabled()
    await expect(page.locator('#btn-remove-selected')).toBeEnabled()
  })

  test('should search skills in project mode', async () => {
    await page.click('button[data-tab="project"]')
    await page.waitForTimeout(500)

    const items = page.locator('.project-dropdown-item')
    if (await items.count() === 0) test.skip(true, 'No detected projects')

    await items.first().click()
    await page.waitForSelector('#content-area', { state: 'visible', timeout: 5000 })

    const searchInput = page.locator('#search')
    await searchInput.fill('tavily')
    await page.waitForTimeout(300)

    const visibleSkills = page.locator('.skill-name-text')
    for (let i = 0; i < await visibleSkills.count(); i++) {
      expect((await visibleSkills.nth(i).textContent())?.toLowerCase()).toContain('tavily')
    }

    await searchInput.clear()
    await page.waitForTimeout(300)
  })

})
