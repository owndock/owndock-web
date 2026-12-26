import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const bootstrapToken = process.env.OWNDOCK_E2E_BOOTSTRAP_TOKEN
const prometheusURL = process.env.OWNDOCK_E2E_PROMETHEUS_URL
const ownerEmail = 'owner@web-e2e.invalid'
const ownerPassword = 'disposable-owner-password-123'
const rotatedOwnerPassword = 'disposable-owner-password-456'
const viewerEmail = 'viewer@web-e2e.invalid'
const viewerPassword = 'disposable-viewer-password-123'

test.beforeEach(() => {
  test.skip(!bootstrapToken, 'OWNDOCK_E2E_BOOTSTRAP_TOKEN is required')
})

async function currentToken(page: Page) {
  return page.evaluate(() => {
    const raw = sessionStorage.getItem('owndock.session.v1')
    return raw ? (JSON.parse(raw) as { accessToken: string }).accessToken : ''
  })
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.locator('input[autocomplete="email"]').fill(email)
  await page.locator('input[autocomplete="current-password"]').fill(password)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/overview$/)
}

async function replaceBrowserLogin(page: Page, email: string, password: string) {
  await page.evaluate(() => sessionStorage.removeItem('owndock.session.v1'))
  await login(page, email, password)
}

async function createViewerInvitation(request: APIRequestContext, ownerToken: string) {
  const invitationResponse = await request.post('/api/v1/auth/invitations', {
    headers: { Authorization: `Bearer ${ownerToken}` },
    data: { email: viewerEmail },
  })
  expect(invitationResponse.status()).toBe(201)
  const invitation = await invitationResponse.json() as { token: string }
  expect(invitation.token.length).toBeGreaterThanOrEqual(32)

  return invitation.token
}

const protobuf = {
  concat: (...values: Buffer[]) => Buffer.concat(values),
  varint(value: bigint) {
    const bytes: number[] = []
    do {
      let byte = Number(value & 0x7fn)
      value >>= 7n
      if (value) byte |= 0x80
      bytes.push(byte)
    } while (value)
    return Buffer.from(bytes)
  },
  key(field: number, wire: number) { return this.varint(BigInt((field << 3) | wire)) },
  bytes(field: number, value: Buffer) { return this.concat(this.key(field, 2), this.varint(BigInt(value.length)), value) },
  string(field: number, value: string) { return this.bytes(field, Buffer.from(value)) },
  integer(field: number, value: bigint) { return this.concat(this.key(field, 0), this.varint(value)) },
  fixed64(field: number, value: bigint) {
    const bytes = Buffer.alloc(8)
    bytes.writeBigUInt64LE(value)
    return this.concat(this.key(field, 1), bytes)
  },
  double(field: number, value: number) {
    const bytes = Buffer.alloc(8)
    bytes.writeDoubleLE(value)
    return this.concat(this.key(field, 1), bytes)
  },
  packedFixed64(field: number, values: bigint[]) {
    return this.bytes(field, this.concat(...values.map((value) => {
      const bytes = Buffer.alloc(8)
      bytes.writeBigUInt64LE(value)
      return bytes
    })))
  },
  packedDouble(field: number, values: number[]) {
    return this.bytes(field, this.concat(...values.map((value) => {
      const bytes = Buffer.alloc(8)
      bytes.writeDoubleLE(value)
      return bytes
    })))
  },
}

function stringAttribute(key: string, value: string) {
  return protobuf.concat(protobuf.string(1, key), protobuf.bytes(2, protobuf.string(1, value)))
}

function integerAttribute(key: string, value: bigint) {
  return protobuf.concat(protobuf.string(1, key), protobuf.bytes(2, protobuf.integer(3, value)))
}

