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

test('global search uses a server type filter and opens a menu via keyboard',async ({page})=>{
  await installAuthenticatedFixtures(page)
  await page.goto('/overview')
  await page.getByRole('button',{name:'搜索',exact:true}).click()
  const dialog = page.getByRole('dialog',{name:'搜索资源'})
  const field = dialog.locator('#global-resource-search')
  await dialog.locator('.od-search-filters').getByText('应用',{exact:true}).click()
  const colors = await dialog.locator('.od-search-filters button').evaluateAll(buttons =>
    buttons.map(button => [button.getAttribute('aria-pressed'),getComputedStyle(button).backgroundColor]))
  expect(colors.find(([pressed])=>pressed==='true')?.[1]).not.toBe(colors.find(([pressed])=>pressed==='false')?.[1])
  const pending = page.waitForRequest(req=>req.url().includes('/api/v1/search?'))
  await field.fill('Payments')
  expect(new URL((await pending).url()).searchParams.get('types')).toBe('application')
  await expect(dialog.locator('.global-search-result')).toHaveCount(1)
  await expect(dialog.locator('.global-search-result')).toContainText('Payments API')
  await dialog.locator('.od-search-filters').getByText('菜单',{exact:true}).click()
  await field.fill('诊断工具')
  await field.press('ArrowDown')
  await expect(dialog.locator('[data-active=true]')).toContainText('诊断工具')
  await field.press('Enter')
  await expect(page).toHaveURL(/\/ops-tools$/)
})

