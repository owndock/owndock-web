import { expect, test, type Page, type TestInfo } from '@playwright/test'

import { installAuthenticatedFixtures } from './hermetic-fixtures'
import { capturePageDiagnostics } from './page-diagnostics'

async function attachScreenshot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await testInfo.attach(name, { path, contentType: 'image/png' })
}

test('bounds transient login protection retries and recovers without losing the form', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page, { seedSession: false })
  let attempts = 0
  let recovered = false
  await page.route('**/api/v1/auth/login', async (route) => {
    attempts += 1
    if (!recovered) {
      await route.fulfill({
        status: 503,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '0', 'X-Request-ID': `protection-${attempts}` },
        json: { error: { code: 'ingress_protection_unavailable', message: '请求保护服务当前不可用', request_id: `protection-${attempts}` } },
      })
      return
    }
    await route.fulfill({
      status: 200,
      json: {
        access_token: 'hermetic-token', token_type: 'Bearer', expires_at: '2099-01-01T00:00:00Z',
        user: { id: 'user-owner-1', organization_id: 'organization-1', display_name: 'Owner Operator', email: 'owner@example.test', role: 'owner' },
      },
    })
  })

  await page.goto('/login')
  await expect(page.getByText('欢迎回来', { exact: true })).toBeVisible()
  await page.getByLabel('邮箱').fill('owner@example.test')
  await page.getByLabel('密码').fill('correct-password')
  const loginButton = page.locator('button[type="submit"]')
  await loginButton.click()
  await expect.poll(() => attempts).toBe(2)
  const protectionAlert = page.getByRole('alert')
  await expect(protectionAlert).toContainText('系统正在恢复请求保护，请在 0 秒后重试。')
  await expect(protectionAlert).toContainText('请求 ID: protection-2')
  await expect(page.getByLabel('邮箱')).toHaveValue('owner@example.test')
  await expect(loginButton).not.toHaveClass(/ant-btn-loading/)

  recovered = true
  await loginButton.click()
  await expect(page).toHaveURL(/\/overview$/)
  await expect(page.getByRole('heading', { name: '运行总览' })).toBeVisible()
  expect(attempts).toBe(3)
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([
    'console.error: Failed to load resource: the server responded with a status of 503 (Service Unavailable)',
    'console.error: Failed to load resource: the server responded with a status of 503 (Service Unavailable)',
  ])
})

