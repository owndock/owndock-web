import { expect, test, type Page } from '@playwright/test'

const email = process.env.OWNDOCK_E2E_EMAIL
const password = process.env.OWNDOCK_E2E_PASSWORD
const viewerEmail = process.env.OWNDOCK_E2E_VIEWER_EMAIL
const viewerPassword = process.env.OWNDOCK_E2E_VIEWER_PASSWORD

test.beforeEach(() => {
  test.skip(!email || !password, 'OWNDOCK_E2E_EMAIL and OWNDOCK_E2E_PASSWORD are required')
})

async function login(page: Page) {
  await loginAs(page, email ?? '', password ?? '')
}

async function loginAs(page: Page, loginEmail: string, loginPassword: string) {
  await page.goto('/login')
  await page.getByLabel('邮箱').fill(loginEmail)
  await page.getByLabel('密码').fill(loginPassword)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/overview$/)
  if (await page.getByRole('heading', { name: 'Operations overview' }).isVisible().catch(() => false)) {
    await page.getByRole('combobox', { name: /Language|界面语言/ }).click()
    await page.locator('.ant-select-dropdown:visible').getByText('中文', { exact: true }).click()
    await expect(page.getByRole('heading', { name: '运行总览' })).toBeVisible()
  }
}

test('opens one built-in Template detail and the real terminal policy settings', async ({ page }) => {
  await login(page)
  await page.getByRole('menuitem', { name: '模板管理', exact: true }).click()
  await expect(page).toHaveURL(/\/templates$/)
  const templates = page.locator('.template-card')
  await expect(templates.first()).toBeVisible()
  await templates.first().click()
  await expect(page).toHaveURL(/\/templates\/[^/]+$/)
  await expect(page.getByText('不可变内置模板', { exact: true })).toBeVisible()

  await page.getByRole('menuitem', { name: '组织设置', exact: true }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('heading', { name: '主机终端策略' })).toBeVisible()
  await expect(page.getByText('终端输入输出永不持久化', { exact: false })).toBeVisible()
})

test('enforces Viewer mutation boundaries in the browser', async ({ page }) => {
  test.skip(!viewerEmail || !viewerPassword, 'OWNDOCK_E2E_VIEWER_EMAIL and OWNDOCK_E2E_VIEWER_PASSWORD are required for role-boundary evidence')
  await loginAs(page, viewerEmail ?? '', viewerPassword ?? '')
  await page.getByRole('menuitem', { name: '项目', exact: true }).click()
  await expect(page.getByRole('button', { name: '创建项目', exact: true })).toHaveCount(0)
  await page.goto('/settings')
  await expect(page.getByText('只有组织 Owner 可以查看或修改主机终端策略。', { exact: true })).toBeVisible()
})

test('creates a Project and loads its real overview resources', async ({ page }) => {
  const browserIssues: string[] = []
  const failedAPIResponses: string[] = []
  page.on('pageerror', (error) => browserIssues.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      browserIssues.push(`${message.type()}: ${message.text()}`)
    }
  })
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname
    if (path.startsWith('/api/v1/') && response.status() >= 400) {
      failedAPIResponses.push(`${response.request().method()} ${path} ${response.status()}`)
    }
  })

  await login(page)
  await expect(page.getByRole('heading', { name: '运行总览' })).toBeVisible()
  await page.getByRole('menuitem', { name: '项目', exact: true }).click()
  await expect(page).toHaveURL(/\/projects$/)
  await page.getByRole('button', { name: '创建项目', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('项目名称', { exact: true }).fill(`Web Smoke ${Date.now()}`)
  await dialog.locator('button[type="submit"]').click()

  await expect(page).toHaveURL(/\/projects\/[^/]+$/)
  await expect(page.getByText('最近部署', { exact: true })).toBeVisible()
  await expect(page.locator('.metric-card')).toHaveCount(4)
  await expect.poll(() => failedAPIResponses).toEqual([])
  expect(browserIssues).toEqual([])
})