test('keyboard opens an app workspace and keeps the instance scope in logs',async ({page})=>{
  await installAuthenticatedFixtures(page)
  await page.setViewportSize({width:390,height:850})
  await page.goto('/overview')
  await expect(page.getByRole('button',{name:'搜索',exact:true})).toBeVisible()
  await page.keyboard.press('Control+K')
  const dialog=page.getByRole('dialog',{name:'搜索资源'})
  await dialog.locator('.od-search-filters').getByText('应用',{exact:true}).click()
  const field=dialog.locator('#global-resource-search')
  await field.fill('Payments')
  await expect(dialog.getByRole('button',{name:'工作台 · Payments API'})).toBeVisible()
  await field.press('ArrowDown')
  await field.press('Shift+Enter')
  await expect(page).toHaveURL(/monitoring\/services\/application-1\?project_id=project-1/)
  await page.getByText('资源趋势',{exact:true}).click()
  const cpu=page.locator('.od-hotspots article').filter({hasText:'CPU'})
  await expect(cpu).toContainText('24.5%')
  await expect(cpu.getByText('实例日志')).toHaveAttribute('href',/instance_id=instance-1.*from=.*to=/)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('container sorting is local and reversible',async ({page})=>{
  await installAuthenticatedFixtures(page)
  await page.route('**/projects/project-1/runtime-inventory?*',route=>route.fulfill({json:{items:['healthy','unhealthy'].map((health,index)=>({
    runtime_id:'id-'+index,name:'worker-'+index,runtime_target_id:'target-1',presence:'present',ports:[],
    container:{state:'running',health},observed_at:'2026-10-02T08:00:00Z',
  }))}}))
  await page.goto(project+'containers')
  const first=page.locator('.od-container-row').first()
  await expect(first).toContainText('worker-0')
  await page.locator('.od-filter-summary .ant-select').click()
  await page.getByText('异常优先',{exact:true}).click()
  await expect(first).toContainText('worker-1')
  await expect(page.locator('.od-container-hint')).toContainText('健康检查未通过')
  await page.getByRole('button',{name:'重置筛选'}).click()
  await expect(first).toContainText('worker-0')
})

test('container actions, on-demand metrics and scoped workspace fit a phone',async ({page})=>{
  await installAuthenticatedFixtures(page)
  const metrics:string[]=[]
  page.on('request',req=>{if(req.url().includes('/monitoring/query?')) metrics.push(req.url())})
  await page.route('**/projects/project-1/runtime-inventory?*',route=>route.fulfill({json:{items:[{
    runtime_id:'instance-1',name:'payments-api-1',runtime_target_id:'target-1',deployment_id:'deployment-1',
    presence:'present',ports:[],container:{state:'running',health:'unhealthy',image_digest:'sha256:'+'a'.repeat(64)},
    observed_at:'2026-10-02T08:00:00Z',controllable:true,
  }]}}))
  await page.setViewportSize({width:390,height:850})
  await page.goto(project+'containers')
  const row=page.locator('.od-container-row')
  await expect(row).toContainText('payments-api-1')
  const request=page.waitForRequest(req=>req.url().includes('health=unhealthy'))
  await page.locator('.od-container-toolbar').getByText('不健康').click()
  await request
  await page.getByText('仅看本页异常',{exact:false}).click()
  await expect(page.locator('.od-filter-summary')).toContainText('1 / 1')
  await page.getByRole('button',{name:'重置筛选'}).click()
  await expect(page.locator('.od-filter-summary').getByRole('checkbox')).not.toBeChecked()
  await page.locator('.od-containers summary').click()
  await expect(page.locator('.od-container-meta')).toContainText('instance-1')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(metrics).toHaveLength(0)
  await row.getByText('近一小时趋势').click()
  await expect.poll(()=>metrics.length).toBe(1)
  expect(new URL(metrics[0]!).searchParams.get('instance_id')).toBe('instance-1')
  await row.getByText('Payments API').click()
  await expect(page).toHaveURL(/monitoring\/services\/application-1.*environment_id=environment-1/)
  await page.getByText('资源趋势',{exact:true}).click()
  await expect(page.locator('.monitoring-chart-grid')).toContainText('网络接收')
  await expect(page).toHaveURL(/chart=resources/)
  await page.reload()
  await expect(page.locator('.monitoring-chart-grid')).toContainText('网络接收')
})

test('Git quick deployment saves two development rules and retries the same build',async ({page})=>{
  await installAuthenticatedFixtures(page)
  const base='**/projects/project-1/'
  for(const [key,items] of Object.entries({
    'registry-credentials':[{id:'reg',name:'Demo registry',server:'registry.example.test'}],
    environments:[{id:'dev',name:'Development QA',stage:'development',application_id:'application-1'},{id:'prod',name:'Forbidden prod',stage:'production',application_id:'application-1'}],
    'runtime-targets':[{id:'node',name:'QA Agent',managed_host_id:'host-a',connection_mode:'agent',status:'ready'},{id:'peer',name:'Second Agent',managed_host_id:'host-b',connection_mode:'agent',status:'ready'}],
  })) await page.route(base+key+'*',route=>route.fulfill({json:{items}}))
  let created=0
  const keys:string[]=[]
  await page.route(base+'applications/application-1/build-configurations',route=>{
    if(route.request().method()!=='POST')return route.fallback()
    const body=route.request().postDataJSON() as Record<string,unknown>
    expect(body.automatic_deployments).toEqual([{environment_id:'dev',runtime_target_id:'node'},{environment_id:'dev',runtime_target_id:'peer'}])
    expect(body.allowed_refs).toEqual(['refs/heads/main'])
    expect(body.context_path).toBe('services/api')
    expect(body.dockerfile_path).toBe('services/api/Dockerfile')
    created++
    return route.fulfill({json:{id:'pipeline-qa',...body}})
  })
  await page.route(base+'builds',route=>{
    if(route.request().method()!=='POST')return route.fallback()
    const body=route.request().postDataJSON() as {build_configuration_id:string;idempotency_key:string}
    expect(body.build_configuration_id).toBe('pipeline-qa')
    keys.push(body.idempotency_key)
    return keys.length===1 ? route.fulfill({status:409,json:{error:{code:'conflict',message:'try again'}}}) : route.fulfill({json:{id:'build-1'}})
  })
  await page.goto('/projects/project-1/build-configurations?application_id=application-1')
  await page.getByRole('button',{name:'Git 快速部署'}).click()
  const wizard=page.locator('.od-quick')
  await wizard.locator('#name').fill('qa-demo')
  async function pick(id:string, name:string){
    await wizard.locator('#'+id).click()
    const input = wizard.locator('#'+id)
    await expect(input).toHaveAttribute('aria-expanded','true')
    const list = await input.getAttribute('aria-controls')
    const pop = page.locator(`.ant-select-dropdown:has([id="${list}"])`)
    await expect(pop.getByText(name,{exact:false}).first()).toBeVisible()
    await expect(pop).not.toContainText('Forbidden prod')
    await pop.locator('.ant-select-item-option').filter({hasText:name}).click()
    await expect(input).toHaveAttribute('aria-expanded','false')
    await expect(pop).toBeHidden()
  }
  await pick('source','Payments source')
  await pick('registry','Demo registry')
  await wizard.locator('#image').fill('registry.example.test/team/api')
  await wizard.locator('#dockerfile').fill('other/Dockerfile')
  await wizard.getByRole('combobox',{name:'选择同仓库流水线'}).click()
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({hasText:'Payments image'}).click()
  await expect(wizard.locator('#dockerfile')).toHaveValue('Dockerfile')
  await wizard.locator('#dockerfile').fill('services/api/Dockerfile')
  await wizard.locator('#context').fill('services/api2')
  await wizard.getByText('下一步').click()
  await expect(wizard.getByText(/请填写构建目录内/)).toBeVisible()
  await wizard.getByText('使用 Dockerfile 所在目录').click()
  await expect(wizard.locator('#context')).toHaveValue('services/api')
  await wizard.getByText('下一步').click()
  await pick('environment','Development QA')
  await pick('target','QA Agent')
  await pick('peer','QA Agent')
  await expect(wizard.getByRole('button',{name:'下一步'})).toBeDisabled()
  await pick('peer','Second Agent')
  await wizard.getByText('下一步').click()
  await expect(wizard.locator('.ant-descriptions')).toContainText('Development QA')
  await wizard.getByText('保存并构建部署').click()
  await wizard.getByText('重试构建').click()
  await expect(page).toHaveURL(/builds\/build-1/)
  expect(created).toBe(1)
  expect(keys).toHaveLength(2)
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBe(keys[0])
})

test('inspection prioritizes capacity incidents and filters healthy probes', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  await page.route('**/api/v1/ops-center', route => route.fulfill({ json: {
    updated: Math.floor(Date.now()/1000), jobs:[], next_backup:0,
    probes:{API:0,'Git standby':1,'Free inodes':3,'Memory reserve':0},disks:{},
  }}))
  await page.goto('/inspection')
  const table=page.locator('.od-checks')
  await expect(table.locator('tbody tr').first()).toContainText('可用文件索引')
  await expect(table).toContainText('API')
  await page.getByRole('button',{name:'只看异常'}).click()
  await expect(table).not.toContainText('API')
  await expect(table).toContainText('Git 备用通道')
  await expect(table).toContainText('检查构建机是否在线')
  await expect(table).toContainText('暂缓高负载任务')
})
