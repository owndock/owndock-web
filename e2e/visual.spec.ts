import { expect, test } from '@playwright/test'

import { installAuthenticatedFixtures } from './hermetic-fixtures'
import { capturePageDiagnostics } from './page-diagnostics'

const surfaces = [
  { name: 'overview', path: '/overview', heading: '交付总览' },
  { name: 'ops-tools', path: '/ops-tools', heading: 'Ops 工具' },
  { name: 'monitoring', path: '/monitoring', heading: '监控' },
  { name: 'service-overview', path: '/monitoring/services/application-1?project_id=project-1&range=1h', heading: 'Payments API' },
  { name: 'logs', path: '/logs', heading: '日志' },
  { name: 'traces', path: '/traces', heading: '链路追踪' },
  { name: 'alerts', path: '/alerts', heading: '告警中心' },
  { name: 'terminal', path: '/terminal', heading: '受限终端' },
] as const

test.beforeEach(async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.setViewportSize({ width: 1440, height: 1000 })
})

for (const surface of surfaces) {
  test(`${surface.name} visual baseline`, async ({ page }) => {
    const diagnostics = capturePageDiagnostics(page)
    await page.goto(surface.path)
    await expect(page.getByRole('heading', { name: surface.heading, exact: true })).toBeVisible()
    if (surface.name === 'ops-tools') {
      await expect(page.locator('.ops-tool-card')).toHaveCount(10)
      await expect(page.locator('.ops-tool-card').filter({ hasText: '告警处置' })).toBeVisible()
    }
    await expect(page).toHaveScreenshot(`${surface.name}.png`, {
      animations: 'disabled',
      fullPage: true,
      maxDiffPixelRatio: 0.005,
    })
    expect(diagnostics).toEqual([])
  })
}