test('completes organization SSO with a scrubbed one-time browser exchange', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page, { seedSession: false })
  let exchangedToken = ''
  await page.route('**/api/v1/auth/oidc', async (route) => {
    await route.fulfill({ status: 200, json: { enabled: true, provider_name: 'Company SSO', start_url: '/api/v1/auth/oidc/start' } })
  })
  await page.route('**/api/v1/auth/oidc/exchange', async (route) => {
    exchangedToken = (route.request().postDataJSON() as { token: string }).token
    await route.fulfill({
      status: 200,
      headers: { 'Cache-Control': 'no-store', 'X-Request-ID': 'oidc-exchange' },
      json: {
        access_token: 'hermetic-token', token_type: 'Bearer', expires_at: '2099-01-01T00:00:00Z',
        user: { id: 'user-owner-1', organization_id: 'organization-1', display_name: 'Owner Operator', email: 'owner@example.test', role: 'owner' },
      },
    })
  })

  await page.goto('/login')
  await expect(page.getByRole('button', { name: '使用 Company SSO 登录', exact: true })).toBeVisible()
  const oneTimeToken = 'oidc_exchange_0123456789012345678901234567890123456789'
  await page.goto(`/login#oidc=${oneTimeToken}`)
  await page.reload()
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('')
  await expect(page).toHaveURL(/\/overview$/)
  await expect(page.getByRole('heading', { name: '运行总览' })).toBeVisible()
  expect(exchangedToken).toBe(oneTimeToken)
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('core Ops surfaces are keyboard navigable, bilingual, and responsive without a live backend', async ({ page }, testInfo) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)
  await page.goto('/overview')
  await expect(page.getByRole('heading', { name: '运行总览' })).toBeVisible()
  await expect(page.getByText('快速开始', { exact: true })).toBeVisible()
  await attachScreenshot(page, testInfo, 'overview-desktop-zh')

  await expect(page.getByRole('button', { name: '搜索', exact: true })).toBeVisible()
  await page.keyboard.press('Control+K')
  const searchDialog = page.getByRole('dialog', { name: '搜索资源' })
  await expect(searchDialog).toBeVisible()
  await searchDialog.getByPlaceholder('搜索项目、应用、环境、运行目标或主机').fill('Payments')
  const applicationResult = searchDialog.locator('.global-search-result').filter({ hasText: '应用' })
  await expect(applicationResult).toBeVisible()
  await applicationResult.click()
  await expect(page).toHaveURL(/\/projects\/project-1\/applications\?application_id=application-1$/)

  await page.goto('/projects/project-1/registry')
  await expect(page.getByRole('heading', { name: '镜像仓库', exact: true })).toBeVisible()
  const projectMenu = page.locator('.app-menu')
  await expect(projectMenu.getByText('应用管理', { exact: true })).toBeVisible()
  await expect(projectMenu.getByRole('button', { name: 'CI/CD', exact: true })).toHaveCount(1)
  await expect(projectMenu.getByRole('menuitem', {name:'CI/CD 总览',exact:true})).toBeVisible()
  await expect(projectMenu.getByText('基础设施', { exact: true })).toBeVisible()
  await expect(projectMenu.getByRole('menuitem', { name: '容器与健康', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '刷新', exact: true })).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  await attachScreenshot(page, testInfo, 'registry-desktop-zh')

  const monitoring = page.getByRole('menuitem', { name: '监控', exact: true })
  await monitoring.focus()
  await expect(monitoring).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/monitoring$/)
  await expect(page.locator('.demo-kicker')).toContainText('运行指标权限内数据')
  await expect(page.getByText('该时间段暂无样本', { exact: true })).toBeVisible()
  await expect(page.getByText(/保留期：30 天。/)).toBeVisible()
  await attachScreenshot(page, testInfo, 'monitoring-desktop-zh')

  await page.getByRole('menuitem', { name: '服务目标', exact: true }).click()
  await expect(page.getByRole('heading', { name: '服务目标', exact: true })).toBeVisible()
  await expect(page.locator('.demo-kicker')).toContainText('服务目标错误预算')
  await expect(page.getByText('70.0% 剩余', { exact: true })).toBeVisible()
  await expect(page.getByText(/75 错误 \/ 250,000/)).toBeVisible()
  await page.getByRole('button', { name: '新建目标', exact: true }).click()
  const objectiveDialog = page.getByRole('dialog', { name: '新建服务目标' })
  await objectiveDialog.getByLabel('指标类型').click()
  await page.locator('.ant-select-dropdown:visible').last().getByText('响应时间 · 在阈值内完成的请求', { exact: true }).click()
  await expect(objectiveDialog.getByLabel('响应时间阈值')).toBeVisible()
  await expect(objectiveDialog.getByText('目标衡量在该时间内完成的请求比例。', { exact: true })).toBeVisible()
  await objectiveDialog.getByRole('button', { name: '关闭', exact: true }).click()

  await page.getByRole('menuitem', { name: '日志', exact: true }).click()
  await expect(page.getByRole('heading', { name: '日志', exact: true })).toBeVisible()
  await expect(page.locator('.demo-kicker')).toContainText('集中日志已脱敏')
  await expect(page.locator('.log-column-head')).toContainText('时间级别服务 / 实例消息链路')
  await expect(page.getByText(/保留期：14 天。/)).toBeVisible()
  await attachScreenshot(page, testInfo, 'logs-desktop-zh')

  await page.getByRole('menuitem', { name: '链路追踪', exact: true }).click()
  await expect(page.getByRole('heading', { name: '链路追踪', exact: true })).toBeVisible()
  await expect(page.locator('.demo-kicker')).toContainText('链路追踪跨服务关联')
  await expect(page.getByText(/保留期：7 天。/)).toBeVisible()

  await page.getByRole('menuitem', { name: '告警中心', exact: true }).click()
  await expect(page.getByRole('heading', { name: '告警中心' })).toBeVisible()
  await expect(page.locator('.demo-kicker')).toContainText('告警事件待处理信号')
  await expect(page.locator('.alert-summary')).toContainText('严重')
  await expect(page.locator('.alert-summary')).toContainText('警告')
  await expect(page.locator('.alert-summary')).toContainText('已确认')
  await expect(page.locator('.alert-summary')).toContainText('已静默')
  await page.getByRole('button', { name: '创建告警规则' }).click()
  const alertRuleDialog = page.getByRole('dialog', { name: '创建告警规则' })
  await alertRuleDialog.getByLabel('项目', { exact: true }).click()
  await page.locator('.ant-select-dropdown:visible').last().getByText('Payments API', { exact: true }).click()
  await alertRuleDialog.getByLabel('指标', { exact: true }).click()
  await page.locator('.ant-select-dropdown:visible').last().getByText('SLO 预算消耗速率', { exact: true }).click()
  await expect(alertRuleDialog.getByText('短窗口和长窗口必须同时超过阈值，才会打开告警事件。')).toBeVisible()
  await expect(alertRuleDialog.getByText('打开数据缺失告警（推荐）', { exact: true })).toBeVisible()
  await expect(alertRuleDialog.getByLabel('服务目标')).toBeVisible()
  await expect(alertRuleDialog.getByText('快速 · 5m + 1h · 14.4×')).toBeVisible()
  await alertRuleDialog.getByRole('button', { name: '关闭' }).click()
  await attachScreenshot(page, testInfo, 'alerts-desktop-zh')

  await page.goto('/audit-events')
  await expect(page.getByRole('heading', { name: '审计事件', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Owner Operator', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Payments API', exact: true })).toBeVisible()
  await page.locator('.ant-card').getByRole('combobox').first().click()
  await expect(page.locator('.ant-select-dropdown:visible').last().getByText('Payments API', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  const auditDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 NDJSON', exact: true }).click()
  const downloadedAudit = await auditDownload
  expect(downloadedAudit.suggestedFilename()).toBe('owndock-audit-events.ndjson')

  await page.getByRole('menuitem', { name: '组织设置', exact: true }).click()
  await expect(page.getByRole('heading', { name: '组织设置', exact: true })).toBeVisible()
  await page.getByLabel('组织名称').fill('OwnDock Platform')
  await page.getByRole('button', { name: '保存名称', exact: true }).click()
  await expect(page.getByText('v2', { exact: true })).toBeVisible()

  await page.goto('/managed-hosts/host-1')
  await expect(page.getByRole('heading', { name: 'Primary host', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Primary target', exact: true })).toBeVisible()

  const resources = page.getByPlaceholder(/搜索已加载的资源/)
  const target = page.getByRole('cell', { name: 'Primary target', exact: true })
  await resources.fill('missing-vol')
  await expect(target).toHaveCount(0)
  await resources.fill('LEDGER-data')
  await expect(target).toBeVisible()
  await resources.fill('10.1.2.3')
  await page.locator('.ant-table-row-expand-icon').first().click()
  await expect(page.getByText('ledger-data → /data (只读)')).toBeVisible()
  await expect(page.getByText('private-net · 10.1.2.3')).toBeVisible()

  await page.goto('/projects/project-1/deployments?deployment_id=deployment-1')
  await expect(page.getByText(/部署 · deployment-1/)).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Payments API', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Production', exact: true })).toBeVisible()
  await expect(page.getByText('payments/api@aaaaaaaaaaaa', { exact: true })).toBeVisible()

  await page.goto('/terminal?mode=container&project_id=project-1&deployment_id=deployment-1')
  await expect(page.getByRole('heading', { name: '在线终端' })).toBeVisible()
  await expect(page.getByRole('button', { name: '创建审计会话', exact: true })).toBeEnabled()
  await expect(page.getByText(/Payments API · Production · deployment-1/)).toBeVisible()
  await attachScreenshot(page, testInfo, 'terminal-desktop-zh')

  await page.getByLabel('界面语言').click()
  await page.locator('.ant-select-dropdown:visible').last().getByText('English', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Terminal', exact: true })).toBeVisible()
  await page.evaluate(() => sessionStorage.removeItem('owndock.locale'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Terminal', exact: true })).toBeVisible()
  await expect(page.getByText('OwnDock does not save terminal input or output', { exact: true })).toBeVisible()

  await page.goto('/monitoring')
  await expect(page.locator('.demo-kicker')).toContainText('Operations metricsAuthorized scope')

  await page.goto('/account')
  await expect(page.getByRole('heading', { name: 'Account & sessions' })).toBeVisible()
  await expect(page.getByText('Current', { exact: true })).toBeVisible()
  await page.getByLabel('Name', { exact: true }).fill('Platform Owner')
  await page.getByRole('button', { name: 'Save name', exact: true }).click()
  await expect(page.getByText('Name updated', { exact: true })).toBeVisible()
  await expect(page.locator('.account-copy strong')).toHaveText('Platform Owner')
  await attachScreenshot(page, testInfo, 'account-desktop-en')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/overview')
  await expect(page.getByRole('heading', { name: 'Operations overview' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  await attachScreenshot(page, testInfo, 'overview-narrow-en')
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('exposes CI/CD explicitly and lets an Owner create an Organization template', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)

  await page.goto('/cicd')
  await expect(page.getByRole('heading', { name: 'CI/CD 总览', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '流水线', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '查看全部', exact: true }).click()
  await expect(page).toHaveURL(/\/projects\/project-1\/builds$/)

  await page.goto('/templates')
  await expect(page.getByRole('heading', { name: '模板管理', exact: true })).toBeVisible()
  await expect(page.getByText('模板目录', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '新增模板', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('模板 ID').fill('go-service')
  await dialog.getByLabel('中文名称').fill('Go 服务')
  await dialog.getByLabel('English name').fill('Go service')
  await dialog.getByLabel('中文说明').fill('组织级 Go 服务默认配置')
  await dialog.getByLabel('English description').fill('Organization Go service defaults')
  await dialog.getByLabel('所需环境变量键（逗号分隔）').fill('PORT, DATABASE_URL')
  await dialog.getByRole('button', { name: '创建版本 1', exact: true }).click()
  await expect(page).toHaveURL(/\/templates\/go-service$/)
  await expect(page.getByText('自定义', { exact: true })).toBeVisible()
  await expect(page.getByText('组织模板 · 不可变 V1', { exact: true })).toBeVisible()
  await page.locator('.template-detail-page').getByRole('combobox').click()
  await page.locator('.ant-select-item-option').filter({ hasText: 'Payments API' }).click()
  await page.getByRole('button', { name: '在项目中使用' }).click()
  await expect(page).toHaveURL(/applications\?template_id=go-service$/)
  const apps = '**/api/v1/projects/project-1/applications'
  const app = { id: 'application-1', name: 'Example', template_snapshot: {
    template_id: 'go-service', template_version: 1, dockerfile_path: 'ci/Dockerfile', context_path: 'src',
    runtime_spec: { resources: { cpu_milli: 400, memory_bytes: 268435456 }, environment_keys: ['PORT'], ports: [] },
  } }
  await page.route(apps, route => route.fulfill({ json: route.request().method() === 'POST' ? app : { items: [app] } }))
  await expect(dialog.getByText('Go 服务 · v1', { exact: true })).toBeVisible()
  await dialog.evaluate(async node => {
    const modal = node.closest('.ant-modal-root')
    if (modal) await Promise.allSettled(modal.getAnimations({ subtree: true }).map(animation => animation.finished))
  })
  await dialog.getByRole('textbox').fill('Example')
  const sent = page.waitForRequest(req => req.url().endsWith('/applications') && req.method() === 'POST')
  await dialog.getByRole('button', { name: /创.*建/ }).click()
  expect((await sent).postDataJSON()).toEqual({ name: 'Example', template_id: 'go-service' })
  await expect(page).toHaveURL(/build-configurations\?application_id=application-1$/)
  await page.getByRole('button', { name: '创建配置' }).click()
  await expect(dialog.locator('#dockerfile_path')).toHaveValue('ci/Dockerfile')
  await expect(dialog.locator('#context_path')).toHaveValue('src')
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('opens authoritative vulnerability-waiver details and pages the server cursor', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)

  await page.goto('/projects/project-1/security?waiver_id=waiver-1')
  await expect(page.getByRole('heading', { name: '策略与证据', exact: true })).toBeVisible()
  const drawer = page.getByRole('dialog', { name: '漏洞豁免详情' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByText('CVE-2026-10001', { exact: true })).toBeVisible()
  await expect(drawer.getByText('Owner Operator', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).not.toHaveURL(/waiver_id=/)

  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await expect(page).toHaveURL(/waiver_cursor=waiver-page-2/)
  await expect(page.getByText('CVE-2026-10002', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '上一页', exact: true }).click()
  await expect(page).not.toHaveURL(/waiver_cursor=/)
  await expect(page.getByText('CVE-2026-10001', { exact: true })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('opens one immutable Artifact evidence record through an authoritative deep link', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)

  await page.goto('/projects/project-1/artifacts/artifact-1?evidence_id=evidence-1')
  await expect(page.getByRole('heading', { name: '制品证据', exact: true })).toBeVisible()
  const drawer = page.getByRole('dialog', { name: '证据元数据' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByText('evidence-1', { exact: true })).toBeVisible()
  await expect(drawer.getByText(`sha256:${'d'.repeat(64)}`, { exact: true })).toBeVisible()
  await expect(drawer.getByRole('button', { name: '验证下载', exact: true })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('opens authoritative source-repository and Application Route deep links', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)

  await page.goto('/projects/project-1/repositories?source_repository_id=repository-1')
  const repositoryDrawer = page.getByRole('dialog', { name: '源码仓库详情' })
  await expect(repositoryDrawer).toBeVisible()
  await expect(repositoryDrawer.getByText('Payments source', { exact: true })).toBeVisible()
  await expect(repositoryDrawer.getByText('https://git.example.test/payments/api.git', { exact: true })).toBeVisible()

  await page.goto('/projects/project-1/application-routes?application_route_id=route-1')
  const routeDrawer = page.getByRole('dialog', { name: '应用路由详情' })
  await expect(routeDrawer).toBeVisible()
  await expect(routeDrawer.getByText('edge.example.test', { exact: true })).toBeVisible()
  await expect(routeDrawer.getByText('route-1', { exact: true })).toBeVisible()
  await expect(routeDrawer.getByText('Payments API', { exact: true })).toBeVisible()
  await expect(routeDrawer.getByText('Production', { exact: true })).toBeVisible()
  await expect(routeDrawer.getByText('Primary target', { exact: true })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('restores one Build Configuration from its application-scoped deep link', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)

  await page.goto('/projects/project-1/build-configurations?application_id=application-1&build_configuration_id=build-configuration-1')
  await expect(page.getByRole('heading', { name: '流水线', exact: true })).toBeVisible()
  const drawer = page.getByRole('dialog', { name: '构建配置详情' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByText('Payments image', { exact: true })).toBeVisible()
  await expect(drawer.getByText('Payments source', { exact: true })).toBeVisible()
  await expect(drawer.locator('.ant-descriptions').getByText('refs/heads/main', { exact: true })).toBeVisible()
  await expect(page.locator('.page-heading .ant-select-content-has-value')).toContainText('Payments API')
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('opens authoritative deployment, trust, and KMS policy details', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)

  await page.goto('/projects/project-1/security?deployment_policy_id=deployment-policy-1')
  await expect(page.getByRole('dialog', { name: '部署准入策略详情' }).getByText('Production evidence', { exact: true })).toBeVisible()

  await page.goto('/projects/project-1/security?trust_policy_id=trust-policy-1')
  await expect(page.getByRole('dialog', { name: '签名信任策略详情' }).getByText('Release signer', { exact: true })).toBeVisible()

  await page.goto('/projects/project-1/security?signing_profile_id=signing-profile-1')
  await expect(page.getByRole('dialog', { name: 'KMS 签名配置详情' }).getByText('Production KMS', { exact: true })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('issues and consumes a one-time password reset link', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)

  await page.goto('/members')
  await expect(page.getByRole('heading', { name: '成员与邀请', exact: true })).toBeVisible()
  await page.getByRole('row').filter({ hasText: 'owner@example.test' }).getByRole('button', { name: '重置密码', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '确 定' }).click()
  const resetDialog = page.getByRole('dialog', { name: '请立即复制密码重置链接' })
  await expect(resetDialog.locator('textarea')).toHaveValue(/\/reset-password#token=reset-token-/)
  await expect(resetDialog.getByText(/所有设备上退出登录/)).toBeVisible()

  await page.goto('/reset-password#token=reset-token-012345678901234567890123456789')
  await expect(page.getByLabel('重置 Token')).toHaveValue('reset-token-012345678901234567890123456789')
  await page.getByLabel('新密码', { exact: true }).fill('new-password-long')
  await page.getByLabel('确认密码', { exact: true }).fill('new-password-long')
  await page.getByRole('button', { name: '重置密码', exact: true }).click()
  await expect(page.getByText('密码已重置', { exact: true })).toBeVisible()
  await expect(page.getByText('所有旧会话均已退出，请使用新密码登录。', { exact: true })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('disables a member immediately and restores access without restoring sessions', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)

  await page.goto('/members')
  const memberRow = page.getByRole('row').filter({ hasText: 'member@example.test' })
  await memberRow.getByRole('button', { name: '停用', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '确 定' }).click()
  await expect(page.getByText('用户已停用，已撤销 2 个会话。', { exact: true })).toBeVisible()
  await expect(memberRow.getByText('已禁用', { exact: true })).toBeVisible()
  await memberRow.getByRole('button', { name: '恢复', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '确 定' }).click()
  await expect(page.getByText('用户访问已恢复，需要重新登录。', { exact: true })).toBeVisible()
  await expect(memberRow.getByText('生效', { exact: true })).toBeVisible()

  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('offers configured Grafana analysis to an Organization Owner without forwarding a token', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page, {
    advancedAnalysisURL: 'https://grafana.example.test/explore',
  })

  await page.goto('/logs')
  const link = page.getByRole('link', { name: '在 Grafana 中分析', exact: true })
  await expect(link).toHaveAttribute('href', 'https://grafana.example.test/explore')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)
  expect((await link.getAttribute('href')) ?? '').not.toContain('hermetic-token')
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('verifies notification Endpoint ownership before enabling delivery', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)
  await page.goto('/alerts')
  await page.getByRole('tab', { name: '通知渠道', exact: true }).click()
  await page.getByRole('combobox').last().click()
  await page.locator('.ant-select-dropdown:visible').getByText('Payments API', { exact: true }).click()

  await expect(page.getByText('待验证', { exact: true })).toBeVisible()
  await expect(page.getByRole('switch')).toBeDisabled()
  await page.getByRole('button', { name: '验证', exact: true }).click()

  await expect(page.getByText('已验证', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '重新验证', exact: true })).toBeVisible()
  await expect(page.getByRole('switch')).toBeEnabled()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('configures Slack notifications without exposing an unused HMAC control', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)
  await page.goto('/alerts')
  await page.getByRole('button', { name: '添加通知渠道', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '添加通知渠道' })
  await dialog.getByLabel('类型').click()
  await page.locator('.ant-select-dropdown:visible').getByText('Slack Incoming Webhook', { exact: true }).click()

  await expect(dialog.getByLabel('Slack URL 密钥引用')).toBeVisible()
  await expect(dialog.getByLabel('HMAC 密钥引用（可选）')).toHaveCount(0)
  await expect(dialog.getByText('发送测试会在 Slack 中产生一条可见消息', { exact: false })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('configures email notifications through a TLS SMTP relay without an unused HMAC control', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)
  await page.goto('/alerts')
  await page.getByRole('button', { name: '添加通知渠道', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '添加通知渠道' })
  await dialog.getByLabel('类型').click()
  await page.locator('.ant-select-dropdown:visible').getByText('邮件（SMTP）', { exact: true }).click()

  await expect(dialog.getByLabel('收件人密钥引用')).toBeVisible()
  await expect(dialog.getByLabel('HMAC 密钥引用（可选）')).toHaveCount(0)
  await expect(dialog.getByText('请发送测试邮件，确认收到后再启用投递', { exact: false })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('configures PagerDuty incident notifications without exposing a routing key', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)
  await page.goto('/alerts')
  await page.getByRole('button', { name: '添加通知渠道', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '添加通知渠道' })
  await dialog.getByLabel('类型').click()
  await page.locator('.ant-select-dropdown:visible').getByText('PagerDuty Events API v2', { exact: true }).click()

  await expect(dialog.getByLabel('PagerDuty 路由密钥引用')).toBeVisible()
  await expect(dialog.getByLabel('HMAC 密钥引用（可选）')).toHaveCount(0)
  await expect(dialog.getByText('测试会创建一条可见的 PagerDuty 事件并立即恢复', { exact: false })).toBeVisible()
  await expect(dialog.getByPlaceholder('secret://pagerduty')).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('configures Microsoft Teams Workflow notifications without exposing the webhook URL', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)
  await page.goto('/alerts')
  await page.getByRole('button', { name: '添加通知渠道', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '添加通知渠道' })
  await dialog.getByLabel('类型').click()
  await page.locator('.ant-select-dropdown:visible').getByText('Microsoft Teams Workflows Webhook', { exact: true }).click()

  await expect(dialog.getByLabel('Teams Workflow URL 密钥引用')).toBeVisible()
  await expect(dialog.getByLabel('HMAC 密钥引用（可选）')).toHaveCount(0)
  await expect(dialog.getByText('测试会在 Microsoft Teams 中产生一张可见卡片', { exact: false })).toBeVisible()
  await expect(dialog.getByPlaceholder('secret://teams')).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('schedules and disables a scoped alert maintenance window', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)
  await page.goto('/alerts')
  await page.getByRole('tab', { name: '维护窗口', exact: true }).click()
  await page.getByText('选择项目', { exact: true }).locator('..').getByRole('combobox').click()
  await page.locator('.ant-select-dropdown:visible').getByText('Payments API', { exact: true }).click()
  await page.getByRole('button', { name: '安排维护窗口', exact: true }).click()

  const dialog = page.getByRole('dialog')
  const currentSelectOptions = () => page.locator('.ant-select-dropdown:visible:not(.ant-slide-up-leave)').last().locator('.ant-select-item-option')
  await dialog.getByLabel('名称').fill('生产发布')
  await dialog.getByLabel('原因').fill('发布新支付版本')
  await dialog.getByLabel('应用作用域').press('ArrowDown')
  await currentSelectOptions().filter({ hasText: 'Payments API' }).click()
  await dialog.getByLabel('环境作用域').click()
  await currentSelectOptions().filter({ hasText: 'Production' }).click()
  await dialog.getByLabel('运行目标作用域').click()
  await currentSelectOptions().filter({ hasText: 'Primary target' }).click()
  await dialog.getByRole('button', { name: '安排窗口', exact: true }).click()

  await expect(page.getByText('生产发布', { exact: true })).toBeVisible()
  await expect(page.getByText('待开始', { exact: true })).toBeVisible()
  await expect(page.getByText('Payments API / Production / Primary target', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '编辑', exact: true }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('switch').click()
  await dialog.getByRole('button', { name: '保存窗口', exact: true }).click()
  await expect(page.getByText('已停用', { exact: true })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('selects alert scopes and assignees from authorized resources instead of raw IDs', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)
  await page.goto('/alerts')
  await page.getByRole('button', { name: '创建告警规则', exact: true }).click()
  const ruleDialog = page.getByRole('dialog')
  const currentSelectOptions = () => page.locator('.ant-select-dropdown:visible').last().locator('.ant-select-item-option')
  await ruleDialog.getByLabel('项目', { exact: true }).click()
  await currentSelectOptions().filter({ hasText: 'Payments API' }).click()

  // Both the project and application are called Payments API. Wait for the
  // previous popup to close so its exiting option cannot receive the next click.
  await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0)
  await ruleDialog.getByLabel('应用作用域').click()
  await expect(currentSelectOptions().filter({ hasText: 'Payments API' })).toBeVisible()
  await currentSelectOptions().filter({ hasText: 'Payments API' }).click()
  await ruleDialog.getByLabel('环境作用域').click()
  await expect(currentSelectOptions().filter({ hasText: 'Production · 生产' })).toBeVisible()
  await page.keyboard.press('Escape')
  await ruleDialog.getByLabel('运行目标作用域').click()
  await expect(currentSelectOptions().filter({ hasText: 'Primary target · 就绪' })).toBeVisible()
  await page.keyboard.press('Escape')
  await ruleDialog.getByRole('button', { name: /取\s*消/ }).click()

  await page.goto('/alerts/incident-1')
  await expect(page.locator('.alert-detail-scope')).toContainText('Payments API')
  await expect(page.locator('.alert-detail-scope')).not.toContainText('project-1')
  await page.getByRole('button', { name: '指派', exact: true }).click()
  const assignmentDialog = page.getByRole('dialog')
  await assignmentDialog.getByLabel('负责人').click()
  await expect(currentSelectOptions().filter({ hasText: 'owner@example.test · 所有者' })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('shows missing telemetry incidents without a synthetic zero value', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const missingIncident = {
    id: 'incident-1', organization_id: 'organization-1', project_id: 'project-1', rule_id: 'rule-1', rule_name: 'CPU visibility',
    severity: 'critical', status: 'open', application_id: 'application-1', version: 1,
    opened_at: '2026-10-02T07:25:00.000Z', updated_at: '2026-10-02T07:30:00.000Z',
    evidence: {
      captured_at: '2026-10-02T07:30:00.000Z', window_from: '2026-10-02T07:25:00.000Z', window_to: '2026-10-02T07:30:00.000Z',
      metric: 'cpu_usage', threshold: 80, data_status: 'unavailable', points: [],
    },
    timeline: [{ id: 'timeline-1', action: 'opened', actor_id: 'system:alert-evaluator', note: 'unavailable', created_at: '2026-10-02T07:30:00.000Z' }],
  }
  const unexpected = await installAuthenticatedFixtures(page, {
    alertIncidentPage: () => ({ items: [missingIncident], next_cursor: '' }),
    alertIncidentDetail: missingIncident,
  })
  await page.goto('/alerts')
  await expect(page.getByText('cpu_usage：指标数据源不可用', { exact: true })).toBeVisible()
  await page.getByRole('row', { name: /CPU visibility/ }).click()
  await expect(page.getByText('指标数据源无法访问。这表示监控中断，不代表服务正常。', { exact: true })).toBeVisible()
  await expect(page.getByText('指标数据源不可用', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/观测值/)).toHaveCount(0)
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('advances preset monitoring windows and keeps custom windows immutable', async ({ page }) => {
  const queries: URLSearchParams[] = []
  const unexpected = await installAuthenticatedFixtures(page, {
    onMonitoringQuery: (search) => queries.push(search),
  })

  await page.goto('/monitoring?range=1h&project_id=project-1&application_id=application-1&environment_id=environment-1&release_id=release-1&runtime_target_id=target-1&managed_host_id=host-1&instance_id=instance-1')
  await expect(page.getByText('该时间段暂无样本', { exact: true })).toBeVisible()
  const selectedMonitoringFilters = page.locator('.monitoring-filter-card .ant-select-content-has-value')
  await expect(selectedMonitoringFilters).toContainText(['Payments API', 'Primary host · 在线', 'Payments API', 'Production · 生产', 'payments/api@aaaaaaaaaaaa', 'Primary target · 就绪', 'instance-1 · 已不可用'])
  await expect.poll(() => queries.at(-1)?.get('to')).toBe('2026-10-02T08:00:00.000Z')
  expect(queries.at(-1)?.get('project_id')).toBe('project-1')
  expect(queries.at(-1)?.get('application_id')).toBe('application-1')
  expect(queries.at(-1)?.get('environment_id')).toBe('environment-1')
  expect(queries.at(-1)?.get('release_id')).toBe('release-1')
  expect(queries.at(-1)?.get('runtime_target_id')).toBe('target-1')
  expect(queries.at(-1)?.get('managed_host_id')).toBe('host-1')
  expect(queries.at(-1)?.get('instance_id')).toBe('instance-1')

  await page.clock.fastForward(61_000)
  await expect.poll(() => queries.at(-1)?.get('to')).toBe('2026-10-02T08:01:00.000Z')
  await expect.poll(() => queries.at(-1)?.get('from')).toBe('2026-10-02T07:01:00.000Z')

  const filters = page.locator('.monitoring-filter-card')
  await filters.locator('.ant-select').first().hover()
  await filters.locator('.ant-select').first().locator('.ant-select-clear').click()
  await filters.getByRole('button', { name: '应用筛选', exact: true }).click()
  await expect.poll(() => queries.at(-1)?.get('project_id')).toBeNull()
  expect(queries.at(-1)?.get('application_id')).toBeNull()
  expect(queries.at(-1)?.get('environment_id')).toBeNull()
  expect(queries.at(-1)?.get('release_id')).toBeNull()
  expect(queries.at(-1)?.get('runtime_target_id')).toBeNull()
  expect(queries.at(-1)?.get('instance_id')).toBeNull()
  expect(queries.at(-1)?.get('managed_host_id')).toBe('host-1')

  await page.goto('/monitoring?range=custom&from=2026-10-02T05%3A00%3A00.000Z&to=2026-10-02T06%3A00%3A00.000Z')
  await expect(page.getByText('该时间段暂无样本', { exact: true })).toBeVisible()
  const initialCustomRequests = queries.length
  await page.clock.fastForward(61_000)
  expect(queries).toHaveLength(initialCustomRequests)
  await page.getByRole('button', { name: '刷新', exact: true }).click()
  await expect.poll(() => queries.length).toBe(initialCustomRequests + 1)
  expect(queries.at(-1)?.get('from')).toBe('2026-10-02T05:00:00.000Z')
  expect(queries.at(-1)?.get('to')).toBe('2026-10-02T06:00:00.000Z')
  expect(unexpected).toEqual([])
})

test('compares environment deployments without losing the time window', async ({page}) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/monitoring/services/application-1?project_id=project-1&range=1h')
  const card = page.locator('.od-env-grid button').filter({hasText:'Production'})
  await expect(page.locator('.od-env-grid button').last()).toContainText('当前范围内暂无部署')
  await expect(card).toContainText('payments/api')
  await card.click()
  await expect(page).toHaveURL(/environment_id=environment-1/)
  await page.getByRole('button', {name:'对比全部环境'}).click()
  await expect(page).not.toHaveURL(/environment_id=/)
  await expect(page).toHaveURL(/range=1h/)
})

test('preserves exact service evidence across delivery, logs, containers, and Trace navigation', async ({ page }) => {
  const requests: URLSearchParams[] = []
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page, {
    onServiceOverviewQuery: (search) => requests.push(search),
  })

  await page.goto('/monitoring/services/application-1?project_id=project-1&range=1h')
  await expect(page.getByRole('heading', { name: 'Payments API', exact: true })).toBeVisible()
  await expect(page.locator('.demo-kicker')).toContainText('应用工作台实时数据')
  await page.locator('.od-workspace-strip').getByText('待检查实例',{exact:false}).click()
  await expect(page).toHaveURL(/view=instances&attention=1/)
  await page.locator('.od-filter-summary').getByText('显示全部').click()
  await expect(page).not.toHaveURL(/attention=/)
  await page.locator('.od-workspace-strip').getByText('当前列表失败部署',{exact:false}).click()
  await expect(page.locator('#workspace-deploys')).toBeFocused()
  await expect(page).toHaveURL(/range=1h/)
  await page.locator('.od-app-sections button').last().click()
  await expect(page.locator('#workspace-logs')).toBeFocused()
  await expect(page.locator('.demo-kicker')).not.toContainText('project-1')
  await expect(page.getByText('Payment provider timeout', { exact: true })).toBeVisible()
  await expect.poll(() => requests.at(-1)?.get('from')).toBe('2026-10-02T07:00:00.000Z')
  await expect.poll(() => requests.at(-1)?.get('to')).toBe('2026-10-02T08:00:00.000Z')

  const section = (name:string) => page.locator('.od-app-sections button').filter({hasText:name}).click()
  await expect(page).toHaveURL(/view=logs/)
  await expect(page.locator('.monitoring-chart-grid')).toHaveCount(0)
  await section('发布版本')
  await expect(page.getByRole('link', { name: '打开 Release payments/api@aaaaaaaaaaaa', exact: true })).toHaveAttribute('href', '/projects/project-1/releases?application_id=application-1&release_id=release-1')
  await section('部署')
  await expect(page.locator('a[href="/projects/project-1/deployments?application_id=application-1&deployment_id=deployment-1"]')).toHaveCount(1)
  await expect(page.locator('a[href="/projects/project-1/environments?application_id=application-1&environment_id=environment-1"]').first()).toHaveText('Production')
  await expect(page.locator('a[href="/projects/project-1/runtime-targets?runtime_target_id=target-1"]').first()).toHaveText('Primary target')
  await section('访问入口')
  await expect(page.locator('a[href="/projects/project-1/deployments?application_id=application-1&deployment_id=deployment-1"]')).toHaveCount(1)
  await section('实例')
  await expect(page.locator('a[href="/projects/project-1/containers?runtime_target_id=target-1&instance_id=instance-1"]')).toHaveCount(1)
  await section('关联日志')
  await expect(page.locator('a[href="/traces/0123456789abcdef?project_id=project-1&from=2026-10-02T07%3A00%3A00.000Z&to=2026-10-02T08%3A00%3A00.000Z"]')).toHaveCount(1)

  await page.getByRole('combobox', { name: '应用环境' }).click()
  await page.locator('.ant-select-dropdown:visible').getByText('Production · 生产').click()
  await expect.poll(() => requests.at(-1)?.get('environment_id')).toBe('environment-1')
  await page.getByRole('button', { name: '查看日志', exact: true }).click()
  await expect(page).toHaveURL(/\/logs\?/)
  const destination = new URL(page.url())
  expect(destination.searchParams.get('project_id')).toBe('project-1')
  expect(destination.searchParams.get('application_id')).toBe('application-1')
  expect(destination.searchParams.get('environment_id')).toBe('environment-1')
  expect(destination.searchParams.get('from')).toBe('2026-10-02T07:15:00.000Z')
  expect(destination.searchParams.get('to')).toBe('2026-10-02T07:45:00.000Z')
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('keeps alert correlations pinned to the immutable evidence window', async ({ page }) => {
  const serviceRequests: URLSearchParams[] = []
  const traceRequests: URLSearchParams[] = []
  const logRequests: URLSearchParams[] = []
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page, {
    onServiceOverviewQuery: (search) => serviceRequests.push(search),
    onTraceQuery: (search) => traceRequests.push(search),
    onLogQuery: (search) => logRequests.push(search),
  })

  await page.goto('/alerts/incident-1')
  await expect(page.getByRole('heading', { name: 'Payment error rate', exact: true })).toBeVisible()
  await expect(page.locator('.alert-detail-scope')).toContainText('Payments API / Production / payments/api@aaaaaaaaaaaa / Primary target / instance-1')
  await expect(page.locator('.alert-detail-scope')).not.toContainText(/application-1|environment-1|release-1|target-1/)
  await page.getByRole('button', { name: /服务监控/ }).click()
  await expect.poll(() => serviceRequests.at(-1)?.get('from')).toBe('2026-10-02T07:25:00.000Z')
  expect(serviceRequests.at(-1)?.get('to')).toBe('2026-10-02T07:30:00.000Z')

  await page.goto('/alerts/incident-1')
  await page.getByRole('button', { name: /关联 Trace/ }).click()
  await expect.poll(() => traceRequests.at(-1)?.get('from')).toBe('2026-10-02T07:25:00.000Z')
  expect(traceRequests.at(-1)?.get('to')).toBe('2026-10-02T07:30:00.000Z')
  expect(traceRequests.at(-1)?.get('application_id')).toBe('application-1')
  expect(traceRequests.at(-1)?.get('environment_id')).toBe('environment-1')

  await page.goto('/alerts/incident-1')
  await page.getByRole('button', { name: /关联日志/ }).click()
  await expect.poll(() => logRequests.at(-1)?.get('from')).toBe('2026-10-02T07:25:00.000Z')
  expect(logRequests.at(-1)?.get('to')).toBe('2026-10-02T07:30:00.000Z')
  expect(logRequests.at(-1)?.get('runtime_target_id')).toBe('target-1')
  expect(logRequests.at(-1)?.get('instance_id')).toBe('instance-1')
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

for (const [locale, title, group] of [
  ['zh-CN', '诊断工具', '关联资源'],
  ['en-US', 'Diagnostics', 'Related resources'],
] as const) {
  test(`keeps diagnostic titles and actions readable in ${locale}`, async ({ page }) => {
    await installAuthenticatedFixtures(page)
    await page.addInitScript((language) => {
      sessionStorage.setItem('owndock.locale', language)
      localStorage.setItem('owndock.theme', 'light')
    }, locale)
    await page.goto('/ops-tools')
    await expect(page.locator('.header-title')).toHaveText(title)
    await expect(page.locator('.page-heading h1')).toHaveText(title)
    await expect(page.getByRole('heading', { name: group, exact: true })).toBeVisible()
    const actions = page.locator('.ops-tool-card .ant-btn')
    await expect(actions).toHaveCount(10)
    for (const width of [1440, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
      expect(await actions.evaluateAll(tags => tags.every(tag => {
        const rect = tag.getBoundingClientRect()
        const card = tag.closest('.ops-tool-card')!.getBoundingClientRect()
        return rect.width > 0 && rect.right <= card.right && rect.left >= card.left &&
          tag.scrollWidth <= tag.clientWidth + 1 && tag.scrollHeight <= tag.clientHeight + 1
      }))).toBe(true)
    }
    await page.goto('/projects/project-1/registry')
    const heading = page.locator('.registry-images .ant-card-head-title')
    await expect(heading).toBeVisible()
    expect(await heading.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  })
}

test('runs bounded Ops probes and reopens structured diagnostic evidence', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page)
  await page.goto('/ops-tools')
  await expect(page.getByRole('heading', { name: '诊断工具', exact: true })).toBeVisible()
  await expect(page.getByText('安全操作', { exact: true })).toBeVisible()
  await expect(page.getByText('仅支持预设检查', { exact: true })).toBeVisible()
  await expect(page.getByText('暂不可用', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '打开工具', exact: true })).toHaveCount(4)
  await expect(page.locator('.ops-tool-card')).toHaveCount(10)
  await expect(page.locator('.ops-tool-card').filter({ hasText: '告警处置' })).toBeVisible()
  const controlledTasks = page.locator('.ops-tool-card').filter({ hasText: '构建与部署' })
  await controlledTasks.getByRole('button', { name: '打开资源', exact: true }).click()
  await expect(page).toHaveURL(/\/cicd(\?|$)/)
  await expect(page.getByRole('heading', { name: 'CI/CD 总览', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: '诊断工具', exact: true })).toBeVisible()

  await page.getByRole('main').getByRole('combobox').nth(0).click()
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option', { hasText: 'Payments API' }).click()
  await expect(page.getByText('edge.example.test', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '查看证据', exact: true }).click()
  await expect(page.getByText('诊断证据', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Payments API · Production', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Primary target · Primary host', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Owner Operator', { exact: true })).toBeVisible()
  await expect(page.getByText('TLS 1.3', { exact: true })).toBeVisible()
  await expect(page.getByText('200', { exact: true })).toBeVisible()
  await page.locator('.ant-drawer-close').click()
  await expect(page.getByText('诊断证据', { exact: true })).toBeHidden()

  await page.getByRole('main').getByRole('combobox').nth(1).click()
  await page.locator('.ant-select-dropdown:visible').getByText('Primary target · 就绪', { exact: true }).click()
  await page.getByRole('button', { name: '执行受限探测', exact: true }).click()
  await expect(page.getByText('运行目标状态：就绪', { exact: true })).toBeVisible()

  await page.getByRole('main').getByRole('combobox').nth(3).click()
  await page.locator('.ant-select-dropdown:visible').getByText('edge.example.test · 就绪', { exact: true }).click()
  await page.getByRole('button', { name: '执行 DNS → HTTP 诊断', exact: true }).click()
  await expect(page.getByText('诊断证据', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('203.0.113.10', { exact: true })).toBeVisible()
  await page.locator('.ant-drawer-close').click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.getByRole('main').getByRole('combobox').nth(2).click()
  await expect(page.locator('.ant-select-dropdown:visible .ant-select-item-option').first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '检查镜像证据', exact: true }).click()
  await expect(page).toHaveURL('/projects/project-1/artifacts/artifact-1')
  await expect(page.getByRole('heading', { name: '制品证据', exact: true })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('keeps Ops execution read-only for a Viewer while preserving diagnostic evidence access', async ({ page }) => {
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page, { userRole: 'viewer', projectRole: 'viewer' })
  await page.goto('/ops-tools')
  await expect(page.getByRole('heading', { name: '诊断工具' })).toBeVisible()
  await expect(page.locator('.app-menu').getByText('主机', { exact: true })).toHaveCount(0)
  await page.getByRole('main').getByRole('combobox').nth(0).click()
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option', { hasText: 'Payments API' }).click()

  await expect(page.getByText('需要维护者权限', { exact: true })).toBeVisible()
  await expect(page.getByText('需要开发者权限', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '执行受限探测', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: '执行 DNS → HTTP 诊断', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '查看证据', exact: true }).click()
  await expect(page.getByText('诊断证据', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('TLS 1.3', { exact: true })).toBeVisible()

  await page.goto('/alerts/incident-1')
  await expect(page.getByRole('button', { name: '确认', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: '指派', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: /静\s*默/ })).toBeDisabled()
  await expect(page.getByRole('button', { name: /恢\s*复/ })).toBeDisabled()

  await page.goto('/alerts')
  await page.getByRole('button', { name: '创建告警规则', exact: true }).click()
  await page.getByRole('dialog').getByLabel('项目', { exact: true }).click()
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option', { hasText: 'Payments API' }).click()
  await expect(page.getByText('管理告警规则需要项目维护者权限。', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: '创建规则', exact: true })).toBeDisabled()

  await page.goto('/alerts')
  await page.getByRole('button', { name: '添加通知渠道', exact: true }).click()
  await page.getByRole('dialog').getByLabel('项目', { exact: true }).click()
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option', { hasText: 'Payments API' }).click()
  await expect(page.getByText('管理通知渠道需要项目维护者权限。', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: '创建渠道', exact: true })).toBeDisabled()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('applies every central-log scope and grants export to a Project Maintainer', async ({ page }) => {
  const requests: URLSearchParams[] = []
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page, {
    userRole: 'viewer',
    projectRole: 'maintainer',
    onLogQuery: (search) => requests.push(search),
  })
  await page.goto('/logs?range=1h&project_id=project-1&application_id=application-1&environment_id=environment-1&managed_host_id=host-1&runtime_target_id=target-1&instance_id=instance-1&deployment_id=deployment-1&trace_id=0123456789abcdef&level=ERROR&q=timeout')
  await expect(page.getByText('该时间段暂无事件', { exact: true })).toBeVisible()
  await expect(page.locator('.log-advanced-filters')).toHaveAttribute('open', '')
  await expect(page.locator('.log-query-card .ant-select-content-has-value')).toContainText(['Payments API', 'Payments API', 'ERROR', 'Production · 生产', 'Primary host · 在线', 'Primary target · 就绪', 'deployment-1 · 成功'])
  await expect(page.getByText('主机: Primary host', { exact: true })).toBeVisible()
  await expect(page.getByText('Trace: 0123456789abcdef', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '导出', exact: true })).toBeEnabled()
  await expect.poll(() => requests.at(-1)?.get('to')).toBe('2026-10-02T08:00:00.000Z')
  expect(requests.at(-1)?.get('environment_id')).toBe('environment-1')
  expect(requests.at(-1)?.get('managed_host_id')).toBe('host-1')
  expect(requests.at(-1)?.get('runtime_target_id')).toBe('target-1')
  expect(requests.at(-1)?.get('instance_id')).toBe('instance-1')
  expect(requests.at(-1)?.get('deployment_id')).toBe('deployment-1')
  expect(requests.at(-1)?.get('trace_id')).toBe('0123456789abcdef')

  await page.clock.fastForward(61_000)
  await page.getByRole('button', { name: '执行查询', exact: true }).click()
  await expect.poll(() => requests.at(-1)?.get('to')).toBe('2026-10-02T08:01:00.000Z')

  await page.goto('/logs?project_id=project-1&log_export_id=log-export-1')
  const exportDialog = page.getByRole('dialog', { name: '可审计日志导出' })
  await expect(exportDialog).toBeVisible()
  await expect(exportDialog.getByRole('button', { name: 'log-export-1', exact: true })).toBeVisible()
  await expect(exportDialog.getByText('42 条 · 1.0 KiB', { exact: false })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('applies every trace selector and advances its rolling window on refresh', async ({ page }) => {
  const requests: URLSearchParams[] = []
  const diagnostics = capturePageDiagnostics(page)
  const unexpected = await installAuthenticatedFixtures(page, {
    onTraceQuery: (search) => requests.push(search),
  })
  await page.goto('/traces?range=1h&project_id=project-1&application_id=application-1&environment_id=environment-1&deployment_id=deployment-1&min_duration_ms=25&max_duration_ms=750')
  await expect(page.getByText('该时间段暂无 Trace', { exact: true })).toBeVisible()
  await expect(page.locator('.trace-filter-card .ant-select-content-has-value')).toContainText(['Payments API', 'Payments API', 'Production · 生产', 'deployment-1 · 成功'])
  await expect(page.getByLabel('Trace 最小时延')).toHaveValue('25')
  await expect(page.getByLabel('Trace 最大时延')).toHaveValue('750')
  await expect.poll(() => requests.at(-1)?.get('to')).toBe('2026-10-02T08:00:00.000Z')
  expect(requests.at(-1)?.get('application_id')).toBe('application-1')
  expect(requests.at(-1)?.get('environment_id')).toBe('environment-1')
  expect(requests.at(-1)?.get('deployment_id')).toBe('deployment-1')
  expect(requests.at(-1)?.get('min_duration_ms')).toBe('25')
  expect(requests.at(-1)?.get('max_duration_ms')).toBe('750')

  await page.clock.fastForward(61_000)
  await page.getByRole('button', { name: '刷新', exact: true }).click()
  await expect.poll(() => requests.at(-1)?.get('to')).toBe('2026-10-02T08:01:00.000Z')
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('pages through the incident queue and resets opaque cursors when filters change', async ({ page }) => {
  const requests: URLSearchParams[] = []
  const diagnostics = capturePageDiagnostics(page)
  const incident = (id: string, ruleName: string) => ({
    id, organization_id: 'organization-1', project_id: 'project-1', rule_id: `rule-${id}`, rule_name: ruleName,
    severity: 'critical', status: 'open', version: 1, opened_at: '2026-10-02T07:00:00.000Z', updated_at: '2026-10-02T07:30:00.000Z',
    evidence: {
      captured_at: '2026-10-02T07:30:00.000Z', window_from: '2026-10-02T07:25:00.000Z', window_to: '2026-10-02T07:30:00.000Z',
      metric: 'error_rate', observed: 0.12, threshold: 0.05, points: [],
    },
    timeline: [],
  })
  const unexpected = await installAuthenticatedFixtures(page, {
    onAlertQuery: (search) => requests.push(search),
    alertIncidentPage: (search) => search.get('cursor') === 'signed-page-2'
      ? { items: [incident('incident-2', 'Second page incident')], next_cursor: '' }
      : { items: [incident('incident-1', 'First page incident')], next_cursor: 'signed-page-2' },
  })

  await page.goto('/alerts')
  await expect(page.getByText('First page incident', { exact: true })).toBeVisible()
  await expect(page.locator('.alert-table-card')).toContainText('Payments API')
  await expect(page.locator('.alert-table-card')).not.toContainText('project-1')
  await expect(page.getByText('第 1 页', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await expect(page.getByText('Second page incident', { exact: true })).toBeVisible()
  await expect(page.getByText('第 2 页', { exact: true })).toBeVisible()
  await expect.poll(() => requests.at(-1)?.get('cursor')).toBe('signed-page-2')

  await page.getByRole('button', { name: '上一页', exact: true }).click()
  await expect(page.getByText('First page incident', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await expect(page.getByText('Second page incident', { exact: true })).toBeVisible()
  const statusFilter = page.locator('.demo-toolbar .ant-select').nth(1)
  await statusFilter.click()
  const openStatus = page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: '待处理' }).last()
  await expect(openStatus).toBeVisible()
  await openStatus.click()
  await expect(statusFilter).toContainText('待处理')
  await expect.poll(() => requests.at(-1)?.get('status')).toBe('open')
  expect(requests.at(-1)?.get('cursor')).toBeNull()
  await expect(page.getByText('First page incident', { exact: true })).toBeVisible()
  await expect(page.getByText('第 1 页', { exact: true })).toBeVisible()
  expect(unexpected).toEqual([])
  expect(diagnostics).toEqual([])
})

test('pipeline editor limits automatic delivery to development and preserves the health command', async ({ page }) => {
  const unexpected = await installAuthenticatedFixtures(page)
  await page.route(url => url.pathname === '/api/v1/projects/project-1/environments' && url.searchParams.get('application_id') === 'application-1', (route) => route.fulfill({ json: { items: [
    { id: 'prod', name: 'Production', stage: 'production' },
    { id: 'dev', application_id: 'application-1', name: 'Development', stage: 'development' },
    { id: 'foreign', application_id: 'application-2', name: 'Other Dev', stage: 'development' },
  ] } }))
  await page.goto('/projects/project-1/build-configurations?application_id=application-1')
  await page.getByRole('row').filter({ hasText: 'Payments image' }).getByRole('button', { name: /编.*辑/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('添加检查阶段').click()
  await dialog.getByLabel('检查阶段 1').fill('test')
  await dialog.getByText('添加检查阶段').click()
  await dialog.getByLabel('检查阶段 2').fill('lint')
  await dialog.getByRole('button', { name: '上移' }).last().click()
  await expect(dialog.getByLabel('检查阶段 1')).toHaveValue('lint')
  await dialog.getByPlaceholder('留空使用最后一个阶段').fill('runtime')
  await dialog.getByText('添加构建参数').click()
  await dialog.getByPlaceholder('APP_MODE').fill('APP_MODE')
  await dialog.getByPlaceholder('ci', { exact: true }).fill('ci')
  await dialog.getByText('添加端口', { exact: true }).click()
  await dialog.getByText('启用容器健康检查').click()
  await dialog.locator('#release_runtime_spec_health_check_command').fill('/srv\ncheck')
  await dialog.getByText('添加部署目标').click()
  const choose = async (id: string, name: string) => {
    await dialog.locator('#' + id).press('ArrowDown')
    const options = page.locator('.ant-select-dropdown:visible .ant-select-item-option')
    await expect(options).toHaveText([name])
    await options.first().click()
  }
  await choose('automatic_deployments_0_environment_id', 'Development')
  await choose('automatic_deployments_0_runtime_target_id', 'Primary target')
  await dialog.locator('#automatic_deployments_0_strategy').press('ArrowDown')
  await page.locator('.ant-select-dropdown:visible').getByText('灰度发布', { exact: true }).click()
  const weights = dialog.getByPlaceholder('10,50')
  await weights.fill('25,10')
  await expect(dialog.getByText(/递增整数/)).toBeVisible()
  await weights.fill('7,33')
  await dialog.getByLabel('5xx 上限 (%)').fill('1.25')
  await dialog.getByLabel('P95 上限 (ms)').fill('450')
  await dialog.getByRole('checkbox', { name: /发布后持续监控/ }).check()
  await expect(dialog.getByText(/7% → 33% → 100%/)).toBeVisible()
  const path = '**/api/v1/projects/project-1/applications/application-1/build-configurations/build-configuration-1'
  await page.route(path, (route) => route.fulfill({ json: { id: 'build-configuration-1', version: 2 } }))
  const saving = page.waitForRequest(path)
  await dialog.locator('button[type=submit]').click()
  const request = await saving
  expect(request.method()).toBe('PATCH')
  expect(request.postDataJSON()).toMatchObject({
    expected_version: 1,
    pipeline: { checks: ['lint', 'test'], target: 'runtime', args: { APP_MODE: 'ci' } },
    automatic_deployments: [{ environment_id: 'dev', runtime_target_id: 'target-1', strategy: 'canary', rollout: { watch: true, steps: '7,33', seconds: 60, minimum: 10, error_bps: 125, p95_ms: 450 } }],
    release_runtime_spec: {
      ports: [{ name: 'http', container_port: 8080, protocol: 'tcp' }],
      health_check: { command: ['/srv', 'check'] },
    },
  })
  await expect(dialog).toBeHidden()
  expect(unexpected).toEqual([])
})

test('filters Git builds, distinguishes partial delivery and searches stage logs', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  const root = '/projects/project-1/builds'
  const build = {
    id: 'build-one', application_id: 'application-1', trigger_source: 'webhook', status: 'succeeded',
    revision: { ref: 'refs/heads/main', commit_sha: 'abcdef123456' },
    configuration_snapshot: { automatic_deployments: [
      { environment_id: 'dev', runtime_target_id: 'one' }, { environment_id: 'dev', runtime_target_id: 'two' },
    ] },
    created_at: '2026-01-01T00:00:00Z', started_at: '2026-01-01T00:00:01Z', finished_at: '2026-01-01T00:01:03Z',
  }
  const deployment = { id: 'd1', source_build_id: build.id, environment_id: 'dev', runtime_target_id: 'one', status: 'succeeded', created_at: build.finished_at }
  await page.route('**/api/v1/projects/project-1/deployments', route => route.fulfill({ json: { items: [deployment, { ...deployment, id: 'd2' }] } }))
  await page.route('**/api/v1' + root, route => route.fulfill({ json: { items: [build, { ...build, id: 'other', status: 'failed' }] } }))
  await page.route('**/api/v1' + root + '/build-one', route => route.fulfill({ json: build }))
  await page.route('**/api/v1' + root + '/build-one/logs?*', route => route.fulfill({ json: {
    complete: true, items: [{ sequence: 1, stage: 'checkout', message: 'fetch refs' }, { sequence: 2, stage: 'build', message: 'build finished' },
      ...Array.from({length:60},(_,i)=>({sequence:i+3,stage:'system',message:'output '+i}))],
  } }))
  await page.goto(root + '?status=succeeded')
  await expect(page.getByText('部署成功 1/2')).toBeVisible()
  await expect(page.getByText('00:01:02')).toBeVisible()
  const input = page.getByPlaceholder('分支、标签、提交或构建 ID')
  await input.fill('absent')
  await expect(page.getByText('没有匹配的构建')).toBeVisible()
  await input.fill('ABCDEF')
  await page.getByText('查看日志', { exact: true }).click()
  await expect(page.getByText('build finished')).toBeVisible()
  await expect(page.locator('#delivery-runs')).toContainText('暂无部署记录 · 1')
  const follow = page.getByRole('button',{name:'跟随最新日志'})
  await follow.click()
  const output = page.locator('.build-log-output')
  await expect.poll(()=>output.evaluate(node=>node.scrollTop)).toBeGreaterThan(0)
  await output.evaluate(node=>{node.scrollTop=0})
  await expect(follow).toHaveAttribute('aria-pressed','false')
  const wrap = page.getByRole('button', { name: '自动换行' })
  await expect(page.locator('.build-log-output')).toHaveCSS('white-space', 'pre-wrap')
  await wrap.click()
  await expect(page.locator('.build-log-output')).toHaveCSS('white-space', 'pre')
  await page.getByPlaceholder('搜索已加载的日志').fill('FETCH')
  await expect(page.getByText('fetch refs')).toBeVisible()
  await expect(page.getByText('build finished')).toHaveCount(0)
  const stage = page.locator('.od-flow button').filter({hasText:'构建镜像'})
  await stage.click()
  await expect(stage).toHaveAttribute('aria-pressed','true')
  await expect(stage).toContainText('1 条日志')
  await expect(page.locator('#pipeline-logs')).toBeInViewport()
  await expect(page.getByText('fetch refs')).toHaveCount(0)
  await expect(page.getByText('build finished')).toBeVisible()
  await page.getByRole('button', { name: '构建', exact: true }).click()
  await expect(input).toHaveValue('ABCDEF')
  await page.getByText('清空筛选').click()
  await expect(page.getByText('构建历史 · 2')).toBeVisible()
  await expect(page.locator('.od-run-links a')).toHaveCount(2)
  await expect(page.locator('.od-last-failure')).toHaveAttribute('href',root+'/other')
  await expect(page.locator('.od-run-history')).toContainText('50%')
})

test('previews oldest eligible registry tags without removing protected tags', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  const items = Array.from({ length: 24 }, (_, i) => ({
    event_id: String(i), tag: 'rev-' + i, repository: 'project-1/demo', status: i === 23 ? 'protected' : 'eligible',
    pushed_at: new Date(Date.UTC(2026, 0, 24 - i)).toISOString(),
  }))
  await page.route('**/api/v1/projects/project-1/internal-registry/cleanup', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ event_ids: [] })
    await route.fulfill({ json: { items } })
  })
  await page.goto('/projects/project-1/registry')
  await page.getByText('预览清理').click()
  await page.getByText(/选择最早推送的标签/).click()
  await page.getByText(/删除所选标签/).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('project-1/demo:rev-22', { exact: true })).toBeVisible()
  await expect(dialog.getByText('project-1/demo:rev-23', { exact: true })).toHaveCount(0)
  await expect(dialog.getByText('project-1/demo:rev-0', { exact: true })).toHaveCount(0)
})

test('shows production review requirements and prevents a requester from self-approving', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.route('**/api/v1/projects/project-1/deployments', route => route.fulfill({ json: { items: [{
    id: 'pending', release_id: 'release-1', application_id: 'application-1', environment_id: 'environment-1', runtime_target_id: 'target-1',
    operation: 'deploy', status: 'pending_approval', requested_by: 'user-owner-1', created_at: '2026-01-01T00:00:00Z',
  }] } }))
  await page.goto('/projects/project-1/deployments')
  await page.getByText('待审批 · 1').click()
  await expect(page.getByText('等待他人审批')).toBeVisible()
  await expect(page.getByRole('button', { name: '批准' })).toHaveCount(0)
  await page.getByText('发起部署').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('combobox').nth(2)).toBeDisabled()
  await dialog.getByRole('combobox').first().click()
  await page.locator('.ant-select-dropdown:visible').getByText('Payments API').click()
  await dialog.getByRole('combobox').nth(2).click()
  await page.getByText(/Production ·/).last().click()
  await expect(dialog.getByText('生产环境需要其他维护者或所有者批准后才会部署。')).toBeVisible()
  await expect(dialog.getByRole('button', { name: '提交审批' })).toBeVisible()
})

test('persists the registry schedule only after confirmation and can disable it', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  let enabled = false
  let version = 0
  await page.route('**/api/v1/projects/project-1/internal-registry/cleanup-schedule', async route => {
    if (route.request().method() === 'PUT') {
      expect(route.request().postDataJSON()).toEqual({ enabled: !enabled, hour_utc: 19, keep: 5, days: 30, version })
      enabled = !enabled
      version++
    }
    await route.fulfill({ json: { enabled, version, hour_utc: 19, keep: 5, days: 30, result: '', deleted: 0, failed: 0 } })
  })
  await page.goto('/projects/project-1/registry')
  await page.getByText('按上方规则定时清理').click()
  await expect(page.getByRole('dialog', { name: '确认每天自动删除标签？' })).toBeVisible()
  expect(version).toBe(0)
  await page.getByText('确认定时清理').click()
  await expect(page.getByText('关闭定时清理')).toBeVisible()
  await page.reload()
  await page.getByText('关闭定时清理').click()
  await expect(page.getByText('关闭定时清理')).toHaveCount(0)
  expect(version).toBe(2)
})

test('filters volumes and networks on the selected host and distinguishes unknown usage', async ({ page }) => {
  const unexpected = await installAuthenticatedFixtures(page)
  await page.route('**/managed-hosts/host-1/runtime-inventory?*', route => {
    const kind = new URL(route.request().url()).searchParams.get('kind')
    if (kind === 'container') return route.fulfill({ json: { items: [
      { kind, observation_id: 'c1', runtime_target_id: 't', name: 'api-container', presence: 'present', networks: [{ network_id: 'net-a', ip_address: '10.0.0.2' }] },
      { kind, observation_id: 'c2', runtime_target_id: 'other', name: 'unrelated', presence: 'present', networks: [{ name: 'private-net' }] },
    ] } })
    const details = kind === 'volume'
      ? { name: 'ledger-data', volume: { driver: 'local', in_use: false, usage_known: false } }
      : { name: 'private-net', network: { driver: 'bridge', ipam: [{ subnet: '10.0.0.0/24', gateway: '10.0.0.1' }] } }
    return route.fulfill({ json: { items: [{ ...details, kind, managed_host_id: 'host-1', runtime_target_id: 't', runtime_id: 'net-a', presence: 'present', observation_id: 'obs-1', last_seen_at: '2026-12-01T00:00:00Z' }] } })
  })
  await page.goto('/infrastructure')
  await expect(page.getByText('local · 使用情况未知')).toBeVisible()
  await page.getByRole('tab', { name: '网络' }).click()
  await expect(page.getByText('10.0.0.0/24 · 10.0.0.1')).toBeVisible()
  await expect(page.getByText('ledger-data')).toHaveCount(0)
  await page.getByPlaceholder('搜索已加载的资源').fill('10.0.0.1')
  await expect(page.getByText('private-net')).toBeVisible()
  await page.getByRole('button', { name: '关联容器' }).click()
  await expect(page.getByText('api-container')).toBeVisible()
  await expect(page.getByText('10.0.0.2')).toBeVisible()
  await expect(page.getByText('unrelated')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('private-net')).toBeVisible()
  expect(unexpected).toEqual([])
})

test('checks required environment keys before submitting a blue-green release', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.route(url => url.pathname.endsWith('/applications/application-1/releases'), route => route.fulfill({ json: { items: [{
    id: 'rel-a', image_digest: 'registry.example.test/app@sha256:' + 'a'.repeat(64),
    runtime_spec: { environment_keys: ['DB_PASSWORD'] },
  }] } }))
  await page.goto('/projects/project-1/deployments')
  await page.getByText('发起部署').click()
  const dialog = page.getByRole('dialog')
  for (const field of ['application_id', 'release_id', 'environment_id', 'strategy']) {
    const input = dialog.locator('#' + field)
    await expect(input).toBeEnabled()
    await input.press('ArrowDown')
    await expect(input).toHaveAttribute("aria-expanded", "true")
    await page.locator(".ant-select-dropdown:visible").last().locator(".ant-select-item-option").first().waitFor()
    await input.press("Enter")
    await expect(input).toHaveAttribute("aria-expanded", "false")
  }
  await expect(dialog.getByText('DB_PASSWORD')).toBeVisible()
  await expect(dialog.getByRole('button', { name: '提交审批' })).toBeDisabled()
})

test('switches projects within the same menu and drops old resource filters', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.route(url => url.pathname === '/api/v1/projects', route => route.fulfill({
    json: { items: [{ id: 'project-1', name: 'Payments API' }, { id: 'project-2', name: 'Orders' }] },
  }))
  await page.route('**/api/v1/projects/project-2/**', route => route.fulfill({ json: { items: [] } }))
  await page.goto('/projects/project-1/applications?application_id=application-1')
  await expect(page.locator('.scope-picker')).toContainText('Payments API')
  await page.locator('.scope-picker').click()
  await expect(page.getByRole('listbox').getByText('Orders', { exact: true })).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/projects/project-2/applications')
  await expect(page.locator('.scope-picker')).toContainText('Orders')
  await expect(page.locator('.app-menu .ant-menu-item-selected')).toContainText('应用')
  await page.locator('.scope-picker').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/overview')
})

test('remembers folded groups and menu shortcuts without storing resource URLs', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/overview')
  const ops = page.getByRole('button', { name: '运维中心', exact: true })
  await ops.click()
  await expect(ops).toHaveAttribute('aria-expanded', 'false')
  await page.reload()
  await expect(ops).toHaveAttribute('aria-expanded', 'false')
  const shortcuts = page.getByRole('button', { name: '快捷菜单' })
  await shortcuts.click()
  const pin = page.getByRole('menuitem', { name: '收藏当前菜单', exact: true })
  await expect(pin).toBeVisible()
  await pin.evaluate(async item => {
    const popup = item.closest('.ant-dropdown')
    if (popup) await Promise.allSettled(popup.getAnimations({ subtree: true }).map(animation => animation.finished))
  })
  await pin.click()
  await expect(shortcuts.locator('svg')).toHaveAttribute('fill', 'currentColor')
  await page.goto('/logs?query=private-example')
  await expect(page.getByRole('heading', { name: '日志', exact: true })).toBeVisible()
  await page.goto('/monitoring')
  await shortcuts.click()
  const popup = page.locator('.ant-dropdown:visible')
  await expect(popup.getByText('最近访问')).toBeVisible()
  await expect(popup.getByText('日志', { exact: true })).toBeVisible()
  const overview = popup.getByRole('menuitem', { name: '运行总览', exact: true })
  await overview.focus()
  await overview.press('Enter')
  await expect(page).toHaveURL('/overview')
  expect(await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('owndock.menu.')).join())).not.toContain('private-example')
})

test('uses a single login and displays recent build outcomes for the selected project', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  const requests: string[] = []
  await page.route('**/api/v1/projects/*/builds', async route => {
    requests.push(new URL(route.request().url()).pathname)
    const build = (id: string, status: string, date: string) => ({
      id, status, created_at: date, started_at: date, finished_at: '2026-10-02T07:30:10Z',
      revision: { ref: 'refs/heads/main', commit_sha: id.repeat(40) },
    })
    await route.fulfill({ json: { items: [
      build('a', 'failed', '2026-10-02T07:29:00Z'),
      build('b', 'succeeded', '2026-10-02T07:30:00Z'),
      build('c', 'canceled', '2026-10-02T07:29:30Z'),
    ] } })
  })
  await page.goto('/cicd?project_id=project-1')
  const stats = page.locator('.delivery-stats').first()
  await expect(stats).toContainText('50%')
  await expect(stats).toContainText('00:00:10')
  await expect(page.locator('.delivery-recent a').first()).toHaveAttribute('href', '/projects/project-1/builds/b')
  await expect(page.locator('.od-run-trend a').last()).toHaveAttribute('href', '/projects/project-1/builds/b')
  await page.locator('.od-build-filter button').filter({hasText:'失败'}).click()
  const links = page.locator('.delivery-recent a')
  await expect(links).toHaveCount(1)
  await expect(links).toHaveAttribute('href', '/projects/project-1/builds/a')
  await page.locator('.od-build-filter input').fill('BBBBBBBB')
  await page.getByText('没有匹配的构建，重置筛选').click()
  await expect(links).toHaveCount(3)
  await expect(page.getByText('切换到 CI/CD 演示')).toHaveCount(0)
  expect(new Set(requests)).toEqual(new Set(['/api/v1/projects/project-1/builds']))
})

test('host inventory separates resource types, searches and cursors without overlapping host cards', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  const requestedKinds:string[]=[]
  await page.route('**/managed-hosts/host-1/runtime-inventory?*', async route => {
    const params = new URL(route.request().url()).searchParams
    const kind = params.get('kind')
    requestedKinds.push(kind ?? '')
    const second = params.has('cursor')
    const row = {
      kind, presence: 'present', name: kind + (second ? '-second' : '-first'), observation_id: kind + String(second),
      runtime_id: 'sha256:' + 'a'.repeat(64), observed_at: '2026-10-02T07:30:00Z', managed: false,
      ...(kind === 'container' && { container: { state: 'running', image_reference: 'repo@sha256:' + 'a'.repeat(64) } }),
      ...(kind === 'image' && { image: { repo_tags: ['api:stable'], repo_digests: [], size_bytes: 1024 } }),
      ...(kind === 'network' && { network: { driver: 'bridge', ipam: [{ subnet: '10.3.0.0/24', gateway: '10.3.0.1' }] } }),
    }
    await route.fulfill({ json: { items: kind === 'volume' ? [] : [row], ...(kind === 'image' && !second && { next_cursor: 'next' }) } })
  })
  await page.goto('/managed-hosts/host-1')
  const card = page.locator('.host-inventory')
  const list = card.getByRole('tabpanel')
  await expect(list).toContainText('container-first')
  expect(requestedKinds).toEqual(['container'])
  await list.getByRole('textbox').fill('container')
  await card.getByRole('tab', { name: /镜像/ }).click()
  await expect(list).toContainText('api:stable')
  await expect(list).not.toContainText('container-first')
  await list.getByRole('button', { name: '加载更多' }).click()
  await expect(list.getByRole('cell', { name: 'api:stable' })).toHaveCount(2)
  await card.getByRole('tab', { name: /网络/ }).click()
  await list.getByRole('textbox').fill('10.3.0.1')
  await expect(list).toContainText('network-first')
  await card.getByRole('tab', { name: /存储卷/ }).click()
  await expect(list).toContainText('暂无此类资源')
  await card.getByRole('tab', { name: /容器/ }).click()
  await expect(list.getByRole('textbox')).toHaveValue('container')
  for (const width of [1700, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => page.evaluate(() => {
      const left = document.querySelector('.host-main-column .ant-card')!.getBoundingClientRect()
      const right = document.querySelector('.host-side-column .ant-card')!.getBoundingClientRect()
      return (left.right <= right.left || left.bottom <= right.top) && document.documentElement.scrollWidth <= innerWidth
    })).toBe(true)
  }
})

test('menu lists and filters stay within the page on tablets and phones', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  for (const [path, selector] of [
    ['/logs', '.log-query-grid'],
    ['/traces', '.trace-filter-grid'],
    ['/managed-hosts', '.host-list-card th'],
    ['/projects/project-1/applications', 'td time'],
    ['/projects/project-1/build-configurations', 'main th'],
    ['/projects/project-1/runtime-targets', 'main th'],
  ] as const) {
    await page.goto(path)
    await expect(page.locator(selector).first()).toBeVisible()
    for (const width of [1024, 390, 320]) {
      await page.setViewportSize({ width, height: 850 })
      await expect.poll(() => page.evaluate(() => {
        const headers = document.querySelectorAll('main th, main td time')
        return document.documentElement.scrollWidth <= innerWidth &&
          [...headers].every(cell => cell.getBoundingClientRect().height < 65)
      }), { message: path + ' at ' + width }).toBe(true)
    }
  }
})

test('narrow drawers keep metadata and close buttons visible after resizing', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/projects/project-1/artifacts/artifact-1?evidence_id=evidence-1')
  const drawer = page.getByRole('dialog', { name: '证据元数据' })
  await expect(drawer.getByText('sha256:' + 'd'.repeat(64), { exact: true })).toBeVisible()
  for (const width of [390, 320, 1024]) {
    await page.setViewportSize({ width, height: 660 })
    await expect(drawer.locator('.ant-drawer-close')).toBeInViewport({ ratio: 1 })
    await expect.poll(() => drawer.locator('.ant-drawer-body').evaluate(body => body.scrollWidth - body.clientWidth)).toBe(0)
  }
})

test('policy editor and long forms keep fields and actions within the mobile dialog', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.setViewportSize({ width: 320, height: 540 })
  for (const [path, trigger] of [
    ['/projects/project-1/security', '创建策略'],
    ['/templates', '新增模板'],
    ['/alerts', '创建告警规则'],
  ] as const) {
    await page.goto(path)
    await page.getByRole('button', { name: trigger, exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const form = dialog.locator('form')
    await expect.poll(() => form.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
    const submit = dialog.locator('button[type=submit]').last()
    await submit.scrollIntoViewIfNeeded()
    await expect(submit).toBeInViewport({ ratio: 1 })
  }
})

test('selects an application template inline and previews its runtime defaults', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/projects/project-1/applications')
  await page.getByRole('button', { name: '创建应用' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('名称', { exact: true }).fill('Example')
  await dialog.getByRole('combobox').click()
  await page.locator('.ant-select-dropdown:visible').getByText('HTTP 服务 · v1').click()
  await expect(dialog.locator('.template-preview')).toContainText('512 MiB')
  await expect(dialog.locator('.template-preview')).toContainText('8080/tcp')
  const path = '**/api/v1/projects/project-1/applications'
  await page.route(path, route => route.fulfill({ json: route.request().method() === 'POST' ? { id: 'application-1' } : { items: [] } }))
  const saving = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/applications'))
  await dialog.locator('button[type=submit]').click()
  expect((await saving).postDataJSON()).toEqual({ name: 'Example', template_id: 'http-service' })
  await expect(page).toHaveURL(/build-configurations\?application_id=application-1$/)
})

test('opens platform templates and starts a new pipeline with parallel checks', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/overview')
  const platform = page.locator('.ant-menu-item-group').filter({ has: page.getByRole('button', { name: '平台管理' }) })
  await platform.getByRole('menuitem', { name: '模板管理' }).click()
  await page.getByRole('tab', { name: 'CI/CD 流水线模板' }).click()
  await expect(page.locator('.pipeline-catalog [data-parallel=true]')).toHaveCSS('content', '"∥"', { pseudo: 'before' })
  await expect(page.locator('.pipeline-catalog')).toContainText('integration · 仅标签')
  await page.getByRole('combobox', { name: '选择项目' }).click()
  await page.locator('.ant-select-dropdown:visible').getByText('Payments API').click()
  await page.locator('.pipeline-catalog .ant-card').filter({ hasText: '并行检查' }).getByText('使用模板').click()
  await expect(page).toHaveURL(/build-configurations\?pipeline_template=parallel$/)
  await page.locator('main .page-heading').getByRole('combobox').click()
  await page.locator('.ant-select-dropdown:visible').getByText('Payments API').click()
  await page.getByText('创建配置', { exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('检查阶段 1')).toHaveValue('lint')
  await expect(dialog.getByLabel('检查阶段 2')).toHaveValue('test')
  await expect(dialog.getByRole('checkbox', { name: '加入上一组并行' }).last()).toBeChecked()
})

test('applies a review template, edits it and saves rules without replacing repository settings', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/projects/project-1/build-configurations?application_id=application-1')
  await page.getByRole('row').filter({ hasText: 'Payments image' }).getByRole('button', { name: /编.*辑/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('添加检查阶段').click()
  await dialog.getByLabel('检查阶段 1').fill('custom')
  await dialog.getByRole('combobox', { name: '流水线模板' }).click()
  await page.locator('.ant-select-dropdown:visible').getByText('审批与发布检查').click()
  await dialog.getByText('应用模板', { exact: true }).click()
  await page.getByText('确认替换').click()
  await expect(dialog.getByLabel('检查阶段 1')).toHaveValue('test')
  await dialog.getByLabel('检查阶段 2').fill('integration_test')
  const path = '**/api/v1/projects/project-1/applications/application-1/build-configurations/build-configuration-1'
  await page.route(path, route => route.fulfill({ json: { id: 'build-configuration-1', version: 2 } }))
  const saving = page.waitForRequest(path)
  await dialog.locator('button[type=submit]').click()
  expect((await saving).postDataJSON()).toMatchObject({
    source_repository_id: 'repository-1', registry_credential_id: 'registry-credential-1',
    image_repository: 'registry.example.test/payments/api', allowed_refs: ['refs/heads/main'],
    pipeline: { checks: ['test', 'integration_test'], limit: 1, approval: true, rules: { integration_test: { when: 'tag' } } },
  })
})

test('administrator terminal requires a configured host and hides from viewers', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/terminal?mode=admin&managed_host_id=host-1')
  await expect(page.getByText('这台主机尚未配置管理员 SSH，无法连接。')).toBeVisible()
  await expect(page.getByRole('button', { name: '创建审计会话' })).toBeDisabled()
  await page.route('**/api/v1/managed-hosts', route => route.fulfill({ json: { items: [
    { id: 'host-1', name: 'QA', status: 'online', connection_mode: 'agent', capabilities: [], admin_terminal_configured: true },
  ] } }))
  await page.reload()
  await page.getByRole('button', { name: '创建审计会话' }).click()
  await expect(page.getByLabel('当前 OwnDock 账号密码')).toBeVisible()
  await expect(page.getByLabel('动态验证码')).toBeVisible()
  await page.getByLabel('动态验证码').fill('12')
  await page.getByText('以 root 身份连接').click()
  await expect(page.getByText('请输入 6 位动态验证码。')).toBeVisible()
  await page.keyboard.press('Escape')
})

test('viewer cannot select administrator mode with a query parameter', async ({ page }) => {
  await installAuthenticatedFixtures(page, { userRole: 'viewer' })
  await page.goto('/terminal?mode=admin&managed_host_id=host-1')
  await expect(page.getByRole('heading', { name: '在线终端' })).toBeVisible()
  await expect(page.getByText('管理员终端', { exact: true })).toHaveCount(0)
})

test('authenticator management requires the old code and clears cancelled credentials', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/settings')
  await page.getByRole('button', {name:'重置验证器'}).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('账号密码').fill('temporary')
  await expect(dialog.getByLabel('原验证器验证码')).toHaveAttribute('required', '')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', {name:'解绑验证器'}).click()
  await expect(dialog.getByLabel('账号密码')).toHaveValue('')
  await expect(dialog.getByLabel('原验证器验证码')).toBeVisible()
})

test('deployment and task actions have space at desktop and mobile widths', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 920 })
    await page.goto('/projects/project-1/releases?application_id=application-1')
    await page.getByRole('button', { name: '查看部署' }).first().click()
    await expect(page).toHaveURL(/deployments.*release_id=release-1/)
    await page.getByRole('button', { name: '发起部署' }).click()
    await page.locator('.resource-bindings summary').click()
    await expect(page.locator('.ant-modal .ant-select').nth(1)).toContainText('payments/api')
    for (const selector of ['.resource-bindings .control-row', '.task-actions']) {
      if (selector === '.task-actions') await page.goto('/tasks')
      const row = page.locator(selector)
      await expect(row).toBeVisible()
      // The opening dialog scales from 20% to its final size.
      await expect.poll(() => row.evaluate(el => {
        const [a,b] = Array.from(el.children).filter(child => child.getBoundingClientRect().width > 0).map(child => child.getBoundingClientRect())
        if (!a || !b || el.scrollWidth > el.clientWidth + 1) return -1
        return Math.max(a.left-b.right, b.left-a.right, a.top-b.bottom, b.top-a.bottom)
      })).toBeGreaterThanOrEqual(8)
    }
  }
})

test('monitoring cursor follows real samples across a collection gap', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.route('**/api/v1/monitoring/query?*', route => route.fulfill({ json: {
    status: 'available', step_seconds: 60, services: [], series: [{
      metric: 'request_rate', unit: 'requests_per_second',
      points: [0, 1, 4, 5].map(minute => ({
        timestamp: new Date(Date.UTC(2026, 9, 2, 7, minute)).toISOString(), value: minute * 2,
      })),
    }],
  } }))
  await page.goto('/monitoring')
  const plot = page.getByRole('slider', { name: '采样时间' })
  await expect(plot.locator('polyline')).toHaveCount(2)
  await plot.focus()
  await expect(plot.locator('output')).toContainText('10 请求/秒')
  await plot.press('ArrowLeft')
  await expect(plot.locator('output')).toContainText('8 请求/秒')
  await plot.press('Home')
  await expect(plot.locator('output')).toContainText('0 请求/秒')
  await plot.hover({ position: { x: 1, y: 10 } })
  await expect(plot).toHaveAttribute('aria-valuenow', '0')
})

test('two-node rollout checks physical host identity and preserves deployment order', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  const targets = ['first', 'alias', 'second'].map((name, i) => ({
    id: name, name, status: 'ready', managed_host_id: i === 2 ? 'host-a' : 'host-b', connection_mode: 'agent',
  }))
  await page.route('**/api/v1/projects/project-1/runtime-targets*', route => route.fulfill({ json: { items: targets } }))
  await page.route('**/api/v1/projects/project-1/environments*', route => route.fulfill({
    json: { items: [{ id: 'dev', name: 'Staging QA', stage: 'development', application_id: 'application-1' }] },
  }))
  await page.goto('/projects/project-1/build-configurations?application_id=application-1')
  await page.getByRole('button', { name: /编 *辑/ }).first().click()
  const picker = page.locator('.ant-form-item').filter({ hasText: '双节点部署' }).last()
  async function choose(index: number, label: string) {
    const select = picker.locator('.ant-select').nth(index)
    await select.click()
    const input = select.getByRole('combobox')
    await expect(input).toHaveAttribute('aria-expanded', 'true')
    const list = await input.getAttribute('aria-controls')
    const option = page.locator(`.ant-select-dropdown:has([id="${list}"]) .ant-select-item-option`).filter({ hasText: label })
    await expect(option).toBeVisible()
    // Select the loaded row without racing the popup's opening animation.
    await option.scrollIntoViewIfNeeded()
    await option.click()
    await expect(select).toContainText(label)
    await expect(input).toHaveAttribute('aria-expanded', 'false')
  }
  await choose(0, 'Staging QA')
  await choose(1, 'first')
  await choose(2, 'alias')
  await expect(picker.getByText('请选择两台不同的主机。')).toBeVisible()
  const add = picker.getByRole('button', { name: '添加双节点' })
  await expect(add).toBeDisabled()
  await choose(2, 'second')
  await add.click()
  const rows = page.locator('.ant-form-item').filter({ has: page.locator('label').filter({ hasText: /^部署目标$/ }) })
  await expect(rows.nth(0)).toContainText('first')
  await expect(rows.nth(1)).toContainText('second')
  await page.getByRole('button', { name: '提前部署' }).last().click()
  await expect(rows.nth(0)).toContainText('second')
  await expect(rows.nth(1)).toContainText('first')
})
