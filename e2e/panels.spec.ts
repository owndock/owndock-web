import { expect, test, type Page } from '@playwright/test'
import { installAuthenticatedFixtures } from './hermetic-fixtures'

const project = '/projects/project-1/'
const panels = [
  ['/projects', '创建项目'],
  ['/templates','新增模板'],
  ['/members','邀请用户'],
  ['/managed-hosts','注册主机'],
  ['/alerts','创建告警规则'],
  ['/slos','新建目标'],
  ['/tasks','操作审计'],
  [project+'applications','创建应用'],
  [project+'repositories','登记代码仓库'],
  [project+'runtime-targets','登记目标'],
  [project+'project-members','添加成员'],
  [project+'build-configurations?application_id=application-1','创建配置'],
  [project+'builds','发起构建'],
  [project+'deployments','发起部署'],
  [project+'deployments','多服务部署'],
  [project+'security','创建策略'],
  [project+'registry','上传镜像'],
  [project+'credentials','登记凭据'],
  ['/settings','重置验证器'],
  [project+'environments?application_id=application-1','创建环境'],
  [project+'releases?application_id=application-1','创建发布版本'],
  [project+'security?waiver_id=waiver-1',''],
  [project+'security?deployment_policy_id=deployment-policy-1',''],
  [project+'security?trust_policy_id=trust-policy-1',''],
  [project+'security?signing_profile_id=signing-profile-1',''],
  [project+'repositories?source_repository_id=repository-1',''],
  [project+'application-routes?application_route_id=route-1',''],
  [project+'build-configurations?application_id=application-1&build_configuration_id=build-configuration-1',''],
  [project+'artifacts/artifact-1?evidence_id=evidence-1',''],
] as const

async function checkPanel(page: Page, path: string, action: string) {
  await page.goto(path)
  if (action) await page.getByRole('button', { name: action, exact:true }).click({timeout:10000})
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const close = dialog.locator('.ant-modal-close, .ant-drawer-close')
  const body = dialog.locator('.ant-modal-body, .ant-drawer-body')
  for (const width of [1280, 320, 768]) {
    await page.setViewportSize({width, height:600})
    await expect(close).toBeInViewport({ratio:1})
    await expect.poll(() => body.evaluate(el => el.scrollWidth - el.clientWidth),{message:path+' '+width}).toBeLessThanOrEqual(1)
    const submit = dialog.locator('button[type=submit]').last()
    if (await submit.isVisible()) {
      // Settle responsive fields after the viewport changes before scrolling.
      await body.evaluate(async el => {
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
        el.scrollTop = el.scrollHeight
      })
      await submit.scrollIntoViewIfNeeded()
      await expect(submit).toBeInViewport({ratio:1})
      await expect(close).toBeInViewport({ratio:1})
    }
  }
}

for (const [path,action] of panels) {
  test('responsive panel '+path+' '+action, async ({page}) => {
    await installAuthenticatedFixtures(page)
    await page.emulateMedia({reducedMotion:'reduce'})
    await checkPanel(page,path,action)
  })
}


