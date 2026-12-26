import { ContainerWorkspace } from './ContainerWorkspace'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Checkbox, Empty, Spin, Form, Input, Modal, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ChevronLeft, ChevronRight, Plus, SquareTerminal } from 'lucide-react'
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ResourceControl } from "./ResourceControl"
import { changeContainer, createRuntimeTarget, deleteRuntimeTarget } from './api'
import type { RuntimeContainerHealth, RuntimeContainerState, RuntimeInventoryState, RuntimeTarget } from './api'
import { applicationsQuery, deploymentsQuery, projectKeys, runtimeInventoryQuery, targetsQuery } from './queries'
import { managedHostsQuery } from '../hosts/queries'
import { useProjectAccess } from './access'
import { enumLabel } from '../../shared/ui/enumLabel'
import { ResourceLayout, type ResourceQuery } from './ResourceLayout'
import { resourceName, dateTime, statusTag, emptyLocale, setSearchParam } from './resourceHelpers'

export function Targets({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const [search, setSearch] = useSearchParams()
  const selectedRuntimeTargetId = search.get('runtime_target_id') ?? ''
  const query = useQuery(targetsQuery(projectId))
  const hosts = useQuery({ ...managedHostsQuery(), enabled: access.canMaintain })
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ name: string; managed_host_id: string; endpoint?: string; tls_server_name?: string; credential_ref?: string }>()
  const selectedHostId = Form.useWatch('managed_host_id', form)
  const selectedHost = hosts.data?.find((item) => item.id === selectedHostId)
  const create = useMutation({ mutationFn: (value: { name: string; managed_host_id: string; endpoint?: string; tls_server_name?: string; credential_ref?: string }) => createRuntimeTarget(projectId, selectedHost?.connection_mode === 'direct' ? { name: value.name, managed_host_id: value.managed_host_id, connection_mode: 'direct', endpoint: value.endpoint ?? '', tls_server_name: value.tls_server_name ?? '', credential_ref: value.credential_ref ?? '' } : { name: value.name, managed_host_id: value.managed_host_id, connection_mode: 'agent' }), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'targets') }); void message.success(english ? 'Runtime Target registered' : '运行目标已登记') }, onError(error) { void message.error(error.message) } })
  const retire = useMutation({ mutationFn: (id: string) => deleteRuntimeTarget(projectId, id), async onSuccess() { await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'targets') }); void message.success(english ? 'Runtime Target retirement started' : '运行目标退役已开始') }, onError(error) { void message.error(error.message) } })
  const targetRows = selectedRuntimeTargetId ? (query.data ?? []).filter((item) => item.id === selectedRuntimeTargetId) : (query.data ?? [])
  const actions = <Space wrap>{selectedRuntimeTargetId ? <Tag closable onClose={() => setSearchParam(search, setSearch, 'runtime_target_id', '')}>{english ? 'Target' : '运行目标'} · {resourceName(query.data, selectedRuntimeTargetId, english ? 'Unavailable' : '信息不可用')}</Tag> : null}{access.canMaintain ? <Button type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Register target' : '登记目标'}</Button> : <Tag>{english ? 'Maintainer required' : '需要维护者权限'}</Tag>}</Space>
  return <ResourceLayout titleKey="nav.targets" description="Registered deployment targets without exposing credentials." zhDescription="已登记的部署目标，不暴露凭据。" query={query} actions={actions}>
    <Table<RuntimeTarget> scroll={{ x: 1050 }} rowKey="id" pagination={false} dataSource={targetRows} locale={emptyLocale()} columns={[
      { title: english ? 'Name' : '名称', dataIndex: 'name' },
      { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => statusTag(value, english) },
      { title: english ? 'Mode' : '模式', dataIndex: 'connection_mode', render: (value: string) => <Tag>{enumLabel(value, english)}</Tag> },
      { title: english ? 'Managed host' : '受管主机', dataIndex: 'managed_host_id', ellipsis: true, render: (value: string) => resourceName(hosts.data, value, english ? 'Host information unavailable' : '主机信息不可用') },
      { title: english ? 'Last probe' : '最近探测', dataIndex: 'last_probed_at', render: dateTime },
      { title: english ? 'Volumes and networks' : '存储卷与网络', render: (_, item) => access.canMaintain && item.connection_mode === 'agent' && item.status === 'ready' ? <ResourceControl project={projectId} target={item} english={english} /> : '—' },
      { title: '', render: (_, item) => access.canMaintain && item.status !== 'retiring' ? <Button danger size="small" loading={retire.isPending && retire.variables === item.id} onClick={() => modal.confirm({ title: english ? `Retire ${item.name}?` : `退役 ${item.name}？`, content: english ? 'New deployments are fenced first; running resources are then drained durably.' : '系统会先阻断新部署，再持久地排空运行资源。', okButtonProps: { danger: true }, onOk: () => retire.mutateAsync(item.id) })}>{english ? 'Retire' : '退役'}</Button> : null },
    ]} />
    <Modal open={open} title={english ? 'Register Runtime Target' : '登记运行目标'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Form form={form} layout="vertical" onFinish={(value) => create.mutate(value)}><Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, min: 2, max: 80 }]}><Input /></Form.Item><Form.Item name="managed_host_id" label={english ? 'Managed Host' : '受管主机'} rules={[{ required: true }]}><Select remote={{ kind: 'hosts' }} eligibility="activeHost" loading={hosts.isPending} options={(hosts.data ?? []).filter((item) => item.status !== 'disabled').map((item) => ({ value: item.id, label: `${item.name} · ${enumLabel(item.connection_mode, english)} · ${enumLabel(item.status, english)}` }))} /></Form.Item>{selectedHost?.connection_mode === 'direct' && <><Form.Item name="endpoint" label={english ? 'Docker TLS endpoint' : 'Docker TLS 地址'} rules={[{ required: true }, { pattern: /^tcp:\/\/.+:[0-9]+$/ }]}><Input placeholder="tcp://host.example.com:2376" /></Form.Item><Form.Item name="tls_server_name" label={english ? 'TLS server name' : 'TLS 服务器名称'} rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="credential_ref" label={english ? 'Credential secret reference' : '凭据密钥引用'} rules={[{ required: true }, { pattern: /^secret:\/\/[a-z0-9][a-z0-9-]{0,62}$/ }]}><Input.Password autoComplete="off" placeholder="secret://docker-prod" /></Form.Item></>}<Typography.Paragraph type="secondary">{english ? 'This target uses the connection method configured on the selected host.' : '此运行目标使用所选主机的连接方式。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Register' : '登记'}</Button></Form></Modal>
  </ResourceLayout>
}