async function ingestApplicationMetrics(
  request: APIRequestContext,
  organizationId: string,
  projectId: string,
  applicationId: string,
) {
  expect(prometheusURL).toBeTruthy()
  const now = BigInt(Date.now()) * 1_000_000n
  const first = now - 5n * 60n * 1_000_000_000n
  const second = now - 60n * 1_000_000_000n
  const start = now - 10n * 60n * 1_000_000_000n
  const point = (at: bigint, status: bigint, count: bigint, sum: number, bucketCounts: bigint[]) => protobuf.concat(
    protobuf.fixed64(2, start),
    protobuf.fixed64(3, at),
    protobuf.fixed64(4, count),
    protobuf.double(5, sum),
    protobuf.packedFixed64(6, bucketCounts),
    protobuf.packedDouble(7, [0.1, 0.25, 0.5, 1, 2.5, 5]),
    protobuf.bytes(9, stringAttribute('http.request.method', 'GET')),
    protobuf.bytes(9, integerAttribute('http.response.status_code', status)),
  )
  const histogram = protobuf.concat(
    protobuf.bytes(1, point(first, 200n, 100n, 20, [20n, 30n, 30n, 15n, 5n, 0n, 0n])),
    protobuf.bytes(1, point(second, 200n, 160n, 33, [30n, 50n, 50n, 25n, 5n, 0n, 0n])),
    protobuf.bytes(1, point(first, 503n, 5n, 4, [0n, 0n, 1n, 2n, 2n, 0n, 0n])),
    protobuf.bytes(1, point(second, 503n, 10n, 8, [0n, 0n, 2n, 4n, 4n, 0n, 0n])),
    protobuf.integer(2, 2n),
  )
  const metric = protobuf.concat(
    protobuf.string(1, 'http.server.request.duration'),
    protobuf.string(3, 's'),
    protobuf.bytes(9, histogram),
  )
  const scopeMetrics = protobuf.bytes(2, metric)
  const resourceAttributes: Array<[string, string]> = [
    ['owndock.organization.id', organizationId],
    ['owndock.project.id', projectId],
    ['service.name', applicationId],
    ['deployment.environment.name', 'disposable-production'],
    ['owndock.release.id', 'disposable-release'],
    ['owndock.runtime_target.id', 'disposable-target'],
    ['owndock.managed_host.id', 'disposable-host'],
    ['service.instance.id', 'disposable-instance'],
  ]
  const resource = protobuf.concat(...resourceAttributes.map(([key, value]) => protobuf.bytes(1, stringAttribute(key, value))))
  const payload = protobuf.bytes(1, protobuf.concat(protobuf.bytes(1, resource), protobuf.bytes(2, scopeMetrics)))
  const response = await request.post(`${prometheusURL}/api/v1/otlp/v1/metrics`, {
    headers: { 'Content-Type': 'application/x-protobuf' },
    data: payload,
  })
  expect(response.status()).toBe(200)

  let ingested = false
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const query = await request.get(`${prometheusURL}/api/v1/query`, {
      params: { query: `http_server_request_duration_count{owndock_project_id="${projectId}",service_name="${applicationId}"}` },
    })
    if (query.ok()) {
      const result = await query.json() as { data?: { result?: unknown[] } }
      if (result.data?.result?.length) {
        ingested = true
        break
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  expect(ingested).toBe(true)
  return new Date(Number(now / 1_000_000n))
}

test('fresh installation covers bootstrap, core resources, session revocation, and Viewer boundaries', async ({ page, request }) => {
  test.setTimeout(90_000)
  const failedAPIResponses: string[] = []
  // This stack has no operations worker. Only the two owner visits probe it.
  let ownerSession = true
  let deniedProbes = 0
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname
    if (ownerSession && path === '/api/v1/ops-center' && response.request().method() === 'GET' && response.status() === 403) {
      deniedProbes++
      return
    }
    if (path === '/api/v1/auth/me' && response.status() === 401) return
    if (path.startsWith('/api/v1/') && response.status() >= 400) {
      failedAPIResponses.push(`${response.request().method()} ${path} ${response.status()}`)
    }
  })

  await page.goto('/setup')
  await page.getByLabel('组织名称').fill('OwnDock Web E2E')
  await page.getByLabel('Owner 姓名').fill('Disposable Owner')
  await page.getByLabel('Owner 邮箱').fill(ownerEmail)
  await page.getByLabel('Owner 密码').fill(ownerPassword)
  await page.getByLabel('确认密码').fill(ownerPassword)
  await page.getByLabel('Bootstrap Token').fill(bootstrapToken ?? '')
  await page.getByRole('button', { name: '创建 Owner', exact: true }).click()
  await expect(page).toHaveURL(/\/overview$/)
  await expect(page.getByRole('heading', { name: '运行总览' })).toBeVisible()

  await page.getByRole('menuitem', { name: '项目', exact: true }).click()
  await page.getByRole('button', { name: '创建项目', exact: true }).click()
  const projectDialog = page.getByRole('dialog')
  await projectDialog.getByLabel('项目名称', { exact: true }).fill('Disposable Web Project')
  await projectDialog.locator('button[type="submit"]').click()
  await expect(page).toHaveURL(/\/projects\/[^/]+$/)
  const projectId = page.url().match(/\/projects\/([^/?#]+)/)?.[1]
  expect(projectId).toBeTruthy()
  await expect(page.getByText('最近部署', { exact: true })).toBeVisible()

  const ownerTokenBeforeRotation = await currentToken(page)
  const meResponse = await request.get('/api/v1/auth/me', { headers: { Authorization: `Bearer ${ownerTokenBeforeRotation}` } })
  expect(meResponse.status()).toBe(200)
  const me = await meResponse.json() as { organization_id: string }
  const applicationResponse = await request.post(`/api/v1/projects/${projectId}/applications`, {
    headers: { Authorization: `Bearer ${ownerTokenBeforeRotation}` },
    data: { name: 'Disposable Checkout API' },
  })
  expect(applicationResponse.status()).toBe(201)
  const application = await applicationResponse.json() as { id: string; name: string }
  const metricsAt = await ingestApplicationMetrics(request, me.organization_id, projectId ?? '', application.id)
  const metricsTo = new Date(Math.floor(metricsAt.getTime() / 60_000) * 60_000)
  const metricsResponse = await request.get('/api/v1/monitoring/query', {
    headers: { Authorization: `Bearer ${ownerTokenBeforeRotation}` },
    params: {
      from: new Date(metricsTo.getTime() - 24 * 60 * 60 * 1000).toISOString(),
      to: metricsTo.toISOString(),
      step: '5m',
    },
  })
  expect(metricsResponse.status()).toBe(200)
  const metrics = await metricsResponse.json() as { status: string; services: Array<{ application_id: string }> }
  expect(metrics.services, JSON.stringify(metrics)).toContainEqual(expect.objectContaining({ application_id: application.id }))

  await page.getByRole('menuitem', { name: '主机', exact: true }).click()
  await page.getByRole('button', { name: '注册第一台主机', exact: true }).click()
  const hostDialog = page.getByRole('dialog')
  await hostDialog.getByLabel('主机名称').fill('disposable-agent-host')
  const hostMetricsRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/v1/monitoring/query' && Boolean(url.searchParams.get('managed_host_id'))
  })
  await hostDialog.locator('button[type="submit"]').click()
  await hostMetricsRequest
  await expect(page).toHaveURL(/\/managed-hosts\/[^/]+$/)
  await expect(page.getByRole('heading', { name: 'disposable-agent-host' })).toBeVisible()
  await expect(page.getByText('连接与身份', { exact: true })).toBeVisible()
  await expect(page.getByText('该主机最近一小时没有上报受管容器样本。', { exact: true })).toBeVisible()

  const monitoringPageResponse = page.waitForResponse((response) => {
    const url = new URL(response.url())
    return url.pathname === '/api/v1/monitoring/query' && !url.searchParams.has('managed_host_id')
  })
  await page.getByRole('menuitem', { name: '监控', exact: true }).click()
  const monitoringPageMetrics = await (await monitoringPageResponse).json() as { status: string; services: Array<{ application_id: string }> }
  expect(monitoringPageMetrics.services, JSON.stringify(monitoringPageMetrics)).toContainEqual(expect.objectContaining({ application_id: application.id }))
  const serviceRow = page.locator('.service-observability .ant-table-tbody tr.ant-table-row').filter({ hasText: application.name })
  await expect(serviceRow).toBeVisible({ timeout: 15_000 })
  await serviceRow.click()
  await expect(page).toHaveURL(new RegExp(`/monitoring/services/${application.id}`))
  await expect(page.getByRole('heading', { name: application.name })).toBeVisible()
  await page.locator('.od-app-sections button').filter({hasText:'实例'}).click()
  await expect(page.getByText('运行实例与资源', { exact: true })).toBeVisible()

  await page.getByRole('menuitem', { name: '模板管理', exact: true }).click()
  const template = page.locator('.template-card').first()
  await expect(template).toBeVisible()
  await template.click()
  await expect(page).toHaveURL(/\/templates\/[^/]+$/)
  await expect(page.getByText('不可变内置模板', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: '返回模板管理', exact: true }).click()
  await page.getByRole('button', { name: '新增模板', exact: true }).click()
  const templateDialog = page.getByRole('dialog')
  await templateDialog.getByLabel('模板 ID').fill('disposable-http-service')
  await templateDialog.getByLabel('中文名称').fill('一次性 HTTP 服务')
  await templateDialog.getByLabel('English name').fill('Disposable HTTP service')
  await templateDialog.getByLabel('中文说明').fill('用于真实数据库验收的组织模板')
  await templateDialog.getByLabel('English description').fill('Organization template for real database acceptance')
  await templateDialog.getByLabel('所需环境变量键（逗号分隔）').fill('PORT')
  await templateDialog.getByRole('button', { name: '创建版本 1', exact: true }).click()
  await expect(page).toHaveURL(/\/templates\/disposable-http-service$/)
  await expect(page.getByText('版本化自定义模板', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('版本化自定义模板', { exact: true })).toBeVisible()

  await page.goto(`/projects/${projectId}/applications`)
  await page.getByRole('button', { name: '创建应用', exact: true }).click()
  const newApp = page.getByRole('dialog')
  await newApp.getByLabel('名称', { exact: true }).fill('Template Checkout')
  await newApp.getByRole('combobox').click()
  await page.locator('.ant-select-dropdown:visible').getByText('一次性 HTTP 服务 · v1', { exact: true }).click()
  await expect(newApp.locator('.template-preview')).toContainText('PORT')
  const created = page.waitForResponse(response => response.url().endsWith('/applications') && response.request().method() === 'POST')
  await newApp.locator('button[type=submit]').click()
  expect(await (await created).json()).toMatchObject({
    template_snapshot: { template_id: 'disposable-http-service', template_version: 1, runtime_spec: { environment_keys: ['PORT'] } },
  })
  await expect(page).toHaveURL(/build-configurations\?application_id=/)
  await page.reload()
  await page.getByRole('button', { name: '创建配置' }).click()
  await expect(newApp.getByText('PORT', { exact: true })).toBeVisible()
  await newApp.getByRole('combobox', { name: '流水线模板' }).click()
  await page.locator('.ant-select-dropdown:visible').getByText('并行检查').click()
  await newApp.getByText('应用模板', { exact: true }).click()
  await expect(newApp.getByLabel('检查阶段 2')).toHaveValue('test')
  await page.keyboard.press('Escape')

  const projectApi = `/api/v1/projects/${projectId}`
  const headers = { Authorization: `Bearer ${await currentToken(page)}` }
  const createRecord = async (path: string, data: object) => {
    const response = await request.post(projectApi + path, { headers, data })
    expect(response.status(), path).toBe(201)
    return (await response.json() as { id: string }).id
  }
  const sourceId = await createRecord('/source-repositories', {
    name: 'Template source', repository_url: 'https://github.com/owndock/owndock.git', default_branch: 'main',
  })
  const registryId = await createRecord('/registry-credentials', {
    name: 'Template registry', server: 'registry.example.com', authentication_mode: 'anonymous',
  })
  const configurations = '/applications/' + new URL(page.url()).searchParams.get('application_id') + '/build-configurations'
  const configId = await createRecord(configurations, {
    name: 'Template build', source_repository_id: sourceId, registry_credential_id: registryId,
    image_repository: 'registry.example.com/test/template', dockerfile_path: 'Dockerfile', context_path: '.',
    target_platform: 'linux/amd64', timeout_seconds: 1800, max_concurrency: 1, auto_create_release: true,
    allowed_refs: ['refs/heads/main'],
  })
  await page.reload()
  await page.getByRole('row').filter({ hasText: 'Template build' }).getByRole('button', { name: /编.*辑/ }).click()
  await newApp.getByRole('combobox', { name: '流水线模板' }).click()
  await page.locator('.ant-select-dropdown:visible').getByText('并行检查').click()
  await newApp.getByText('应用模板', { exact: true }).click()
  await newApp.getByLabel('检查阶段 1').fill('style')
  await newApp.locator('button[type=submit]').click()
  await expect(newApp).not.toBeVisible()
  const saved = await request.get(projectApi + configurations + '/' + configId, { headers })
  expect(await saved.json()).toMatchObject({
    version: 2, source_repository_id: sourceId, registry_credential_id: registryId,
    pipeline: { checks: ['style', 'test'], limit: 2, rules: { test: { parallel: true } } },
  })

  const templateAppId = new URL(page.url()).searchParams.get('application_id')
  const firstEnv = await createRecord('/environments', { application_id: application.id, name: 'dev', stage: 'development', variables: { FIRST: 'first-value' } })
  await page.goto(`/projects/${projectId}/applications`)
  await page.getByRole('row').filter({ hasText: 'Template Checkout' }).getByText('管理环境').click()
  await expect(page.getByText('FIRST', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '创建环境' }).click()
  await newApp.getByLabel('名称', { exact: true }).fill('dev')
  await newApp.getByPlaceholder(/PORT=8080/).fill('PORT=9010')
  const posting = page.waitForResponse(response => response.url().endsWith('/environments') && response.request().method() === 'POST')
  await newApp.locator('button[type=submit]').click()
  const result = await (await posting).json() as { id: string; created_at: string }
  expect(result).toMatchObject({ application_id: templateAppId, variable_keys: ['PORT'] })
  expect(result.id).not.toBe(firstEnv)
  const paged = await request.get(projectApi + '/environments', {
    headers, params: { application_id: templateAppId!, eligibility: 'development', q: 'DEV', limit: 1 },
  })
  expect(await paged.json()).toMatchObject({ items: [{ id: result.id, variable_keys: ['PORT'] }], next_cursor: '' })
  const enrolled = await request.get('/api/v1/managed-hosts?q=disposable-agent&limit=1', { headers })
  expect(await enrolled.json()).toMatchObject({ items: [{ name: 'disposable-agent-host' }], next_cursor: '' })
  const online = await request.get('/api/v1/managed-hosts?q=disposable-agent&eligibility=online', { headers })
  expect(await online.json()).toEqual({ items: [], next_cursor: '' })
  const scoped = await request.get(projectApi + '/environments?application_id=' + templateAppId, { headers })
  const listed = await scoped.json() as { items: { created_at: string }[] }
  expect(listed.items).toHaveLength(1)
  expect(listed.items[0]).toEqual({ ...result, created_at: expect.any(String) })
  expect(Date.parse(listed.items[0]?.created_at ?? '')).toBe(Date.parse(result.created_at))
  expect(JSON.stringify(result)).not.toContain('9010')
  await page.reload()
  await page.locator('table').getByText('dev', { exact: true }).click()
  await expect(page).toHaveURL(new RegExp('environment_id=' + result.id))
  await expect(page.getByRole('heading', { name: 'Template Checkout' })).toBeVisible()
  await expect(page.getByRole('link', { name: '访问地址', exact: true })).toHaveAttribute('href', new RegExp('environment_id=' + result.id))
  await page.getByRole('combobox', { name: '应用环境' }).click()
  await page.locator('.ant-select-dropdown:visible').getByText('全部环境').click()
  await expect(page).not.toHaveURL(/environment_id=/)

  const secondaryLogin = await request.post('/api/v1/auth/login', { data: { email: ownerEmail, password: ownerPassword } })
  expect(secondaryLogin.status()).toBe(200)
  await page.goto('/account')
  await expect(page.getByRole('heading', { name: '账号与会话' })).toBeVisible()
  await expect(page.getByText('当前', { exact: true })).toBeVisible()
  const revokeSecondarySession = page.locator('.account-security-grid .ant-table-tbody button.ant-btn-dangerous')
  await revokeSecondarySession.click()
  await page.locator('.ant-modal-confirm').locator('button.ant-btn-primary').click()
  await expect(page.getByText('会话已撤销', { exact: true })).toBeVisible()
  await expect(revokeSecondarySession).toHaveCount(0)
  await page.getByLabel('当前密码').fill(ownerPassword)
  await page.getByLabel('新密码', { exact: true }).fill(rotatedOwnerPassword)
  await page.getByLabel('确认新密码').fill(rotatedOwnerPassword)
  await page.getByRole('button', { name: '修改密码', exact: true }).click()
  await expect(page.getByText(/密码已修改/)).toBeVisible()
  await expect(page).toHaveURL(/\/account$/)

  await page.getByLabel('界面语言').click()
  await page.locator('.ant-select-dropdown:visible').getByText('English', { exact: true }).click()
  await expect(page.getByRole('menuitem', { name: 'Projects', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('menuitem', { name: 'Projects', exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('owndock.locale'))).toBe('en-US')

  const ownerToken = await currentToken(page)
  expect(ownerToken).not.toBe('')
  ownerSession = false
  const viewerInvitationToken = await createViewerInvitation(request, ownerToken)
  await page.evaluate(() => sessionStorage.removeItem('owndock.session.v1'))
  await page.goto(`/accept-invitation#token=${encodeURIComponent(viewerInvitationToken)}`)
  await expect(page).toHaveURL(/\/accept-invitation$/)
  await expect(page.getByLabel('Invitation token')).toHaveValue(viewerInvitationToken)
  await page.getByLabel('Name', { exact: true }).fill('Disposable Viewer')
  await page.getByLabel('Password', { exact: true }).fill(viewerPassword)
  await page.getByLabel('Confirm password').fill(viewerPassword)
  await page.getByRole('button', { name: 'Accept and sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/overview$/)

  const viewerToken = await currentToken(page)
  const addViewer = await request.post(`/api/v1/projects/${projectId}/members`, { headers: { Authorization: `Bearer ${ownerToken}` }, data: { email: viewerEmail, role: 'viewer' } })
  expect(addViewer.status()).toBe(201)
  for (const name of ['Paging Alpha', 'Paging Bravo', 'Paging Charlie']) {
    expect((await request.post('/api/v1/projects', { headers: { Authorization: `Bearer ${ownerToken}` }, data: { name } })).status()).toBe(201)
  }
  const queryProjects = (params: Record<string, string>, token = ownerToken) =>
    request.get('/api/v1/projects', { headers: { Authorization: `Bearer ${token}` }, params })
  const ids = new Set<string>()
  let cursor = ''
  for (let i = 0; i < 3; i++) {
    const response = await queryProjects({ limit: '1', q: 'pAGING', ...(cursor && { cursor }) })
    expect(response.status()).toBe(200)
    const result = await response.json() as { items: { id: string }[]; next_cursor: string }
    expect(result.items).toHaveLength(1)
    ids.add(result.items[0]!.id)
    cursor = result.next_cursor
    if (i === 0) expect((await queryProjects({ limit: '1', q: 'changed', cursor })).status()).toBe(400)
    if (i < 2) expect(cursor).toBeTruthy()
  }
  expect(ids.size).toBe(3)
  expect(cursor).toBe('')
  expect((await queryProjects({ limit: '101' })).status()).toBe(400)
  expect(await (await queryProjects({ q: '.*' })).json()).toEqual({ items: [], next_cursor: '' })
  expect(await (await queryProjects({ q: 'Paging' }, viewerToken)).json()).toEqual({ items: [], next_cursor: '' })
  expect(await (await queryProjects({ limit: '1' }, viewerToken)).json()).toEqual({
    items: [expect.objectContaining({ id: projectId })], next_cursor: '',
  })
  const apps = await request.get(`${projectApi}/applications`, { headers: { Authorization: `Bearer ${ownerToken}` }, params: { id: application.id, q: 'checkout' } })
  expect(await apps.json()).toMatchObject({ items: [{ id: application.id }], next_cursor: '' })
  await page.getByRole('menuitem', { name: 'Projects', exact: true }).click()
  await expect(page.getByText('Disposable Web Project', { exact: true })).toBeVisible()

  ownerSession = true
  await replaceBrowserLogin(page, ownerEmail, rotatedOwnerPassword)
  // Exercise the actual dropdown against MongoDB, outside the default 30 rows.
  const ownerHeaders = { Authorization: `Bearer ${await currentToken(page)}` }
  const scope = [...ids][0]!
  const appPath = `/api/v1/projects/${scope}/applications`
  for (let i = 0; i < 32; i++) {
    const created = await request.post(appPath, { headers: ownerHeaders, data: { name: 'Picker app ' + String(i).padStart(2, '0') } })
    expect(created.status()).toBe(201)
  }
  const first = await (await request.get(appPath + '?limit=30', { headers: ownerHeaders })).json() as { items: { id: string }[]; next_cursor: string }
  expect(first.items).toHaveLength(30)
  const second = await (await request.get(appPath, { headers: ownerHeaders, params: { limit: 30, cursor: first.next_cursor } })).json() as { items: { id: string; name: string }[]; next_cursor: string }
  expect(second.items).toHaveLength(2)
  expect(second.next_cursor).toBe('')
  expect(new Set([...first.items, ...second.items].map(row => row.id)).size).toBe(32)
  const choice = second.items[0]!
  await page.goto('/monitoring?project_id=' + scope)
  const filters = page.locator('.monitoring-filter-card')
  const picker = filters.getByRole('combobox').nth(2)
  await picker.click()
  const dropdown = page.locator('.ant-select-dropdown:visible')
  await expect(dropdown.getByText('Load more')).toBeVisible()
  await picker.fill(choice.name.toUpperCase())
  await dropdown.getByText(choice.name, { exact: true }).click()
  await expect(filters).toContainText(choice.name)
  await page.goto('/monitoring?project_id=' + scope + '&application_id=' + choice.id)
  await expect(filters).toContainText(choice.name)
  await page.goto(`/projects/${projectId}/project-members`)
  const viewerRow = page.getByRole('row').filter({ hasText: viewerEmail })
  await viewerRow.getByRole('button', { name: 'Remove', exact: true }).click()
  await page.locator('.ant-modal-confirm').getByRole('button', { name: 'OK', exact: true }).click()
  await expect(page.getByText('Project member removed', { exact: true })).toBeVisible()
  await expect(viewerRow).toHaveCount(0)
  const revokedProjectAccess = await request.get(`/api/v1/projects/${projectId}`, { headers: { Authorization: `Bearer ${viewerToken}` } })
  expect([403, 404]).toContain(revokedProjectAccess.status())

  ownerSession = false
  // The URL changes before the dashboard finishes its authenticated reads.
  // Do not revoke the viewer token while those requests are still in flight.
  await Promise.all([
    ...['alerts', 'overview', 'monitoring/query'].map(path =>
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/' + path
        && response.request().method() === 'GET' && response.ok())),
    replaceBrowserLogin(page, viewerEmail, viewerPassword),
  ])
  const viewerRevokedSession = await currentToken(page)
  const viewerLogout = await request.post('/api/v1/auth/logout', { headers: { Authorization: `Bearer ${viewerRevokedSession}` } })
  expect(viewerLogout.status()).toBe(204)
  await page.reload()
  await expect(page).toHaveURL(/\/login$/)

  await page.evaluate(() => sessionStorage.setItem('owndock.locale', 'zh-CN'))
  await login(page, viewerEmail, viewerPassword)
  await page.getByRole('menuitem', { name: '项目', exact: true }).click()
  await expect(page.getByRole('button', { name: '创建项目', exact: true })).toHaveCount(0)
  await page.goto('/settings')
  await expect(page.getByText('只有组织 Owner 可以查看或修改主机终端策略。', { exact: true })).toBeVisible()

  expect(deniedProbes).toBe(2)
  expect(failedAPIResponses).toEqual([])
})
