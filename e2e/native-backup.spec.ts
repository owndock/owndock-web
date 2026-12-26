import { expect, test } from '@playwright/test'
import { hermeticNow, installAuthenticatedFixtures } from './hermetic-fixtures'

test('owner selects database and restores only its pinned offsite snapshot', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  const requests: unknown[] = []
  const snapshot = 'a'.repeat(64)
  await page.route('**/api/v1/ops-center', async route => {
    if (route.request().method() === 'POST') {
      requests.push(route.request().postDataJSON())
      await route.fulfill({ json: { accepted: true } })
      return
    }
    await route.fulfill({ json: {
      updated: Math.ceil(await page.evaluate(() => Date.now())/1000), probes: {}, disks: {}, next_backup: 1,
      databases: { sales: { engine: 'mysql', scheduled: true }, shop: { engine: 'postgres', scheduled: false } },
      jobs: [{ action: 'db_backup', source: 'sales', engine: 'mysql', state: 'ok', snapshot, size: 2048, started: 1 }],
    } })
  })
  await page.goto('/backups')
  const card = page.locator('.ant-card').filter({ hasText: '搜索业务数据库' }).last()
  await card.locator('.ant-select').first().click()
  await page.keyboard.type('sales')
  await page.locator('.ant-select-item-option').filter({ hasText: 'sales' }).first().click()
  await page.getByRole('button', { name: '备份数据库' }).click()
  await expect.poll(() => requests.length).toBe(1)
  await page.getByRole('button', { name: '验证恢复' }).click()
  await page.locator('.ant-popconfirm .ant-btn-primary').click()
  await expect.poll(() => requests).toEqual([{ action:'db_backup', name:'sales' },{ action:'db_restore', name:'sales', snapshot }])
})

test('owner submits a daily UTC plan without credentials', async ({page}) => {
  await installAuthenticatedFixtures(page)
  const requests: unknown[] = []
  await page.route('**/api/v1/ops-center', async route => {
    if (route.request().method() === 'POST') {
      requests.push(route.request().postDataJSON())
      await route.fulfill({json:{accepted:true}})
      return
    }
    await route.fulfill({json:{updated:Math.ceil(await page.evaluate(() => Date.now())/1000),probes:{'Offsite backup':0},disks:{},jobs:[],next_backup:1}})
  })
  await page.goto('/backups')
  await page.getByRole('button',{name:'登记数据库'}).click()
  const dialog=page.getByRole('dialog')
  await dialog.locator('#name').fill('billing')
  await dialog.locator('#container').fill('billing-db')
  await dialog.locator('#database').fill('billing')
  await dialog.locator('#days').fill('7')
  await dialog.getByRole('button',{name:'提交计划'}).click()
  await expect.poll(()=>requests).toEqual([{action:'db_plan',name:'billing',plan:{
    database:'billing',container:'billing-db',engine:'postgres',user:'backup',scheduled:true,days:7,hour:4,version:0,
  }}])
})

test('restore a covered timestamp and manage only its isolated instance',async ({page})=>{
  await installAuthenticatedFixtures(page)
  const requests: unknown[]=[]
  const now=Math.floor(Date.parse(hermeticNow)/1000)
  const pin='a'.repeat(32), instance='b'.repeat(32)
  await page.route('**/api/v1/ops-center',async route=>{
    if(route.request().method()==='POST'){
      requests.push(route.request().postDataJSON())
      await route.fulfill({json:{accepted:true}})
      return
    }
    const item={source:'shop',engine:'postgres',expires:now+86400}
    await route.fulfill({json:{updated:Math.ceil(await page.evaluate(() => Date.now())/1000)+1,probes:{},jobs:[],disks:{},next_backup:now,
      databases:{shop:{engine:'postgres',scheduled:false,continuous:true,days:1}},
      recovery:{windows:[{...item,id:pin,start:now-600,end:now-300}],
        instances:[{...item,id:instance,state:'running',target:now-450}]}}})
  })
  await page.goto('/backups')
  await page.locator('.ant-card').filter({hasText:'搜索业务数据库'}).last().locator('.ant-select').first().click()
  await page.locator('.ant-select-item-option').filter({hasText:'shop'}).first().click()
  const create=page.getByRole('button',{name:'创建恢复实例'})
  await expect(create).toBeDisabled()
  await page.getByRole('button',{name:/\d\d:\d\d:\d\d –/}).click()
  await create.click()
  await page.locator('.ant-popconfirm .ant-btn-primary').click()
  await expect.poll(()=>requests.length).toBe(1)
  await page.getByRole('button',{name:/停 *止/}).click()
  await expect.poll(()=>requests.length).toBe(2)
  await page.getByRole('button',{name:/删 *除/}).click()
  await page.locator('.ant-popconfirm').filter({hasText:'删除此恢复实例'}).locator('.ant-btn-primary').click()
  await expect.poll(()=>requests).toEqual([
    {name:'shop',snapshot:pin,action:'db_replay',target:now-450},
    {name:'shop',snapshot:instance,action:'db_stop'},
    {name:'shop',snapshot:instance,action:'db_delete'},
  ])
})