const ContainerTrends = lazy(async () => ({default:(await import('./ContainerTrends')).ContainerTrends}))

export function ProjectContainers({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { modal, message } = App.useApp()
  const client = useQueryClient()
  const access = useProjectAccess(projectId)
  const control = useMutation({
    mutationFn: ({ item, action }: { item: RuntimeInventoryState; action: 'start' | 'stop' | 'restart' }) => changeContainer(projectId, item, action),
    onSuccess: async () => {
      void message.success(english ? 'Command completed. Inventory updates on the next scan.' : '操作完成，状态将在下次采集后更新。')
      await client.invalidateQueries({ queryKey: ['projects', projectId, 'containers'] })
    },
    onError: (error) => { void message.error(error.message) },
  })
  const actionButton = (item: RuntimeInventoryState, action: 'start' | 'stop' | 'restart', label: string) =>
    <Button size="small" danger={action === 'stop'} disabled={control.isPending} onClick={() => modal.confirm({
      title: english ? label + ' this container?' : '确认' + label + '容器？',
      content: item.name,
      onOk: () => control.mutateAsync({ item, action }),
    })}>{label}</Button>
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const deployments = useQuery(deploymentsQuery(projectId))
  const byDeployment = new Map(deployments.data?.map(d => [d.id, d]))
  const applications = useQuery(applicationsQuery(projectId))
  const targets = useQuery(targetsQuery(projectId))
  const runtimeTargetId = search.get('runtime_target_id') ?? ''
  const selectedInstanceId = search.get('instance_id') ?? ''
  const [includeAbsent, setIncludeAbsent] = useState(false)
  const [state, setState] = useState<RuntimeContainerState | ''>('')
  const [health, setHealth] = useState<RuntimeContainerHealth | ''>('')
  const [cursor, setCursor] = useState('')
  const [history, setHistory] = useState<string[]>([])
  const [filter,setFilter] = useState('')
  const [order,setOrder] = useState('default')
  const [issuesOnly,setIssuesOnly] = useState(false)
  const needsReview = (row: RuntimeInventoryState) => row.presence==='present' &&
    (row.container?.health==='unhealthy' || row.container?.oom_killed ||
      ['dead','exited','restarting'].includes(row.container?.state ?? ''))
  const [trend,setTrend] = useState('')
  const [live,setLive] = useState(false)
  const query = useQuery({...runtimeInventoryQuery(projectId, runtimeTargetId, includeAbsent, cursor, state, health),
    refetchInterval:live ? 30000 : false})
  const resetPage = () => { setTrend(''); setCursor(''); setHistory([]) }
  const selectTarget = (value: string) => { setSearchParam(search, setSearch, 'runtime_target_id', value, ['instance_id']); resetPage() }
  const quick = (nextState: RuntimeContainerState | '', nextHealth: RuntimeContainerHealth | '') => {
    setState(nextState); setHealth(nextHealth); resetPage()
  }
  const selectAbsent = (value: boolean) => { setIncludeAbsent(value); resetPage() }
  const selectState = (value: RuntimeContainerState | '') => { setState(value); resetPage() }
  const selectHealth = (value: RuntimeContainerHealth | '') => { setHealth(value); resetPage() }
  const next = () => { if (!query.data?.next_cursor) return; setHistory((items) => [...items, cursor]); setCursor(query.data.next_cursor ?? '') }
  const previous = () => { const items = [...history]; setCursor(items.pop() ?? ''); setHistory(items) }
  const combined: ResourceQuery = { isPending: query.isPending || targets.isPending, isError: query.isError || targets.isError, error: query.error ?? targets.error, refetch: async () => { await Promise.all([query.refetch(), targets.refetch()]) } }
  const pageRows = selectedInstanceId ? (query.data?.items ?? []).filter((item) => item.runtime_id === selectedInstanceId) : (query.data?.items ?? [])
  const term = filter.trim().toLowerCase()
  const appNames = new Map(applications.data?.map(app => [app.id, app.name]))
  const targetNames = new Map(targets.data?.map(target => [target.id, target.name]))
  const matches = term ? pageRows.filter(row => {
    const app = byDeployment.get(row.deployment_id ?? '')?.application_id
    return [row.name, row.runtime_id, row.container?.image_digest, row.container?.image_reference,
      row.runtime_target_name ?? targetNames.get(row.runtime_target_id), app && appNames.get(app)]
      .some(value => value?.toLowerCase().includes(term))
  }) : pageRows
  const containerRows = issuesOnly ? matches.filter(needsReview) : matches.slice()
  if (order === 'issues') containerRows.sort((a,b) => Number(Boolean(needsReview(b))) - Number(Boolean(needsReview(a))))
  if (order === 'name') containerRows.sort((a,b) => a.name.localeCompare(b.name))
  if (order === 'recent') containerRows.sort((a,b) => Date.parse(b.observed_at) - Date.parse(a.observed_at))
  const actions = <Space wrap>{access.canMaintain && <ResourceControl project={projectId} targets={targets.data ?? []} english={english} />}<Select remote={{ kind: 'targets', project: projectId }} allowClear value={runtimeTargetId || undefined} onChange={(value) => selectTarget(value ?? '')} placeholder={english ? 'All runtime targets' : '全部运行目标'} style={{ minWidth: 220 }} options={(targets.data ?? []).map((item) => ({ value: item.id, label: item.name }))} />{selectedInstanceId ? <Tag closable onClose={() => setSearchParam(search, setSearch, 'instance_id', '')}>{english ? 'Instance' : '实例'} · {selectedInstanceId}</Tag> : null}<Select allowClear value={state || undefined} onChange={(value) => selectState(value ?? '')} placeholder={english ? 'All states' : '全部状态'} style={{ minWidth: 140 }} options={['created', 'running', 'paused', 'restarting', 'removing', 'exited', 'dead'].map((value) => ({ value, label: enumLabel(value, english) }))} /><Select allowClear value={health || undefined} onChange={(value) => selectHealth(value ?? '')} placeholder={english ? 'All health states' : '全部健康状态'} style={{ minWidth: 160 }} options={['healthy', 'unhealthy', 'starting', 'none'].map((value) => ({ value, label: value === 'none' ? (english ? 'No health check' : '未配置健康检查') : enumLabel(value, english) }))} /><Checkbox checked={includeAbsent} onChange={(event) => selectAbsent(event.target.checked)}>{english ? 'Include recently absent' : '包含近期已消失容器'}</Checkbox></Space>
  const summary = query.data?.summary
  return <ResourceLayout titleKey="nav.containerHealth" description="View container state, health, and runtime target." zhDescription="查看容器状态、健康情况和所属运行目标。" query={combined} actions={actions}>
    {summary && <section className="container-health-summary">
      <div><small>{english ? 'TOTAL' : '容器总数'}</small><strong>{summary?.total ?? '—'}</strong><span>{english ? `${summary?.present ?? 0} present · ${summary?.absent ?? 0} absent` : `${summary?.present ?? 0} 存在 · ${summary?.absent ?? 0} 已消失`}</span></div>
      <div><small>{english ? 'RUNNING' : '运行中'}</small><strong>{summary?.running ?? '—'}</strong><span>{english ? 'Runtime state' : '运行时状态'}</span></div>
      <div className="healthy"><small>{english ? 'HEALTHY' : '健康'}</small><strong>{summary?.healthy ?? '—'}</strong><span>{english ? 'Healthcheck passing' : '健康检查通过'}</span></div>
      <div className="unhealthy"><small>{english ? 'UNHEALTHY' : '不健康'}</small><strong>{summary?.unhealthy ?? '—'}</strong><span>{english ? 'Healthcheck failing' : '健康检查失败'}</span></div>
      <div><small>{english ? 'RESTART / EXIT' : '重启 / 退出'}</small><strong>{(summary?.restarting ?? 0) + (summary?.exited ?? 0)}</strong><span>{`${summary?.restarting ?? 0} / ${summary?.exited ?? 0}`}</span></div>
      <div><small>{english ? 'NO HEALTHCHECK' : '未配置检查'}</small><strong>{summary?.no_healthcheck ?? '—'}</strong><span>{english ? 'Not counted healthy' : '不计为健康'}</span></div>
    </section>}
    <div className="od-container-toolbar">
      <Space wrap>
        <Button type={!state && !health ? 'primary':'default'} onClick={() => quick('', '')}>{english ? 'All states' : '全部状态'}</Button>
        <Button aria-pressed={state==='running'} onClick={() => quick('running','')}>{english ? 'Running' : '运行中'}</Button>
        <Button aria-pressed={health==='unhealthy'} onClick={() => quick('','unhealthy')}>{english ? 'Unhealthy' : '不健康'}</Button>
        <Button aria-pressed={state==='exited'} onClick={() => quick('exited','')}>{english ? 'Exited' : '已退出'}</Button>
      </Space>
      <Input.Search allowClear style={{maxWidth:280}} placeholder={english ? 'Name, ID, image, app or target' : '本页名称、ID、镜像、应用或运行目标'} value={filter} onChange={e=>setFilter(e.target.value)} />
      <Checkbox checked={live} onChange={event=>setLive(event.target.checked)}>{english ? 'Refresh every 30s' : '每 30 秒刷新'}</Checkbox>
    </div>
    <div className="od-filter-summary">
      <Checkbox checked={issuesOnly} onChange={e=>setIssuesOnly(e.target.checked)}>{english?'Needs attention on this page':'仅看本页异常'} · {matches.filter(needsReview).length}</Checkbox>
      <Select<string> aria-label={english ? 'Sort this page' : '本页排序'} value={order} onChange={setOrder} options={[
        {value:'default',label:english?'Default order':'默认排序'},
        {value:'issues',label:english?'Issues first':'异常优先'},
        {value:'name',label:english?'Name A–Z':'按名称排序'},
        {value:'recent',label:english?'Recently observed':'最近观测优先'},
      ]}/>
      <span role="status">{english?'Showing':'本页显示'} {containerRows.length} / {pageRows.length}</span>
      {Boolean(order!=='default'||filter||issuesOnly||state||health||includeAbsent||selectedInstanceId||runtimeTargetId) && <Button size="small" onClick={()=>{
        setOrder('default');setFilter('');setIssuesOnly(false);setIncludeAbsent(false);quick('','');selectTarget('')
      }}>{english?'Reset filters':'重置筛选'}</Button>}
    </div>
    {query.isPending ? <Spin /> : !containerRows.length ? <Empty description={selectedInstanceId && query.data?.next_cursor
      ? (english ? 'Instance not on this page. Check the next page.' : '当前页没有该实例，请查看下一页。')
      : (english ? 'No matching containers' : '没有匹配的容器')} /> : <div className="od-containers">
    {containerRows.map(item => {
      const target = targets.data?.find(t => t.id === item.runtime_target_id)
      const deployment = item.deployment_id ? byDeployment.get(item.deployment_id) : undefined
      const appId = deployment?.application_id
      const trendKey = JSON.stringify([projectId,item.runtime_target_id,item.runtime_id])
      const canManage = item.controllable && access.canMaintain && item.presence==='present'
      return <article data-attention={Boolean(needsReview(item))} key={[item.runtime_target_id,item.runtime_id,item.presence].join(':')}>
        <div className="od-container-row">
          <div><strong>{item.name}</strong><small className="od-image-ref">{item.container?.image_reference}</small><small>{item.runtime_target_name ?? target?.name ?? (english ? 'Target unavailable' : '运行目标不可用')}</small></div>
          <div>{item.presence==='absent' ? <Tag>{enumLabel(item.presence,english)}</Tag> : <Space wrap size={4}><Tag color={item.container?.state === 'running' ? 'processing' : item.container?.state === 'restarting' ? 'warning' : item.container?.state === 'exited' || item.container?.state === 'dead' ? 'error' : 'default'}>{enumLabel(item.container?.state ?? 'unknown', english)}</Tag><Tag color={item.container?.health === 'healthy' ? 'success' : item.container?.health === 'unhealthy' ? 'error' : item.container?.health === 'starting' ? 'warning' : 'default'}>{item.container?.health && item.container.health !== 'none' ? enumLabel(item.container.health, english) : (english ? 'No health check' : '未配置健康检查')}</Tag>{item.container?.oom_killed ? <Tag color="error">OOM</Tag> : null}</Space>}</div>
          <Space wrap>
            {appId && <Button type="link" onClick={()=>void navigate('/monitoring/services/'+encodeURIComponent(appId)+'?'+new URLSearchParams({
              project_id:projectId,...(deployment.environment_id ? {environment_id:deployment.environment_id} : {}),
            }).toString())}>{resourceName(applications.data,appId,english ? 'Workspace':'应用工作台')}</Button>}
            {item.presence==='present' && <Button size="small" aria-expanded={trend===trendKey}
              onClick={()=>setTrend(trend===trendKey?'':trendKey)}>{english ? 'Last hour' : '近一小时趋势'}</Button>}
            {item.deployment_id ? <Button size="small"  onClick={() => void navigate(`/logs?${new URLSearchParams({ project_id: projectId, deployment_id: item.deployment_id ?? '', instance_id: item.runtime_id })}`)}>{english ? 'View logs' : '查看日志'}</Button> : '—'}
            {item.presence === 'present' && item.deployment_id ? <Button size="small" icon={<SquareTerminal size={14} />} onClick={() => void navigate(`/terminal?mode=container&project_id=${encodeURIComponent(projectId)}&deployment_id=${encodeURIComponent(item.deployment_id ?? '')}`)}>{english ? 'Terminal' : '终端'}</Button> : null}
            {item.controllable && item.presence==='present' && (
        item.container?.state === 'running' ? <Space>{actionButton(item, 'stop', english ? 'Stop' : '停止')}{actionButton(item, 'restart', english ? 'Restart' : '重启')}</Space>
          : item.container?.state === 'exited' ? actionButton(item, 'start', english ? 'Start' : '启动') : '—')}
          </Space>
        </div>
        {needsReview(item) && <div className="od-container-hint">
          {item.container?.oom_killed ? (english ? 'Out of memory. Review memory usage and the container limit.' : '内存不足导致进程被终止，请检查内存趋势和容器限额。')
            : item.container?.state === 'restarting' ? (english ? 'Restarting. Check startup logs and dependencies.' : '容器正在重启，请检查启动日志和依赖服务。')
            : item.container?.state === 'exited' || item.container?.state === 'dead' ? (english ? 'Stopped. Check the last logs before restarting.' : '容器已停止，建议先查看退出前的日志。')
            : (english ? 'Health check failed. Review logs and the configured probe.' : '健康检查未通过，请查看日志和探针配置。')}
        </div>}
        {trend===trendKey && item.presence==='present' && <Suspense fallback={<Spin />}>
          <ContainerTrends project={projectId} target={item.runtime_target_id} instance={item.runtime_id} live={live} english={english}/>
        </Suspense>}
        <ContainerDetails english={english}>
          <div className="od-container-meta">
            <div><small>{english ? 'Container ID' : '容器 ID'}</small><Typography.Text code copyable>{item.runtime_id}</Typography.Text></div>
            <div><small>{english ? 'Image' : '镜像'}</small>{item.container?.image_reference}
              {item.container?.image_digest && <Typography.Text code copyable={{text:item.container.image_digest}}>{item.container.image_digest.replace(/^sha256:/,'').slice(0,12)}…</Typography.Text>}
            </div>
            <div><small>{english ? 'Ports' : '端口'}</small>{item.ports.map(port => [port.host_ip || '*',':',port.host_port || '—',' → ',port.container_port,'/',port.protocol].join('')).join(', ') || '—'}</div>
            <div><small>{english ? 'Observed' : '观测时间'}</small>{dateTime(item.observed_at)}</div>
          </div>
          <Space wrap>
            {item.deployment_id && <Button size="small" onClick={()=>void navigate('/projects/'+projectId+'/deployments?deployment_id='+encodeURIComponent(item.deployment_id ?? ''))}>{english ? 'View deployment':'查看部署'}</Button>}
            {canManage && <ContainerWorkspace project={projectId} item={item} english={english}/>}
            {canManage && target && <ResourceControl project={projectId} target={target} container={item} english={english}/>}
          </Space>
        </ContainerDetails>
      </article>
    })}
    </div>}
    <Space className="modal-actions"><Typography.Text type="secondary">{english ? `Up to 100 verified containers per page${query.data?.next_cursor ? '; more are available' : ''}.` : `每页最多 100 个已验证容器${query.data?.next_cursor ? '；还有更多结果' : ''}。`}</Typography.Text><Button icon={<ChevronLeft size={14} />} disabled={history.length === 0} onClick={previous}>{english ? 'Previous' : '上一页'}</Button><Button icon={<ChevronRight size={14} />} disabled={!query.data?.next_cursor} onClick={next}>{english ? 'Next' : '下一页'}</Button></Space>
  </ResourceLayout>
}

// Keep controls mounted after the first expansion so closing details preserves transfers.
function ContainerDetails({ english, children }: { english: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(false)
  return <details onToggle={event => { if (event.currentTarget.open) setVisited(true) }}>
    <summary>{english ? 'Details, files and networking' : '详情、文件与网络'}</summary>
    {visited && children}
  </details>
}