test('clears a bearer session after server-side revocation', async ({ page, request }) => {
  await login(page)
  const accessToken = await page.evaluate(() => {
    const raw = sessionStorage.getItem('owndock.session.v1')
    return raw ? (JSON.parse(raw) as { accessToken: string }).accessToken : ''
  })
  expect(accessToken).not.toBe('')

  const response = await request.post('/api/v1/auth/logout', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  expect(response.status()).toBe(204)

  await page.reload()
  await expect(page).toHaveURL(/\/login$/)
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('owndock.session.v1'))).toBeNull()
})

test('opens a managed host detail from the organization host list', async ({ page }) => {
  await login(page)
  await page.getByRole('menuitem', { name: '主机', exact: true }).click()
  await expect(page).toHaveURL(/\/managed-hosts$/)
  const rows = page.locator('.ant-table-tbody tr.ant-table-row')
  await expect(rows.first().or(page.locator('main .empty-card')).first()).toBeVisible()
  test.skip(await rows.count() === 0, 'No managed host is registered in this installation')
  const name = ((await rows.first().locator('.host-name-cell strong').textContent()) ?? '').trim()
  await rows.first().click()

  await expect(page).toHaveURL(/\/managed-hosts\/[^/]+$/)
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await expect(page.getByText('连接与身份', { exact: true })).toBeVisible()
  await expect(page.locator('.host-inventory').getByText('运行资源', { exact: true })).toBeVisible()
})

test('drills from platform monitoring into one service', async ({ page }) => {
  await login(page)
  await page.getByRole('menuitem', { name: '监控', exact: true }).click()
  await expect(page).toHaveURL(/\/monitoring$/)
  await expect(page.getByRole('heading', { name: '监控' })).toBeVisible()
  const rows = page.locator('.service-observability .ant-table-tbody tr.ant-table-row')
  await expect(rows.first().or(page.getByText('暂无服务指标', { exact: true })).first()).toBeVisible()
  test.skip(await rows.count() === 0, 'No service metrics exist in the selected monitoring window')
  const serviceName = ((await rows.first().locator('td').first().textContent()) ?? '').trim()
  await rows.first().click()

  await expect(page).toHaveURL(/\/monitoring\/services\/[^/?]+/)
  await expect(page.getByRole('heading', { name: serviceName })).toBeVisible()
  await expect(page.getByText('运行实例与资源', { exact: true })).toBeVisible()
})

test('opens the real logs, alerts, and constrained terminal surfaces', async ({ page }) => {
  await login(page)
  await page.getByRole('menuitem', { name: '日志', exact: true }).click()
  await expect(page.getByRole('heading', { name: '日志', exact: true })).toBeVisible()
  await expect(page.getByText('每页最多 100 条')).toBeVisible()

  await page.getByRole('menuitem', { name: '链路追踪', exact: true }).click()
  await expect(page.getByRole('heading', { name: '链路追踪', exact: true })).toBeVisible()
  await expect(page.getByText('最长 24 小时', { exact: false })).toBeVisible()

  await page.getByRole('menuitem', { name: '告警中心', exact: true }).click()
  await expect(page.getByRole('heading', { name: '告警中心', exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: '告警规则', exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: '维护窗口', exact: true })).toBeVisible()

  await page.goto('/terminal')
  await expect(page.getByRole('heading', { name: '在线终端', exact: true })).toBeVisible()
  await expect(page.getByText('OwnDock 不保存终端输入和输出', { exact: true })).toBeVisible()
})

test('switches the interface language and preserves it across reloads', async ({ page }) => {
  await login(page)
  await page.getByLabel('界面语言').click()
  await page.locator('.ant-select-dropdown:visible').getByText('English', { exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Operations overview' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Projects', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Operations overview' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('owndock.locale'))).toBe('en-US')
})
