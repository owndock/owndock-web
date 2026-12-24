import { expect, test } from '@playwright/test'

import { installAuthenticatedFixtures } from './hermetic-fixtures'

test('overview keeps the selected theme and opens monitoring in the selected range', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/overview')
  await expect(page.locator('.request-empty')).toContainText('暂无数据')
  await page.getByRole('button', { name: '切换到浅色模式' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByRole('button', { name: '切换到深色模式' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const hourly = page.waitForRequest(request => request.url().includes('/monitoring/query') && request.url().includes('step=1h'))
  await page.getByText('7d', { exact: true }).click()
  await hourly
  await page.getByRole('button', { name: '查看监控' }).click()
  await expect(page).toHaveURL(/\/monitoring\?range=7d$/)
})

test('request chart shows real sample gaps and does not plot an unavailable provider', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  let available = true
  await page.route('**/api/v1/monitoring/query*', async route => {
    const params = new URL(route.request().url()).searchParams
    const from = params.get('from')!
    const points = [0, 1, 5, 6].map(index => ({ timestamp: new Date(Date.parse(from) + 300000 * index).toISOString(), value: 10 + index }))
    await route.fulfill({ json: {
      from, to: params.get('to'), step_seconds: 300, status: available ? 'available' : 'unavailable',
      series: [{ metric: 'request_rate', unit: 'requests_per_second', points }],
    } })
  })
  await page.goto('/overview')
  await expect(page.locator('.request-chart polyline')).toHaveCount(2)
  await expect(page.getByRole('img', { name: '每秒请求数，峰值 16' })).toBeVisible()
  available = false
  await page.getByRole('button', { name: '刷新' }).click()
  await expect(page.locator('.request-empty')).toHaveText('数据源不可用')
  await expect(page.locator('.request-chart')).toHaveCount(0)
})

test('overview distinguishes missing resources from unhealthy containers', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/overview')
  await expect(page.getByText('暂无可检查的资源')).toBeVisible()
  await expect(page.locator('.audit-feed')).toContainText('Payments API')
  await page.route('**/api/v1/overview', async route => {
    await route.fulfill({ json: {
      totals: { containers_available: true, containers: 2, unhealthy_containers: 1, healthy_containers: 1, containers_without_healthcheck: 0 },
      projects: [{ project: { id: 'project-1', name: 'Payments API' } }], truncated: false,
    } })
  })
  await page.getByRole('button', { name: '刷新' }).click()
  await page.getByText('1 个容器异常').click()
  await expect(page).toHaveURL(/\/projects\/project-1\/containers$/)
})

test('global shortcuts select a project and compact navigation persists', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/overview')
  await expect(page.locator('.launch-card')).toBeInViewport()
  await page.getByRole('menuitem', { name: '应用', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '应用 · 选择项目' })
  await dialog.getByRole('combobox').click()
  await page.getByRole('listbox').getByText('Payments API').click()
  await expect(page).toHaveURL('/projects/project-1/applications')
  await page.getByRole('button', { name: '收起菜单' }).click()
  await page.reload()
  await expect(page.locator('.app-sidebar.rail')).toBeVisible()
  await page.getByRole('button', { name: '展开菜单' }).click()
  await expect(page.locator('.scope-picker')).toContainText('Payments API')
})

test('project overview is always reachable and project search matches names and IDs', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/overview')
  const overview = page.getByRole('menuitem', { name: '项目概览', exact: true })
  await overview.click()
  const picker = page.getByRole('dialog', { name: '项目概览 · 选择项目' }).getByRole('combobox')
  await picker.fill('PROJECT-1')
  await page.getByRole('listbox').getByText('Payments API', { exact: true }).click()
  await expect(page).toHaveURL('/projects/project-1')
  await expect(overview).toHaveClass(/ant-menu-item-selected/)
  await page.getByRole('menuitem', { name: '应用', exact: true }).click()
  await overview.click()
  await expect(page).toHaveURL('/projects/project-1')
  await page.getByRole('menuitem', { name: '项目', exact: true }).click()
  const search = page.getByLabel('搜索项目名称或 ID')
  await search.fill('  PAYments ')
  await expect(page.locator('.project-card')).toHaveCount(1)
  await search.fill('unknown project')
  await expect(page.locator('.project-card')).toHaveCount(0)
  await page.getByRole('button', { name: '清空搜索' }).click()
  await expect(search).toHaveValue('')
  await search.fill('project-1')
  await page.locator('.project-card').click()
  await expect(page).toHaveURL('/projects/project-1')
})

test('sidebar project search keeps the field visible and resets after dismissal', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.addInitScript(() => localStorage.setItem('owndock.theme', 'light'))
  await page.route(url => url.pathname === '/api/v1/projects', route => route.fulfill({
    json: { items: Array.from({ length: 30 }, (_, i) => ({ id: 'project-' + (i + 1), name: 'Web Smoke ' + (100 + i) })) },
  }))
  await page.goto('/overview')
  const trigger = page.locator('.scope-picker')
  await expect(trigger).toHaveText('选择项目')
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: '选择项目' })
  const search = dialog.getByRole('combobox', { name: '搜索项目名称或 ID' })
  await expect(search).toBeFocused()
  await expect(dialog.getByRole('option')).toHaveCount(30)
  await dialog.getByRole('option').last().scrollIntoViewIfNeeded()
  await expect(search).toBeInViewport({ ratio: 1 })
  await search.fill('  SMOKE 129 ')
  await expect(dialog.getByRole('option')).toHaveText('Web Smoke 129')
  await search.fill('absent')
  await expect(dialog.getByText('没有匹配的项目')).toBeVisible()
  await search.press('Escape')
  await expect(dialog).toBeHidden()
  await trigger.click()
  await expect(search).toHaveValue('')
  await search.fill('PROJECT-30')
  await expect(dialog.getByRole('option')).toHaveCount(1)
  await search.press('Enter')
  await expect(page).toHaveURL('/projects/project-30')
})
