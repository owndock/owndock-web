import { expect, test } from '@playwright/test'

import { installAuthenticatedFixtures } from './hermetic-fixtures'
import { capturePageDiagnostics } from './page-diagnostics'

const surfaces = [
  { name: 'overview', path: '/overview', heading: '运行总览' },
  { name: 'ops-tools', path: '/ops-tools', heading: '诊断工具' },
  { name: 'monitoring', path: '/monitoring', heading: '监控' },
  { name: 'service-overview', path: '/monitoring/services/application-1?project_id=project-1&range=1h', heading: 'Payments API' },
  { name: 'logs', path: '/logs', heading: '日志' },
  { name: 'traces', path: '/traces', heading: '链路追踪' },
  { name: 'alerts', path: '/alerts', heading: '告警中心' },
  { name: 'terminal', path: '/terminal', heading: '在线终端' },
] as const

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
})

for (const surface of surfaces) {
  test(`${surface.name} visual baseline`, async ({ page }) => {
    await installAuthenticatedFixtures(page)
    const diagnostics = capturePageDiagnostics(page)
    await page.goto(surface.path)
    await expect(page.getByRole('heading', { name: surface.heading, exact: true })).toBeVisible()
    if (surface.name === 'ops-tools') {
      await expect(page.locator('.ops-tool-card')).toHaveCount(10)
      await expect(page.locator('.ops-tool-card').filter({ hasText: '告警处置' })).toBeVisible()
    }
    await expect(page).toHaveScreenshot(`${surface.name}.png`, {
      animations: 'disabled',
      timeout: 15_000,
      fullPage: true,
      maxDiffPixelRatio: 0.005,
    })
    expect(diagnostics).toEqual([])
  })
}

for (const surface of [
  { name: 'deployments-light', path: '/projects/project-1/deployments', heading: 'Deployments', width: 1440 },
  { name: 'tasks-mobile', path: '/tasks', heading: 'Background tasks', width: 390 },
  { name: 'pipeline-light', path: '/projects/project-1/build-configurations?application_id=application-1', heading: 'Pipelines', width: 1280 },
]) {
  test(surface.name + ' visual baseline', async ({ page }) => {
    await installAuthenticatedFixtures(page)
    const diagnostics = capturePageDiagnostics(page)
    await page.addInitScript(() => {
      localStorage.setItem('owndock.theme', 'light')
      sessionStorage.setItem('owndock.locale', 'en-US')
    })
    await page.setViewportSize({ width: surface.width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(surface.path)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(page.getByRole('heading', { name: surface.heading, exact: true })).toBeVisible()
    await expect(page.getByRole('columnheader').first()).toBeVisible()
    // The header renders before the API has populated the table.
    if (surface.name === 'pipeline-light') {
      await expect(page.getByRole('button', { name: 'Payments image', exact: true })).toBeVisible()
      await expect(page.getByRole('cell', { name: 'Payments source', exact: true })).toBeVisible()
    } else if (surface.name === 'deployments-light') {
      await expect(page.getByRole('cell', { name: 'Production', exact: true })).toBeVisible()
      await expect(page.getByRole('cell', { name: 'Primary target', exact: true })).toBeVisible()
    } else {
      await expect(page.locator('.task-status')).toBeVisible()
    }
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    })
    await expect(page.locator('.ant-spin-spinning')).toHaveCount(0)
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(surface.width)
    await expect(page).toHaveScreenshot(surface.name + '.png', {
      animations: 'disabled', timeout: 15000, maxDiffPixelRatio: 0.005,
    })
    expect(diagnostics).toEqual([])
  })
}

test('login visual baseline', async ({ page }) => {
  await installAuthenticatedFixtures(page, { seedSession: false })
  await page.setViewportSize({ width: 1280, height: 860 })
  await page.goto('/login')
  await expect(page.getByLabel('邮箱')).toBeVisible()
  await expect(page).toHaveScreenshot('login.png', { animations: 'disabled', maxDiffPixelRatio: 0.005 })
})
