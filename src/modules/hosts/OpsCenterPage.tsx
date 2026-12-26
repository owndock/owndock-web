import { opsRefreshInterval } from './opsPolling'
import { NavLink, useLocation } from 'react-router-dom'
import { opsPages } from './opsNavigation'
import { DrillHistory, splitDrills } from './DrillHistory'
import { DisasterRecovery, NodeCapacity, admissionLabels } from './DisasterRecovery'
import { RecoveryPanel } from './RecoveryPanel'
import { DatabasePlan } from './DatabasePlan'
import { useState } from 'react'
import { Select } from '../../shared/ui/Select'
import { PairRoutes } from './PairRoutes'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Progress, Popconfirm, Space, Table, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { apiClient } from '../../shared/api/client'
import { useAuth } from '../identity/AuthContext'

export function OpsCenterPage() {
  const { pathname } = useLocation()
  const page = opsPages.find(item => pathname === '/' + item.key) ?? opsPages[0]
  const { user } = useAuth()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const date = (s: number) => new Date(s * 1000).toLocaleString(english ? 'en-US' : 'zh-CN')
  const query = useQuery({
    queryKey: ['ops-center', user?.id],
    enabled: user?.role === 'owner',
    refetchInterval: q => page.key === 'inspection' ? 30000 : page.key === 'traffic' ? 5000 : opsRefreshInterval(q.state.data),
    retry: false,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/api/v1/ops-center')
      if (!data || error) throw new Error()
      return data
    },
  })
  const [issuesOnly,setIssuesOnly] = useState(false)
  const [source, setSource] = useState<string>()
  const job = useMutation({
    onSuccess: () => query.refetch(),
    mutationFn: async (request?: string | { name: string; snapshot?: string }) => {
      const { data, error } = await apiClient.POST('/api/v1/ops-center', {
        body: typeof request === 'object'
          ? { action: request.snapshot ? 'db_restore' : 'db_backup', ...request }
          : request ? { action: 'restore', snapshot: request } : { action: 'backup' },
      })
      if (!data || error) throw new Error()
    },
  })
  const placement=useMutation({
    mutationFn:async({name,count}:{name:string;count:number})=>{
      const result=await apiClient.POST('/api/v1/ops-center',{body:{action:'placement',name,count}})
      if (!result.data?.accepted) throw new Error()
    },
  })
  const traffic = useMutation({
    mutationFn: async ({ name, percent }: { name: string; percent: number }) => {
      const result = await apiClient.POST('/api/v1/ops-center', { body: { action: 'traffic', name, percent } })
      if (!result.data?.accepted) throw new Error()
    },
  })
  const move = useMutation({
    mutationFn: async (name: string) => {
      const result = await apiClient.POST('/api/v1/ops-center', { body: { action: 'migrate', name } })
      if (!result.data?.accepted) throw new Error()
    },
    onSuccess: () => query.refetch(),
  })
  const moveLabels: Record<string, string> = english ? {needs_review:'Review required', active:'Running on target', reverted:'Source restarted'} : { validating:'检查配置', prepared:'准备完成', stopped:'源服务已停止', copying:'复制中', verified:'校验通过', starting:'目标启动中', active:'迁移成功', failed:'检查失败', reverted:'源服务已恢复', needs_review:'需人工检查' }
  const direction = (src?: string) => src === 'local' ? (english ? 'Local → Aliyun' : '本地 → 阿里云') : (english ? 'Aliyun → Local' : '阿里云 → 本地')
  const fleet=query.data?.placement
  const locked=placement.isPending || (placement.isSuccess && placement.submittedAt>(fleet?.updated??0)*1000)
  const info = query.data && splitDrills(query.data)
  if (user?.role !== 'owner' || query.isError) return <Alert type="warning" title={english ? 'Operations unavailable or access denied.' : '运维服务未启用或你没有权限。'} />
  if (!info) return <Card loading />
  const pair = Object.entries(info.probes).filter(([name]) => name.startsWith('pair/'))
  const pairLabels: Record<string, string> = {
    replica: english ? 'Primary replica' : '主副本',
    link: english ? 'Peer connection' : '节点互联',
    stage: english ? 'Volume export' : '存储卷导出',
    backup: english ? 'Backup verification' : '备份校验',
  }
  const stale = query.dataUpdatedAt / 1000 - info.updated > 90
  const busy = stale || job.isPending || info.jobs.some(j => j.state === 'running') ||
    (job.isSuccess && job.submittedAt > info.updated * 1000)
  const engines: Record<string, string> = { mysql: 'MySQL', postgres: 'PostgreSQL', mongo: 'MongoDB' }
  const entries = Object.entries(info.databases ?? {})
  const archived = new Map(info.recovery?.windows?.filter(w=>w.expires>info.updated && !info.databases?.[w.source]).map(w=>[w.source,w.engine]))
  const selected = source && info.databases?.[source]
  const cloudBackup = 'Offsite backup' in info.probes
  const probeNames: Record<string, string> = english ? {} : { 'Git primary':'Git 主通道','Git standby':'Git 备用通道','Control storage':'控制盘容量','Free inodes':'可用文件索引','Memory reserve':'内存预留','Disk reserve':'磁盘预留','Replica redundancy':'双节点冗余','Alternate ingress':'备用私网入口', Approvals: '审批提醒', 'Private routes': '私网入口', 'Volume sync': '存储卷同步', 'Cloud hosts': '云主机', 'Cloud audit': '审计归档', 'Scheduled backup': '定时备份', 'Offsite backup': '异地备份', 'Build Worker': '构建节点' }
  const states: Record<string,string> = english ? {} : { running: '执行中', ok: '成功', interrupted: '中断', failed: '失败', expired: '已过期' }
  Object.assign(states,admissionLabels(english))
  const checks = Object.entries(info.probes).sort((a,b)=>b[1]-a[1])
  const issues = checks.filter(([,n])=>n>0)
  const advice = (name:string) => {
    if (name.startsWith('Git ')) return english ? 'Check the build host and its SSH forward.' : '检查构建机是否在线，以及 Git 转发连接是否正常。'
    if (/memory|disk|inode|storage/i.test(name)) return english ? 'Inspect capacity before scheduling more work.' : '检查剩余内存和磁盘，暂缓高负载任务。'
    if (/backup|sync|audit/i.test(name)) return english ? 'Verify the latest backup or sync job.' : '核对最近一次备份或同步记录。'
    if (/ingress|routes|link|redundancy/i.test(name)) return english ? 'Check both hosts and private routes.' : '检查两台主机和私网入口。'
    return english ? 'Check service status and recent logs.' : '检查服务状态和最近日志。'
  }
  return <Space className="operations-center"  orientation="vertical" size="large" style={{ width: '100%' }}>

    <header className="page-heading">
      <Typography.Title level={2}>{english ? page.en : page.zh}</Typography.Title>
      <Button loading={query.isFetching} onClick={() => void query.refetch()}>{english ? 'Refresh' : '刷新'}</Button>
    </header>
    <nav className="od-view-nav" aria-label={english ? 'Operations pages' : '运维页面'}>
      {opsPages.map(item => <NavLink key={item.key} to={'/' + item.key}>{english ? item.en : item.zh}</NavLink>)}
    </nav>
    {stale && <Alert type="error" title={english ? 'Worker offline. Showing last results.' : '监控任务已离线，以下为上次检查结果。'} />}
    {page.key === 'inspection' && <>
      {Object.keys(info.capacity ?? {}).length > 0 && <div className="od-inspection-nodes">
        {Object.entries(info.capacity ?? {}).map(([id,node]) =>
          <NodeCapacity key={id} id={id} node={node} english={english} now={info.updated}/>)}
      </div>}
      <Card title={english ? 'Latest checks' : '最近巡检'} extra={date(info.updated)}>
        <Space wrap>
          <Tag>{english ? 'Checks' : '检查项'} · {checks.length}</Tag>
          <Tag color={stale || !checks.length ? 'default' : issues.length ? 'orange':'green'}>
            {stale || !checks.length ? (english ? 'Unknown':'状态未知') : (english ? 'Needs attention':'需关注')+' · '+issues.length}
          </Tag>
          <Button aria-pressed={issuesOnly} type={issuesOnly?'primary':'default'} onClick={()=>setIssuesOnly(!issuesOnly)}>
            {english ? 'Only issues':'只看异常'}
          </Button>
          <NavLink to="/ops-center">{english ? 'Capacity and recovery':'容量与灾备'}</NavLink>
        </Space>
        <Table className="od-checks" size="small" pagination={false} rowKey="name"
          dataSource={(issuesOnly ? issues : checks).map(([name,n])=>({name,n}))}
          columns={[
            {title:english?'Service':'检查项',dataIndex:'name',render:(name:string)=>probeNames[name] ?? name},
            {title:english?'Status':'状态',width:110,render:(_,row)=><Tag color={stale?'default':row.n>=3?'red':row.n?'orange':'green'}>
              {stale?(english?'Stale':'过期'):row.n?(english?'Failed':'异常'):(english?'Healthy':'正常')}
            </Tag>},
            {title:english?'Next step':'处理建议',render:(_,row)=>stale?(english?'Check the monitoring worker.':'检查巡检任务是否在线。'):row.n?advice(row.name):'—'},
          ]} />
      </Card>
    </>}
    {page.key === 'ops-center' && <>
    {'Memory reserve' in info.probes && <DisasterRecovery info={info} english={english} stale={stale} />}
    {Boolean(info.drills?.length) && <DrillHistory info={info} english={english} />}
    <Card title={english ? 'Platform health' : '平台健康'} extra={date(info.updated)}>
      <Space wrap>{Object.entries(info.probes).filter(([name]) => !name.startsWith("Disk ·") && !name.startsWith("pair/")).map(([name, n]) =>
        <Tag key={name} color={!n ? 'green' : n < 3 ? 'orange' : 'red'}>{probeNames[name] ?? name} · {n ? (english ? 'Failed' : '异常') : (english ? 'Healthy' : '正常')}</Tag>)}</Space>
      {!info.settings && <p>{english ? 'Feishu notifications' : '飞书通知'} · {info.delivered} {english ? 'sent' : '已发送'} · {info.pending} {english ? 'queued' : '待发送'}</p>}
    </Card>
    {pair.length > 0 && <Card title={english ? 'Dual-node service' : '双节点服务'} extra={date(info.updated)}>
      <Space wrap>{pair.map(([key, failures]) => {
        const [, kind, host] = key.split('/')
        const status = stale ? (english ? 'Stale' : '数据过期') : failures ? (english ? 'Check required' : '待检查') : (english ? 'Healthy' : '正常')
        return <Tag key={key} color={stale ? 'default' : failures ? 'red' : 'green'}>
          {host} · {pairLabels[kind ?? ''] ?? kind} · {status}
        </Tag>
      })}</Space>
    </Card>}
    <Card title={english ? 'Disk usage' : '磁盘使用率'} extra={english ? 'Alert at '+(info.settings?.disk_threshold ?? 85)+'%' : '达到 '+(info.settings?.disk_threshold ?? 85)+'% 时告警'}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 24 }}>
        {Object.entries(info.disks ?? {}).map(([name, percent]) =>
          <div key={name}>{english ? name : name === 'Local disk' ? '本机磁盘' : name === 'Aliyun' ? '阿里云备份盘' : name === 'BuildKit' ? '构建临时盘' : name}
            {percent < 0 ? <Tag color="red">{english ? 'Unavailable' : '无法读取'}</Tag> :
              <Progress percent={percent} strokeColor={percent >= (info.settings?.disk_threshold ?? 85) ? '#ef4444' : '#149b87'} format={v => v + '%'} />}
          </div>)}
      </div>
    </Card>
    </>}
    {page.key === 'traffic' && <>
    {info.pairs && <PairRoutes alternate={!stale && info.probes['Alternate ingress']===0} catalog={info.pairs} english={english} stale={stale || query.dataUpdatedAt / 1000 - info.pairs.updated > 45} refresh={() => void query.refetch()} />}
    {info.traffic?.map(route => <Card key={route.key} title={english ? 'Traffic distribution' : '流量调度'} extra={date(route.updated)}>
      <Typography.Text strong>{route.name} · 127.0.0.1:{route.port}</Typography.Text>
      <p>{english ? 'Local / Aliyun target weights' : '本地与阿里云的目标权重'} · {route.percent}% / {100-route.percent}%</p>
      <Space wrap>
        <Tag color={route.local ? 'green' : 'red'}>{english ? 'Local' : '本地'} · {route.local ? (english ? 'Healthy' : '健康') : (english ? 'Unavailable' : '不可用')}</Tag>
        <Tag color={route.aliyun ? 'green' : 'red'}>{english ? 'Aliyun' : '阿里云'} · {route.aliyun ? (english ? 'Healthy' : '健康') : (english ? 'Unavailable' : '不可用')}</Tag>
        {route.drained?.map(node => <Tag key={node} color="orange">{english ? node + ' under resource pressure' : (node === 'local' ? '本地' : '阿里云') + '资源紧张，已转移流量'}</Tag>)}
        {route.standby && <Tag color="blue">{english ? 'Temporary replica active' : '临时副本已接入'}</Tag>}
      </Space>
      <p>{english ? 'Choose how new connections are split. Unhealthy replicas are skipped.' : '设置新连接的分配比例，自动跳过异常副本。'}</p>
      <Space wrap>{[0, 25, 50, 75, 100].map(percent => <Popconfirm key={percent}
        title={english ? 'Apply these weights?' : '确认调整流量比例？'}
        onConfirm={() => traffic.mutate({name: route.key, percent})}>
        <Button type={percent===route.percent ? 'primary' : 'default'}
          disabled={traffic.isPending || stale || query.dataUpdatedAt/1000-route.updated>20 || (percent===100 && !route.local) || (percent===0 && !route.aliyun)}>
          {percent}% / {100-percent}%
        </Button>
      </Popconfirm>)}</Space>
      {query.dataUpdatedAt/1000-route.updated>20 && <Alert type="warning" title={english ? 'Route data is stale' : '入口状态已过期'} />}
      {traffic.isError && <Alert type="error" title={english ? 'Could not update weights' : '调整失败，请检查主机状态'} />}
    </Card>)}
    {fleet && <Card title={english?'Cross-host replicas':'跨主机副本'} extra={date(fleet.updated)}>
      <Space orientation="vertical">
        <Typography.Text strong>{fleet.name} · 127.0.0.1:{fleet.port}</Typography.Text>
        <Space wrap>
          <Tag color={fleet.local?'green':'default'}>{english?'Local':'本地'} · {fleet.local?(english?'Ready':'就绪'):(english?'Not serving':'未接入')}</Tag>
          <Tag color={fleet.aliyun?'green':'default'}>{english?'Aliyun':'阿里云'} · {fleet.aliyun?(english?'Ready':'就绪'):(english?'Not serving':'未接入')}</Tag>
          <Typography.Text>{english?'Ready / desired':'就绪 / 目标'} {Number(fleet.local)+Number(fleet.aliyun)} / {fleet.desired}</Typography.Text>
        </Space>
        <Typography.Text type="secondary">{english?'Only the configured stateless service is affected. Two replicas share traffic across hosts.':'仅调整上方已配置的无状态服务。双节点模式下，本地和阿里云共同接收流量。'}</Typography.Text>
        <Space wrap>{[0,1,2].map(count=><Popconfirm key={count} title={count===0?(english?'Stop all replicas of this service?':'停止此服务的全部副本？'):(english?'Apply this placement?':'确认调整副本分布？')} onConfirm={()=>placement.mutate({name:fleet.name,count})}>
          <Button disabled={locked || stale || query.dataUpdatedAt/1000-fleet.updated>90 || count===fleet.desired}>{(english?['Stop service','Local only','Both hosts']:['停止服务','仅本地','双节点运行'])[count]}</Button>
        </Popconfirm>)}</Space>
        {locked && <Typography.Text>{english?'Applying changes…':'正在调整副本…'}</Typography.Text>}
        {(fleet.state==='degraded'||placement.isError||query.dataUpdatedAt/1000-fleet.updated>90)&&<Alert type="warning" title={english?'Check scheduler and node connectivity.':'请检查调度任务和节点连接。'}/>}
      </Space>
    </Card>}
    {!info.settings && <Card title={english ? 'Service migrations' : '服务迁移'}>
      {info.migration_plan && <Space wrap>
        <Typography.Text strong>{info.migration_plan} · {direction(info.migration_source)}</Typography.Text>
        <Popconfirm title={english ? 'Stop the source and copy all volumes?' : '确认停止源服务并迁移全部存储卷？'}
          onConfirm={() => move.mutate(info.migration_plan ?? "")}>
          <Button disabled={stale || move.isPending || !!info.moving}>{info.moving ? (english ? 'Migrating' : '迁移中') : (english ? 'Start migration' : '开始迁移')}</Button>
        </Popconfirm>
      </Space>}
      {move.isError && <Alert type="error" title={english ? 'Request failed. Check current tasks.' : '提交失败，请检查当前任务。'} />}
      {!info.migration_plan && !info.migrations?.length && <Typography.Text>{english ? 'No approved migration plans' : '暂无已配置的迁移方案'}</Typography.Text>}
      {info.migrations?.map(row => <p key={row.id}>{date(row.time)} · {row.name} · {direction(row.src)} · <Tag>{moveLabels[row.state] ?? row.state}</Tag>
        {row.total > 0 && <span>{english ? 'Volumes' : '存储卷'} {row.completed}/{row.total}</span>}</p>)}
    </Card>}
      {!info.pairs && !info.traffic?.length && !fleet && <Alert type="info" title={english ? 'Deploy the same application environment to two hosts to configure traffic.' : '将同一应用环境部署到两台主机后，即可配置流量。'} />}
    </>}
    {page.key === 'backups' && <>
    {(cloudBackup || entries.length > 0) && <Card title={english ? 'Application databases' : '业务数据库'}>
      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
        <Space wrap>
          <DatabasePlan english={english} busy={busy} refresh={() => void query.refetch()} />
          {selected && source && <DatabasePlan key={source+selected.version} entry={{ ...selected, name:source }} english={english} busy={busy} refresh={() => void query.refetch()} />}
        </Space>
        {entries.length || archived.size ? <Space wrap>
          <Select<string> searchable style={{ width: 260, maxWidth: '100%' }} allowClear
            placeholder={english ? 'Search databases' : '搜索业务数据库'} value={source ?? null} onChange={setSource}
            options={[...entries.map(([value, db]) => ({ value, label: value + ' · ' + engines[db.engine] })),
              ...Array.from(archived,([value,engine])=>({value,label:value+' · '+engines[engine]+(english?' · Archive only':' · 仅归档')}))]} />
          {selected && <Tag>{selected.scheduled && String(selected.hour).padStart(2,'0')+':00 UTC · '}{selected.days}{english?' days · ':' 天 · '}{selected.scheduled ? (english ? 'Daily' : '每日自动备份') : (english ? 'Manual' : '手动备份')}</Tag>}
          {source && !selected && <Tag>{english?'Recovery only':'仅可恢复'}</Tag>}
          <Button type="primary" disabled={busy || !selected} onClick={() => source && job.mutate({ name: source })}>
            {english ? 'Back up database' : '备份数据库'}
          </Button>
        </Space> : <Alert type="info" showIcon title={english ? 'No databases registered' : '尚未登记业务数据库'}
          description={english ? 'Register a database to set up a schedule.' : '点击“登记数据库”选择备份类型和计划。'} />}
        <Typography.Text type="secondary">{english ? 'MySQL (InnoDB), PostgreSQL and MongoDB replica sets. Offsite copies are encrypted. Restore checks use isolated instances and never overwrite live data.' : '支持 MySQL（InnoDB）、PostgreSQL 和 MongoDB 副本集。新快照按计划加密异地保存。恢复验证使用隔离实例，不覆盖线上数据。'}</Typography.Text>
        {info.jobs.some(r => r.source) && <Table dataSource={info.jobs.filter(r => r.source && !['db_replay','db_start','db_stop','db_delete','db_renew'].includes(r.action) && (!source || source === r.source))}
          rowKey={r => [r.source,r.started,r.action].join('-')} scroll={{ x: 780 }} pagination={{ pageSize: 5 }} columns={[
            { title: english ? 'Database' : '数据库', render: (_,r) => <Space wrap>{r.source}<Tag>{engines[r.engine ?? '']}</Tag></Space> },
            { title: english ? 'Started' : '开始时间', dataIndex: 'started', render: date },
            { title: english ? 'Operation' : '操作', render: (_,r) => r.action === 'db_plan' ? (english ? 'Plan' : '备份计划') : r.action === 'db_restore' ? (english ? 'Restore check' : '恢复验证') : (english ? 'Backup' : '备份') },
            { title: english ? 'State' : '状态', render: (_,r) => <Tag color={r.state === 'ok' ? 'green' : r.state === 'running' ? 'blue' : 'default'}>{states[r.state] ?? r.state}</Tag> },
            { title: english ? 'Snapshot' : '快照', render: (_,r) => r.snapshot ? <Typography.Text copyable={{ text: r.snapshot }}>{r.snapshot?.slice(0,10)}</Typography.Text> : '—' },
            { title: english ? 'Size' : '大小', render: (_,r) => r.size ? (r.size/1048576).toFixed(2)+' MiB' : '—' },
            { title: english ? 'Verification' : '验证', render: (_,r) => r.action === 'db_backup' && r.state === 'ok' && r.source && info.databases?.[r.source]?.engine === r.engine ?
              <Popconfirm title={english ? 'Restore this offsite copy in isolation?' : '从异地副本恢复到临时实例并校验？'}
                onConfirm={() => r.source && job.mutate({ name: r.source, snapshot: r.snapshot })}>
                <Button disabled={busy}>{english ? 'Verify restore' : '验证恢复'}</Button>
              </Popconfirm> : r.records ? r.records + (r.engine === 'mongo' ? (english ? ' collections' : ' 个集合') : (english ? ' tables' : ' 张表')) : '—' },
          ]} />}
      </Space>
    </Card>}
    <RecoveryPanel key={source ?? ''} info={info} source={source} english={english} busy={busy} refresh={()=>void query.refetch()} />
    <Card title={info.settings ? (english ? 'Local database backups' : '本地数据库备份') : english ? 'Encrypted offsite backups' : '异地加密备份'} extra={<Button type="primary" disabled={busy} onClick={() => job.mutate(undefined)}>{english ? 'Back up now' : '立即备份'}</Button>}>
      {info.settings ? <p>{info.settings.automatic ? (english ? 'Next backup · ' : '下次备份 · ')+date(info.next_backup) : (english ? 'Manual backups only' : '仅手动备份')}</p> : <>
      <p>{english ? 'Next backup' : '下次备份'} {date(info.next_backup)} · {english ? 'Every 24 hours while online' : '在线时每 24 小时一次'}</p>
      {cloudBackup ? <p>{english ? 'Cloud backups include MongoDB, control configuration, both registries and managed volumes on the control host. Encrypted copies are retained for about 14 days. Configure peer volume sync separately.' : '云端备份包含数据库、控制服务配置、两个镜像仓库和控制主机的受管卷。加密副本保留约 14 天。对端卷单独配置增量同步。'}</p> : <p>{english ? 'MongoDB, two local registries and managed local and Aliyun volumes. Keep the last 7 verified snapshots, plus 4 weekly and 3 monthly copies.' : '备份数据库、两个本地镜像仓库和本地及阿里云受管卷。保留最近 7 份验证成功的快照，另保留 4 周和 3 个月的代表快照。'}</p>}
      </>}
      {job.isError && <Alert type="error" title={english ? 'Request failed. Check worker and retry.' : '提交失败，请检查任务状态后重试。'} />}
      {job.isSuccess && busy && <Alert type="info" title={english ? 'Request accepted' : '任务已提交'} />}
      <Table dataSource={info.jobs.filter(r => !r.source)} rowKey="started" scroll={{ x: 760 }} columns={[
        { title: english ? 'Started' : '开始时间', dataIndex: 'started', render: date },
        { title: english ? 'Task' : '任务', render: (_, r) => r.action === 'restore' ? (english ? 'Restore test' : '恢复验证') : r.actor === 'timer' ? (english ? 'Scheduled' : '自动备份') : (english ? 'Manual' : '手动备份') },
        { title: english ? 'Status' : '状态', render: (_, r) => <Tag color={r.state === 'ok' ? 'green' : r.state === 'running' ? 'blue' : 'red'}>{states[r.state] ?? r.state}</Tag> },
        { title: english ? 'Snapshot' : '快照', render: (_, r) => r.snapshot?.slice(0, 10) || '—' },
        { title: english ? 'Size' : '大小', render: (_, r) => r.size ? (r.size / 1048576).toFixed(2) + ' MiB' : '—' },
        { title: english ? 'Verification' : '验证', render: (_, r) => r.action === 'backup' && r.state === 'ok' ?
          <Popconfirm title={english ? 'Verify this snapshot in isolation? Live data will stay unchanged.' : '在隔离环境校验这份快照？不会覆盖当前数据。'} onConfirm={() => job.mutate(r.snapshot)}>
            <Button disabled={busy}>{english ? 'Verify restore' : '验证恢复'}{r.records > 0 && (english ? ' · ' + r.records + ' volumes' : ' · ' + r.records + ' 个卷')}</Button>
          </Popconfirm> : r.records ? r.records + (english ? ' records' : ' 条记录') : '—' },
      ]} />
    </Card>
    </>}
  </Space>
}