test('recovery center distinguishes stale capacity and pending offsite data', async ({page})=>{
  await installAuthenticatedFixtures(page)
  const now=Math.floor(Date.parse(hermeticNow)/1000)
  const item={source:'orders',engine:'postgres',start:now-600,end:now-300,expires:now+86400}
  await page.route('**/api/v1/ops-center',route=>route.fulfill({json:{
    updated:now,probes:{'Memory reserve':3,'Offsite backup':0,'Scheduled backup':3},disks:{},
    next_backup:now,capacity:{node:{updated:now,online:true,memory_bytes:300*1024**2,disk_bytes:8*1024**3,cpu_milli:500}},
    jobs:[{action:'backup',started:now,state:'blocked_low_memory',size:0}],
    databases:{orders:{engine:'postgres',continuous:true}},
    recovery:{windows:[{...item,id:'a'.repeat(32),state:'synced'},{...item,id:'b'.repeat(32),state:'pending'}]}
  }}))
  await page.goto('/ops-center')
  await expect(page.getByText('容量紧张')).toBeVisible()
  await expect(page.getByText('定时备份异常')).toBeVisible()
  await expect(page.getByText('内存不足，未执行').first()).toBeVisible()
  await expect(page.getByText(/归档已同步.*1 \/ 2/)).toBeVisible()
  await page.setViewportSize({width:390,height:844})
  await expect(page.getByText(/可用 CPU · 0\.50 核/)).toBeVisible()
  await expect(page.getByText(/内存还差 84 MiB/)).toBeVisible()
  await expect(page.getByText(/扣除预留后 0 MiB/)).toBeVisible()
})

test('drill metrics exclude rejected, failed and untimed runs',async ({page})=>{
  await installAuthenticatedFixtures(page)
  const now=Math.floor(Date.parse(hermeticNow)/1000)
  const job={action:'db_restore',node:'peer',source:'orders',started:now,state:'ok'}
  await page.route('**/api/v1/ops-center',route=>route.fulfill({json:{
    updated:now,probes:{},disks:{},jobs:[],next_backup:now,
    drills:[{...job,duration_ms:4000},{...job,duration_ms:8000},job,
      {...job,state:'failed',duration_ms:30000},{...job,state:'blocked_busy',duration_ms:1}]
  }}))
  await page.goto('/ops-center')
  await expect(page.getByText('平均耗时 6.0 秒')).toBeVisible()
  await expect(page.getByText('备用节点').first()).toBeVisible()
  await expect(page.getByText('其他维护任务执行中')).toBeVisible()
})

test('legacy API pairs completion events without exposing them as backups',async ({page})=>{
  await installAuthenticatedFixtures(page)
  const now=Math.floor(Date.parse(hermeticNow)/1000)
  const job={snapshot:'0',started:now-21,state:'ok',source:'shop'}
  await page.route('**/api/v1/ops-center',route=>route.fulfill({json:{
    updated:now,probes:{},disks:{},next_backup:now,
    jobs:[{...job,action:'drill_db_restore_peer'},{...job,action:'drill_finished',started:now}]
  }}))
  await page.goto('/ops-center')
  await expect(page.getByText('平均耗时 21.0 秒')).toBeVisible()
  await expect(page.getByText('shop',{exact:true})).toHaveCount(1)
  await expect(page.getByText('drill_finished')).toHaveCount(0)
})

for (const days of [undefined,1,7,14,30]) test('peer retention '+(days ?? 'legacy'),async ({page})=>{
  await installAuthenticatedFixtures(page)
  const now=Math.floor(Date.parse(hermeticNow)/1000), id='d'.repeat(32), pin='a'.repeat(32)
  const submitted: unknown[]=[]
  await page.route('**/api/v1/ops-center',route=>{
    if(route.request().method()==='POST'){
      submitted.push(route.request().postDataJSON())
      return route.fulfill({json:{accepted:true}})
    }
    const db={engine:'mongo',source:'shop',expires:now+3600}
    return route.fulfill({json:{updated:now,probes:{},disks:{},next_backup:now,
      jobs:[{action:'drill_instance_peer',snapshot:id,state:'ok',started:now,source:'shop'}],
      databases:{shop:{engine:'mongo',scheduled:false,continuous:true,days:7}},
      recovery:{retention_days:days ? [1,7,14,30] : undefined,windows:[{...db,id:pin,start:now-600,end:now-300}],
        instances:[{...db,id,state:'exited',target:now-450}]}}})
  })
  await page.goto('/backups')
  await expect(page.getByText('备用节点',{exact:true})).toBeVisible()
  await expect(page.getByText('24 小时内到期')).toBeVisible()
  await page.locator('.ant-card').filter({hasText:'搜索业务数据库'}).last().locator('.ant-select').first().click()
  await page.locator('.ant-select-item-option').filter({hasText:'shop'}).first().click()
  await page.getByRole('button',{name:/\d\d:\d\d:\d\d –/}).click()
  if (days) {
    const option=page.getByRole('radio',{name:days+' 天',exact:true})
    await page.getByText(days+' 天',{exact:true}).click()
    await expect(option).toBeChecked()
  } else {
    await expect(page.getByLabel('保留期限')).toHaveCount(0)
  }
  await page.getByRole('button',{name:'创建恢复实例'}).click()
  await expect(page.locator('.ant-popconfirm:visible')).toContainText('保留 '+(days ?? 1)+' 天')
  await page.locator('.ant-popconfirm .ant-btn-primary').click()
  await expect.poll(()=>submitted).toEqual([{name:'shop',action:'db_replay',snapshot:pin,target:now-450,...(days && days>1 ? {retention_days:days} : {})}])
})