test('an invalid long form returns focus to the first error', async ({page}) => {
  await installAuthenticatedFixtures(page)
  await page.setViewportSize({ width: 390, height: 540 })
  await page.goto('/templates')
  await page.getByRole('button',{ name:'新增模板' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('button[type=submit]').click()
  await expect(dialog.locator('.ant-form-item-explain-error').first()).toBeInViewport()
  await expect(dialog.locator('.ant-form-item-has-error').first().locator('input').first()).toBeFocused()
  await expect(dialog.locator('.ant-modal-close')).toBeInViewport({ratio:1})
})

test('application search filters locally and restores all rows', async ({page}) => {
  await installAuthenticatedFixtures(page)
  await page.goto(project+'applications')
  const search = page.getByRole('textbox',{ name:'搜索应用' })
  const link = page.locator('.application-link').first()
  await expect(link).toBeVisible()
  await search.fill('unknown-app')
  await expect(page.getByText('没有匹配的应用')).toBeVisible()
  await search.fill('APPLICATION-1')
  await expect(link).toContainText('Payments API')
  await search.clear()
  await expect(link).toBeVisible()
})

const detailPages = [
  ['/managed-hosts/host-1', '.host-inventory'],
  ['/alerts/incident-1', '.alert-detail-main'],
  ['/templates/http-service', '.template-detail-hero'],
  ['/monitoring/services/application-1?project_id=project-1&range=1h', '.service-monitoring-page'],
  [project + 'artifacts/artifact-1', '.artifact-detail'],
  [project + 'builds/build-1', '.build-detail'],
  ['/projects/project-1', '.project-overview'],
  ['/account', '.account-security-page'],
  ['/settings', '.policy-fields'],
] as const

for (const [path, selector] of detailPages) {
  test('responsive detail ' + path, async ({ page }) => {
    await installAuthenticatedFixtures(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(path)
    const detail = page.locator(selector).first()
    await expect(detail).toBeVisible()
    for (const width of [320, 768, 1024]) {
      await page.setViewportSize({ width, height: 640 })
      await expect.poll(() => detail.evaluate(el => {
        const bounds = el.getBoundingClientRect()
        return Math.max(bounds.right - innerWidth, -bounds.left, el.scrollWidth - el.clientWidth)
      }), { message: path + ' at ' + width }).toBeLessThanOrEqual(1)
    }
  })
}

test('pipeline history keeps restore visible without nested table scrollbars', async ({ page }) => {
  await installAuthenticatedFixtures(page, { withBuildHistory: true })
  await page.goto(project + 'build-configurations?application_id=application-1&build_configuration_id=build-configuration-1')
  const drawer = page.getByRole('dialog')
  const history = drawer.locator('.configuration-history')
  const restore = history.getByRole('button', { name: /恢 *复/ }).first()
  await expect(restore).toBeVisible()
  for (const width of [1280, 320, 390, 768]) {
    await page.setViewportSize({ width, height: 600 })
    for (const expanded of [true, false]) {
      await history.locator('summary').first().click()
      await expect(history.locator('details').first()).toHaveJSProperty('open', expanded)
      await expect.poll(() => drawer.locator('.ant-table-content, .ant-table-wrapper').evaluateAll(nodes =>
        nodes.map(el => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight] as const)
          .filter(([x, y]) => x > 1 || y > 1)
      ), { message: 'table overflow at ' + width }).toEqual([])
      await restore.scrollIntoViewIfNeeded()
      await expect(restore).toBeInViewport({ ratio: 1 })
    }
  }
})

test('wide tables scroll horizontally inside one viewport', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto(project + 'build-configurations?application_id=application-1')
  const table = page.locator('.delivery-table .ant-table-content').first()
  await expect(table).toBeVisible()
  await expect.poll(() => table.evaluate(el => {
    el.scrollLeft = el.scrollWidth
    return el.scrollLeft > 0 && document.documentElement.scrollWidth <= innerWidth &&
      el.scrollHeight <= el.clientHeight + 1 && getComputedStyle(el.closest('.ant-table-wrapper')!).overflowX === 'visible'
  })).toBe(true)
})

test('resource search filters by label and ID, keeping dependent selections in scope', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.route(url => url.pathname === '/api/v1/projects', route => route.fulfill({
    json: { items: Array.from({ length: 25 }, (_, i) => ({ id: 'project-' + (i+1), name: i === 0 ? 'Group one' : 'Group ' + (i+1) })) },
  }))
  await page.route('**/api/v1/projects/project-25/**', route => route.fulfill({ json: { items: [] } }))
  await page.goto('/monitoring')
  const filters = page.locator('.monitoring-filter-card')
  const fields = filters.getByRole('combobox')
  const popup = page.locator('.ant-select-dropdown:visible')
  async function choose(index: number, query: string, name: string) {
    const input = fields.nth(index)
    await input.click()
    await input.fill('no-such-resource')
    await expect(popup.getByText('没有匹配项')).toBeVisible()
    await input.fill(query)
    await expect(popup.locator('.ant-select-item-option')).toHaveCount(1)
    await expect(popup.locator('.ant-select-item-option')).toContainText(name)
    await input.press('Enter')
    await expect(popup).toHaveCount(0)
  }
  await choose(0, '  GROUP ONE ', 'Group one')
  await choose(1, 'HOST-1', 'Primary host')
  await choose(2, 'payments', 'Payments API')
  await choose(3, 'ENVIRONMENT-1', 'Production')
  await choose(5, 'target-1', 'Primary target')
  await choose(0, 'PROJECT-25', 'Group 25')
  await expect(filters).not.toContainText('Payments API')
  await expect(filters).not.toContainText('Production')
  await expect(filters).not.toContainText('Primary target')
})

test('search a long fixed list in English without changing the saved schedule', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.addInitScript(() => {
    sessionStorage.setItem('owndock.locale', 'en-US')
    localStorage.setItem('owndock.theme', 'light')
  })
  await page.goto(project + 'registry')
  const input = page.getByRole('combobox', { name: 'Daily time' })
  await input.click()
  await input.fill('23:')
  const popup = page.locator('.ant-select-dropdown:visible')
  await expect(popup.getByText('Type to search')).toBeVisible()
  await expect(popup.locator('.ant-select-item-option')).toHaveCount(1)
  await input.press('Escape')
})

test('resource picker pages, retries and searches outside the loaded hosts', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  const hosts = Array.from({ length: 65 }, (_, n) => ({ id: 'node-' + n, name: 'Server ' + n }))
  const searches: string[] = []
  let fail = true
  await page.route(url => url.pathname === '/api/v1/managed-hosts', route => {
    const params = new URL(route.request().url()).searchParams
    const q = params.get('q') ?? ''
    const id = params.get('id')
    const offset = Number(params.get('cursor'))
    searches.push(params.toString())
    if (offset && fail) {
      fail = false
      return route.fulfill({ status: 503, json: { error: { code: 'unavailable' } } })
    }
    const rows = hosts.filter(h => id ? h.id === id : h.name.includes(q))
    return route.fulfill({ json: { items: rows.slice(offset, offset + 30), next_cursor: rows.length > offset + 30 ? String(offset + 30) : '' } })
  })
  await page.goto('/monitoring')
  const filters = page.locator('.monitoring-filter-card')
  const input = filters.getByRole('combobox').nth(1)
  const popup = page.locator('.ant-select-dropdown:visible')
  await input.click()
  await popup.getByText('加载更多').click()
  await popup.getByText('重试').click()
  await expect.poll(() => searches.filter(s => s.includes('cursor=30')).length).toBe(2)
  await input.fill('  Server 64 ')
  await popup.getByText('Server 64', { exact: true }).click()
  await expect(filters).toContainText('Server 64')
  await expect.poll(() => searches.some(s => s.includes('id=node-64'))).toBe(true)
  expect(searches.some(s => new URLSearchParams(s).get('q') === 'Server 64' && !s.includes('cursor'))).toBe(true)
  expect(searches.every(s => s.includes('limit=30'))).toBe(true)
})

test('dual-node health distinguishes peer failure from verified backup', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.route(url => url.pathname === '/api/v1/ops-center', route => route.fulfill({ json: {
    updated: Math.floor(Date.now() / 1000), next_backup: 0, delivered: 0, pending: 0, jobs: [], capacity: [],
    probes: { 'pair/replica/left': 0, 'pair/link/left': 3, 'pair/backup/right': 0 },
  } }))
  await page.goto('/ops-center')
  await expect(page.getByText('双节点服务', { exact: true })).toBeVisible()
  await expect(page.getByText('left · 节点互联 · 待检查')).toBeVisible()
  await expect(page.getByText('right · 备份校验 · 正常')).toBeVisible()
  await expect(page.getByText('pair/link/left')).toHaveCount(0)
})

test('operations pages keep backup actions separate from traffic and recovery', async ({page}) => {
  await installAuthenticatedFixtures(page)
  await page.goto('/ops-center')
  const nav = page.locator('.od-view-nav')
  await nav.getByText('流量与负载均衡').click()
  await expect(page).toHaveURL(/\/traffic$/)
  await expect(page.getByText('平台健康',{exact:true})).toHaveCount(0)
  await nav.getByText('备份与恢复').click()
  await expect(page).toHaveURL(/\/backups$/)
  await expect(nav.locator('[aria-current="page"]')).toHaveText('备份与恢复')
})