test('owner renews a stopped instance using the displayed deadline',async ({page})=>{
  await installAuthenticatedFixtures(page)
  const now=Math.floor(Date.parse(hermeticNow)/1000),id='a'.repeat(32),expires=now+900
  let sent:unknown
  await page.route('**/api/v1/ops-center',route=>{
    if(route.request().method()==='POST'){
      sent=route.request().postDataJSON()
      return route.fulfill({json:{accepted:true}})
    }
    return route.fulfill({json:{updated:now,probes:{},disks:{},next_backup:now,jobs:[],
      recovery:{renewable:true,retention_days:[1,7,14,30],windows:[],instances:[
        {id,expires,source:'shop',engine:'mysql',state:'exited',target:now-60,node:'peer'}]}}})
  })
  await page.goto('/backups')
  await page.getByRole('button',{name:/续 *期/}).click()
  await page.getByText('延长 1 天',{exact:true}).click()
  await page.locator('.ant-select-item-option').filter({hasText:'延长 7 天'}).click()
  await page.locator('.ant-popconfirm .ant-btn-primary').click()
  await expect.poll(()=>sent).toEqual({action:'db_renew',name:'shop',snapshot:id,target:expires,retention_days:7})
})

test('owner sees upgrade admission failure and submits the pinned digest',async ({page})=>{
  await installAuthenticatedFixtures(page)
  const now=Math.floor(Date.parse(hermeticNow)/1000),digest='a'.repeat(64)
  let sent:unknown
  await page.route('**/api/v1/ops-center',route=>{
    if(route.request().method()==='POST'){
      sent=route.request().postDataJSON()
      return route.fulfill({json:{accepted:true}})
    }
    return route.fulfill({json:{updated:now,probes:{},disks:{},next_backup:now,
      jobs:[{action:'api_upgrade',snapshot:digest,started:now-120,state:'blocked_low_memory'}],
      upgrade:{digest,state:'ready',updated:now}}})
  })
  await page.goto('/settings')
  await expect(page.getByText('内存不足，未执行')).toBeVisible()
  await page.getByRole('button',{name:'在线升级 API'}).click()
  await page.locator('.ant-popconfirm .ant-btn-primary').click()
  await expect.poll(()=>sent).toEqual({action:'api_upgrade',snapshot:digest})
  await expect(page.getByText('等待执行',{exact:true})).toBeVisible()
})

test('interrupted upgrade requires a fresh candidate', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  const now = Math.floor(Date.parse(hermeticNow) / 1000)
  const digest = 'b'.repeat(64)
  await page.route('**/api/v1/ops-center', route => route.fulfill({ json: {
    updated: now, probes: {}, disks: {}, next_backup: now,
    jobs: [{ action: 'api_upgrade', snapshot: digest, started: now, state: 'interrupted' }],
    upgrade: { digest, state: 'ready', updated: now - 60 },
  } }))
  await page.goto('/settings')
  await expect(page.getByText('升级已中断，请核对运行版本并重新准备候选版本。')).toBeVisible()
  await expect(page.getByRole('button', { name: '在线升级 API' })).toBeDisabled()
})

test('overview separates single-node traffic from confirmed dual-node health', async ({ page }) => {
  await installAuthenticatedFixtures(page)
  const now = Math.floor(Date.parse(hermeticNow) / 1000)
  const row = { project: 'project-1', application: 'application-1', environment: 'environment-1',
    local: true, applied: 2, rule: { enabled: true, version: 2 } }
  await page.route('**/api/v1/ops-center', route => route.fulfill({ json: {
    updated: now, jobs: [], probes: {}, pairs: { updated: now, items: [
      { ...row, key: 'one', peer: true }, { ...row, key: 'two', peer: false },
    ] },
  } }))
  await page.goto('/overview')
  await expect(page.locator('.od-route')).toHaveCount(2)
  await expect(page.getByRole('link', { name:/管理全部入口/ })).toHaveAttribute('href','/traffic')
  await expect(page.locator('.od-route').first()).toContainText('对端 · 不可用')
  await expect(page.locator('.od-route a').first()).toHaveAttribute('href','/monitoring/services/application-1?project_id=project-1&environment_id=environment-1')
  await expect(page.getByText('双节点就绪 · 1 / 2')).toBeVisible()
  await expect(page.getByText('对端 · 不可用')).toBeVisible()
  await expect(page.getByRole('link', { name: '查看灾备' })).toHaveAttribute('href', '/ops-center')
})
