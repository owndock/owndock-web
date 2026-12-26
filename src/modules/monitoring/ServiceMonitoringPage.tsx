import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Empty, Segmented, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ArrowLeft, ExternalLink, RefreshCw, Activity, Boxes, Layers, Network, ScrollText, Rocket } from 'lucide-react'
import { useEffect, useRef, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { enumLabel } from '../../shared/ui/enumLabel'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import type { ServiceOverviewMetricSeries } from './api'
import { MetricSeriesChart } from './MetricSeriesChart'
import { formatBytes } from './format'
import { serviceOverviewQuery } from './queries'
import { serviceOverviewQueryFromSearch } from './range'
import type { MetricsRange } from './range'
import { aggregateMetricSeries, combinedLatestMetricValue, latestMetricValue } from './series'
import { formatReleaseReference } from '../projects/releaseReference'

export function ServiceMonitoringPage() {
  const { serviceId = '' } = useParams()
  const navigate = useNavigate()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const locale = english ? 'en-US' : 'zh-CN'
  const [search, setSearch] = useSearchParams()
  const projectID = search.get('project_id') ?? ''
  const queryKey = new URLSearchParams(search)
  for (const key of ['view','chart','attention']) queryKey.delete(key)
  const queryString = queryKey.toString()
  const query = useMemo(() => serviceOverviewQueryFromSearch(new URLSearchParams(queryString)), [queryString])
  const rolling = search.get('range') !== 'custom'
  const result = useQuery(serviceOverviewQuery(projectID, serviceId, query, rolling, rolling ? () => serviceOverviewQueryFromSearch(search) : undefined))
  const data = result.data
  const series = data?.metrics.series
  const chartMode = search.get('chart') === 'resources' ? 'resources' : 'traffic'
  const setChartMode = (mode:string) => {
    const next = new URLSearchParams(search)
    if (mode==='resources') next.set('chart', mode)
    else next.delete('chart')
    setSearch(next,{preventScrollReset:true})
  }
  const latest = data?.deployments.reduce<(typeof data.deployments)[number] | undefined>(
    (current, row) => !current || Date.parse(row.updated_at)>Date.parse(current.updated_at) ? row : current, undefined)
  const traffic = [
    { key: 'request_rate', title: english ? 'Requests per second' : '每秒请求数', format: (n: number) => n.toFixed(2) },
    { key: 'error_rate', title: english ? 'Error rate' : '错误率', format: (n: number) => (n * 100).toFixed(2) + '%' },
    { key: 'latency_p95', title: english ? 'P95 latency' : 'P95 延迟', format: (n: number) => n.toFixed(1) + ' ms' },
    { key: 'latency_p99', title: english ? 'P99 latency' : 'P99 延迟', format: (n: number) => n.toFixed(1) + ' ms' },
  ]
  const cpuSeries = aggregateMetricSeries(series, 'cpu_usage', 'average')
  const memorySeries = aggregateMetricSeries(series, 'memory_usage', 'sum')
  const networkReceiveSeries = aggregateMetricSeries(series, 'network_receive_bytes', 'sum')
  const networkTransmitSeries = aggregateMetricSeries(series, 'network_transmit_bytes', 'sum')
  const instanceMetrics = runtimeMetricRows(series)
  const instanceRows = (data?.instances ?? []).map((instance) => ({ ...instance, ...instanceMetrics.get(instance.runtime_id) }))
  const environmentNames = useMemo(() => new Map((data?.environments ?? []).map((item) => [item.id, item.name])), [data?.environments])
  const targetNames = useMemo(() => new Map((data?.runtime_targets ?? []).map((item) => [item.id, item.name])), [data?.runtime_targets])
  const releaseNames = useMemo(() => new Map((data?.releases ?? []).map((item) => [item.id, formatReleaseReference(item.image_digest, english)])), [data?.releases, english])
  const scope = { application_id: serviceId, environment_id: query.environment_id }
  const panel = search.get('view') ?? 'overview'
  const view = ['versions','deploys','instances','endpoints','logs'].includes(panel) ? panel : 'overview'
  const overview = view === 'overview'
  const pendingFocus = useRef<string | null>(null)
  useEffect(() => {
    if (pendingFocus.current !== view || !data) return
    pendingFocus.current = null
    const target = document.getElementById('workspace-' + view)
    target?.focus({preventScroll:true})
    if (target && target.getBoundingClientRect().top > window.innerHeight - 100) target.scrollIntoView({block:'start'})
  }, [view, data])
  const failed = data?.deployments.filter(row => row.status === 'failed') ?? []
  const busiest = (field: 'cpu'|'memory') => instanceRows
    .filter(row => row[field] !== undefined && row.state === 'running')
    .sort((a,b) => (b[field] ?? 0) - (a[field] ?? 0))[0]
  const attention = instanceRows.filter(row => row.state!=='running' || row.health==='unhealthy')
  const narrowed = search.get('attention')==='1'
  function openPanel(id:string, issues=false) {
    const next = new URLSearchParams(search)
    if (id==='overview') next.delete('view')
    else next.set('view',id)
    if (issues) next.set('attention','1')
    else next.delete('attention')
    if (view===id) document.getElementById('workspace-'+id)?.focus()
    else pendingFocus.current=id
    setSearch(next,{preventScrollReset:true})
  }
  const recentByEnvironment = new Map<string, NonNullable<typeof latest>>()
  for (const deployment of data?.deployments ?? []) {
    const previous = recentByEnvironment.get(deployment.environment_id)
    if (!previous || Date.parse(deployment.updated_at) > Date.parse(previous.updated_at))
      recentByEnvironment.set(deployment.environment_id, deployment)
  }
  function chooseEnvironment(value: string) {
    const next = new URLSearchParams(search)
    if (value) next.set('environment_id', value)
    else next.delete('environment_id')
    next.delete('attention')
    setSearch(next, { preventScrollReset: true })
  }
  const setRange = (range: MetricsRange) => {
    const next = new URLSearchParams(search)
    next.set('range', range)
    next.delete('from')
    next.delete('to')
    setSearch(next)
  }

  return <div className="page-stack service-monitoring-page">
    <Button className="host-back" type="text" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/monitoring')}>{english ? 'Back to monitoring' : '返回监控'}</Button>
    <header className="page-heading service-monitoring-heading"><div><div className="demo-kicker"><span>{english ? 'Application workspace' : '应用工作台'}</span>{projectID ? (english ? 'Live data' : '实时数据') : (english ? 'Project required' : '需选择项目')}</div><Typography.Title>{data?.application.name ?? (result.isPending ? (english ? 'Loading service' : '正在加载服务') : (english ? 'Unavailable service' : '服务不可用'))}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'View versions, deployments, instances, metrics, and logs.' : '查看版本、部署、实例、指标和日志。'}</Typography.Paragraph></div><Space wrap><Segmented value={(search.get('range') ?? '24h') as MetricsRange} options={['1h', '24h', '7d', '30d']} onChange={setRange} /><Button icon={<RefreshCw size={15} />} loading={result.isFetching} disabled={!projectID} onClick={() => void result.refetch()}>{english ? 'Refresh' : '刷新'}</Button></Space></header>
    {projectID && <Space wrap className="od-app-actions">
      <Select remote={{ kind: 'environments', project: projectID, application: serviceId }} aria-label={english ? 'Application environment' : '应用环境'} style={{ width: 220 }} value={query.environment_id ?? ''}
        options={[{ value: '', label: english ? 'All environments' : '全部环境' }, ...(data?.environments ?? []).map(e => ({ value: e.id, label: e.name + ' · ' + enumLabel(e.stage, english) }))]}
        onChange={chooseEnvironment} />
      <Link to={resourcePath(projectID, 'applications', {})}>{english ? 'Applications' : '应用列表'}</Link>
      <Link to={resourcePath(projectID, 'environments', { application_id: serviceId })}>{english ? 'Manage environments' : '管理环境'}</Link>
      <Link to={resourcePath(projectID, 'application-routes', scope)}>{english ? 'Access addresses' : '访问地址'}</Link>
      <Link to={resourcePath(projectID, 'deployments', scope)}>{english ? 'Deployments' : '部署记录'}</Link>
      <Link to={resourcePath(projectID, 'build-configurations', { application_id: serviceId })}>CI/CD</Link>
      <Link to={resourcePath(projectID, 'builds', { application_id: serviceId })}>{english ? 'Build history' : '构建历史'}</Link>
      <Link to={withQuery('/logs', { project_id: projectID, ...scope })}>{english ? 'Logs' : '日志'}</Link>
    </Space>}
    {!projectID ? <DataSourceNotice kind="unavailable" title={english ? 'Select a project first' : '请先选择项目'} detail={english ? 'Open a service from the monitoring list to view its details.' : '请从监控列表选择服务，进入服务详情。'} />
      : result.isPending ? <DataSourceNotice kind="unavailable" title={english ? 'Loading service overview' : '正在加载服务详情'} />
        : result.isError ? <DataSourceNotice kind="unavailable" title={english ? 'Service overview failed' : '服务详情查询失败'} detail={result.error.message} />
          : data?.metrics.status === 'unavailable' || data?.logs.status === 'unavailable' ? <DataSourceNotice kind="partial" title={english ? 'Service metadata available; one or more telemetry providers are unavailable' : '服务元数据可用，但部分遥测提供方不可用'} />
            : <DataSourceNotice kind="live" title={english ? 'Live service overview' : '真实服务详情'} detail={data?.truncated ? (english ? 'One or more resource collections reached the response cap.' : '一个或多个资源集合已达到响应上限。') : undefined} />}
    {result.isError ? <Alert showIcon type="error" title={result.error.message} action={<Button onClick={() => void result.refetch()}>{english ? 'Retry' : '重试'}</Button>} /> : null}

    {overview && <section className="telemetry-metrics"><Metric label={english ? 'Average CPU' : '平均 CPU'} value={formatMetric(latestMetricValue(cpuSeries), (value) => `${value.toFixed(1)}%`)} /><Metric label={english ? 'Memory' : '内存'} value={formatMetric(latestMetricValue(memorySeries), (value) => formatBytes(value, locale))} /><Metric label={english ? 'Network I/O' : '网络 I/O'} value={formatMetric(combinedLatestMetricValue(networkReceiveSeries, networkTransmitSeries), (value) => `${formatBytes(value, locale)}/s`)} /><Metric label={english ? 'Verified instances' : '已验证实例'} value={data ? data.instances.length.toLocaleString(locale) : '—'} /></section>}

    {data ? <>
      <div className="od-workspace-strip">
        <strong>{query.environment_id ? environmentNames.get(query.environment_id) ?? (english ? 'Selected environment' : '所选环境') : (english ? 'All environments' : '全部环境')}</strong>
        {query.environment_id && <Button size="small" onClick={() => chooseEnvironment('')}>{english ? 'Compare environments' : '对比全部环境'}</Button>}
        <button type="button" onClick={()=>openPanel('instances')}><Boxes size={16}/>{english?'Running':'运行中'} <b>{data.instances.filter(row=>row.state==='running').length} / {data.instances.length}</b></button>
        <button type="button" data-alert={attention.length>0} onClick={()=>openPanel('instances',true)}>{english?'Instances needing review':'待检查实例'} <b>{attention.length}</b></button>
        <button type="button" data-alert={failed.length>0} onClick={()=>openPanel('deploys',true)}>{english?'Failed deployments in view':'当前列表失败部署'} <b>{failed.length}</b></button>
      </div>
      <section className="od-release-bar"  aria-label={english ? 'Deployment summary' : '部署摘要'}>
        <div><small>{english ? 'Most recently updated deployment' : '最近更新的部署'}</small>
          {latest ? <Space wrap><Tag color={deploymentColor(latest.status)}>{enumLabel(latest.status,english)}</Tag>
            <strong>{releaseNames.get(latest.release_id) ?? (english ? 'Release unavailable' : '版本信息不可用')}</strong>
            <span>{environmentNames.get(latest.environment_id)}</span>
            <time dateTime={latest.updated_at}>{formatAppDateTime(latest.updated_at)}</time></Space>
            : <span>{english ? 'No deployments in this view' : '当前范围内暂无部署'}</span>}
        </div>
        <Space wrap>
          {latest && <Link to={resourcePath(projectID,'deployments',{...scope, environment_id:latest.environment_id,deployment_id:latest.id})}>
            {english ? 'Deployment details' : '部署详情'}</Link>}
          <Link to={withQuery('/monitoring',{project_id:projectID,...scope,range:'custom',from:data.from,to:data.to})}>
            {english ? 'Inspect metrics' : '查看详细指标'}</Link>
        </Space>
      </section>
      <nav className="od-app-sections" aria-label={english ? 'Application sections' : '应用分区'}>
        {([
          ['overview', english ? 'Overview' : '概览', null, Activity],
          ['versions', english ? 'Releases' : '发布版本', data.releases.length, Layers],
          ['deploys', english ? 'Deployments' : '部署', data.deployments.length, Rocket],
          ['endpoints', english ? 'Endpoints' : '访问入口', data.endpoints.length, Network],
          ['instances', english ? 'Instances' : '实例', data.instances.length, Boxes],
          ['logs', english ? 'Related logs' : '关联日志', null, ScrollText],
        ] as const).map(([id, label, value, Icon]) => <button type="button" key={id}
          aria-pressed={view===id}
          onClick={() => openPanel(id)}>
          <Icon size={16} aria-hidden /><span>{label}</span>{value!==null && <strong>{value}</strong>}
        </button>)}
      </nav>
      {overview && <section id="workspace-overview" tabIndex={-1}>
        {!query.environment_id && data.environments.length > 1 && <section className="od-env-panel">
          <header><strong>{english ? 'Latest deployment updates by environment' : '各环境最近更新的部署'}</strong></header>
          <div className="od-env-grid">
            {data.environments.map(env => {
              const row = recentByEnvironment.get(env.id)
              return <button key={env.id} type="button"
                onClick={() => chooseEnvironment(env.id)}>
                <span><strong>{env.name}</strong><small>{enumLabel(env.stage, english)}</small></span>
                {row ? <>
                  <span><Tag color={deploymentColor(row.status)}>{enumLabel(row.status, english)}</Tag>
                    <time dateTime={row.updated_at}>{formatAppDateTime(row.updated_at)}</time></span>
                  <code>{releaseNames.get(row.release_id) ?? (english ? 'Release unavailable' : '版本信息不可用')}</code>
                </> : <small>{english ? 'No deployment in this view' : '当前范围内暂无部署'}</small>}
                <b>{english ? 'View environment' : '查看环境'} →</b>
              </button>
            })}
          </div>
        </section>}
        {chartMode === 'resources' && <div className="od-hotspots">
          {(['cpu','memory'] as const).map(field => {
            const row = busiest(field)
            if (!row) return null
            return <article key={field}>
              <small>{field === 'cpu' ? (english ? 'Highest CPU' : 'CPU 占用最高') : (english ? 'Highest memory' : '内存用量最高')} · {english ? 'Latest samples' : '最近采样'}</small>
              <strong>{field === 'cpu' ? formatMetric(row.cpu, n=>n.toFixed(1)+'%') : formatMetric(row.memory, n=>formatBytes(n,locale))}</strong>
              <Link to={resourcePath(projectID,'containers',{runtime_target_id:row.runtime_target_id,instance_id:row.runtime_id})}>{row.name} ↗</Link>
              <Link to={withQuery('/logs',{project_id:projectID,...scope,instance_id:row.runtime_id,from:data.from,to:data.to})}>{english?'Instance logs':'实例日志'}</Link>
            </article>
          })}
        </div>}
        <div className="od-chart-tools">
        <Segmented value={chartMode} onChange={setChartMode} options={[
          {value:'traffic',label:english ? 'Requests & latency' : '请求与延迟'},
          {value:'resources',label:english ? 'Resource trends' : '资源趋势'},
        ]} />
        <small>{english ? 'Updated' : '更新于'} {formatAppDateTime(data.generated_at)}</small>
      </div>
      <div className="monitoring-chart-grid">
        {chartMode==='resources' ? [
          {title:english ? 'Average CPU' : '平均 CPU', metric:cpuSeries},
          {title:english ? 'Total memory' : '内存总量', metric:memorySeries},
          {title:english ? 'Network receive' : '网络接收', metric:networkReceiveSeries},
          {title:english ? 'Network transmit' : '网络发送', metric:networkTransmitSeries},
        ].map(({title,metric}) => <Card key={title} className="control-card telemetry-chart-card" title={title}>
          <MetricSeriesChart step={data.step_seconds} series={metric} compact empty={english ? 'Too few samples' : '暂无足够样本'}/>
        </Card>) : traffic.map(({ key, title, format }) => {
          const matches = series?.filter(s => s.metric === key) ?? []
          const metric = matches.length === 1 ? matches[0] : undefined
          return <Card key={key} className="control-card telemetry-chart-card" title={title}
            extra={<strong>{formatMetric(latestMetricValue(metric), format)}</strong>}>
            <MetricSeriesChart step={data?.step_seconds} series={metric} compact empty={matches.length > 1
              ? (english ? 'Multiple series. Check individual targets.' : '存在多条序列，请按运行目标查看。')
              : (english ? 'Too few samples' : '暂无足够样本')} />
          </Card>
        })}
      </div>
      </section>}
      {narrowed && (view==='instances'||view==='deploys') && <div className="od-filter-summary" role="status">
        {view==='instances' ? (english?'Not running or unhealthy':'未运行或健康检查失败') : (english?'Failed deployments only':'仅显示失败部署')}
        <Button size="small" onClick={()=>openPanel(view)}>{english?'Show all':'显示全部'}</Button>
      </div>}
      {view==='versions' && <Card tabIndex={-1} id="workspace-versions" className="control-card" title={english ? 'Releases' : '发布版本'}>
        <Space wrap>{data.releases.map((release, index) => <Link key={release.id} aria-label={`${english ? 'Open Release' : '打开 Release'} ${formatReleaseReference(release.image_digest, english)}`} to={resourcePath(projectID, 'releases', { application_id: serviceId, release_id: release.id })}><Tag className="service-evidence-tag" color={index === 0 ? 'blue' : 'default'}>{formatReleaseReference(release.image_digest, english)}</Tag></Link>)}{data.releases.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={english ? 'No Releases' : '暂无版本'} /> : null}</Space>
      </Card>}
      {view==='deploys' && <Card tabIndex={-1} id="workspace-deploys" className="control-card" title={english ? 'Deployments' : '部署记录'}><Table size="small" rowKey="id" key={String(narrowed)} dataSource={narrowed ? failed : data.deployments} pagination={{pageSize:10,hideOnSinglePage:true}} scroll={{ x: 850 }} columns={[
          { title: english ? 'Deployment' : '部署', dataIndex: 'id', render: (value: string) => <EvidenceLink to={resourcePath(projectID, 'deployments', { application_id: serviceId, deployment_id: value })}>{value}</EvidenceLink> },
          { title: english ? 'Release' : '发布版本', dataIndex: 'release_id', render: (value: string) => <EvidenceLink to={resourcePath(projectID, 'releases', { application_id: serviceId, release_id: value })}>{releaseNames.get(value) ?? (english ? 'Release information unavailable' : '发布版本信息不可用')}</EvidenceLink> },
          { title: english ? 'Environment' : '环境', dataIndex: 'environment_id', render: (value: string) => <EvidenceLink to={resourcePath(projectID, 'environments', { application_id: serviceId, environment_id: value })}>{environmentNames.get(value) ?? (english ? 'Unavailable environment' : '环境不可用')}</EvidenceLink> },
          { title: english ? 'Target' : '运行目标', dataIndex: 'runtime_target_id', render: (value: string) => <EvidenceLink to={resourcePath(projectID, 'runtime-targets', { runtime_target_id: value })}>{targetNames.get(value) ?? (english ? 'Unavailable target' : '运行目标不可用')}</EvidenceLink> },
          { title: english ? 'Operation' : '操作', dataIndex: 'operation', render: (value: string) => enumLabel(value, english) }, { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => <Tag color={deploymentColor(value)}>{enumLabel(value, english)}</Tag> },
          { title: english ? 'Updated' : '更新时间', dataIndex: 'updated_at', render: formatAppDateTime },
          { title: english ? 'Logs' : '日志', render: (_, row) => <EvidenceLink to={withQuery('/logs', { project_id: projectID, application_id: serviceId, deployment_id: row.id, from: data.logs.from, to: data.logs.to })}>{english ? 'View logs' : '查看日志'}</EvidenceLink> },
        ]} />
      </Card>}

      {(view==='endpoints') && <Card tabIndex={-1} id="workspace-endpoints" className="control-card" title={english ? 'Managed endpoints' : '访问地址'}><Table size="small" rowKey="id" dataSource={data.endpoints} pagination={false} locale={{ emptyText: <Empty description={english ? 'No managed endpoints for this service' : '该服务暂无访问地址'} /> }} columns={[
        { title: english ? 'Hostname' : '主机名', dataIndex: 'hostname', render: (value: string, row) => <a href={`${row.tls_mode === 'automatic' ? 'https' : 'http'}://${value}`} target="_blank" rel="noreferrer">{value} <ExternalLink size={12} /></a> },
        { title: english ? 'Environment' : '环境', dataIndex: 'environment_id', render: (value: string) => <EvidenceLink to={resourcePath(projectID, 'environments', { application_id: serviceId, environment_id: value })}>{environmentNames.get(value) ?? (english ? 'Unavailable environment' : '环境不可用')}</EvidenceLink> },
        { title: english ? 'Target' : '运行目标', dataIndex: 'runtime_target_id', render: (value: string) => <EvidenceLink to={resourcePath(projectID, 'runtime-targets', { runtime_target_id: value })}>{targetNames.get(value) ?? (english ? 'Unavailable target' : '运行目标不可用')}</EvidenceLink> }, { title: english ? 'TLS' : 'HTTPS', dataIndex: 'tls_mode', render: (value: string) => enumLabel(value, english) },
        { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => <Tag color={value === 'ready' ? 'success' : value === 'degraded' ? 'error' : 'processing'}>{enumLabel(value, english)}</Tag> },
        { title: english ? 'Evidence' : '证据', render: (_, row) => <Space size="small">{row.deployment_id ? <EvidenceLink to={resourcePath(projectID, 'deployments', { application_id: serviceId, deployment_id: row.deployment_id })}>{row.deployment_id}</EvidenceLink> : null}<span>{row.failure_code || (row.observed_at ? formatAppDateTime(row.observed_at) : '—')}</span></Space> },
      ]} /></Card>}

      {(view==='instances') && <Card tabIndex={-1} id="workspace-instances" className="control-card" title={english ? 'Runtime instances and resources' : '运行实例与资源'}><Table rowKey="runtime_id" dataSource={narrowed ? attention : instanceRows} pagination={false} scroll={{ x: 1000 }} locale={{ emptyText: <Empty description={narrowed ? (english?'No instances needing review':'暂无待检查实例') : english ? 'No verified running instances' : '暂无已验证运行实例'} /> }} columns={[
        { title: english ? 'Instance' : '实例', dataIndex: 'name', render: (value: string, row) => <Link className="alert-name service-instance-link" to={resourcePath(projectID, 'containers', { runtime_target_id: row.runtime_target_id, instance_id: row.runtime_id })}><strong>{value}</strong><small>{row.runtime_id}</small></Link> },
        { title: english ? 'State / health' : '状态 / 健康', render: (_, row) => <Space><Tag color={row.state === 'running' ? 'success' : 'default'}>{enumLabel(row.state, english)}</Tag>{row.health ? <Tag>{enumLabel(row.health, english)}</Tag> : null}</Space> },
        { title: 'CPU', dataIndex: 'cpu', render: (value?: number) => value === undefined ? '—' : `${value.toFixed(1)}%` },
        { title: english ? 'Memory' : '内存', dataIndex: 'memory', render: (value?: number) => value === undefined ? '—' : formatBytes(value, locale) },
        { title: english ? 'Network' : '网络', render: (_, row) => formatMetric(optionalSum(row.network_receive, row.network_transmit), (value) => `${formatBytes(value, locale)}/s`) },
        { title: english ? 'Disk I/O' : '磁盘 I/O', render: (_, row) => formatMetric(optionalSum(row.disk_read, row.disk_write), (value) => `${formatBytes(value, locale)}/s`) },
        { title: english ? 'Observed' : '观测时间', dataIndex: 'observed_at', render: formatAppDateTime },
      ]} /></Card>}

      {(view==='logs') && <Card tabIndex={-1} id="workspace-logs" className="control-card" title={english ? 'Correlated logs' : '关联日志'} extra={<Space><Button onClick={() => void navigate(withQuery('/traces', { project_id: projectID, ...scope, from: data.from, to: data.to, range: 'custom' }))}>{english ? 'Open Traces' : '查看链路追踪'}</Button><Button onClick={() => void navigate(withQuery('/logs', { project_id: projectID, ...scope, from: data.logs.from, to: data.logs.to }))}>{english ? 'Open Logs' : '查看日志'}</Button></Space>}>
        {data.logs.status === 'unavailable' ? <DataSourceNotice compact kind="unavailable" title={english ? 'Log provider unavailable' : '日志数据源不可用'} /> : <Table size="small" rowKey="id" dataSource={data.logs.events} pagination={false} locale={{ emptyText: <Empty description={english ? 'No correlated log events' : '暂无关联日志'} /> }} columns={[
          { title: english ? 'Time' : '时间', dataIndex: 'timestamp', width: 190, render: formatAppDateTime }, { title: english ? 'Level' : '级别', dataIndex: 'level', width: 90, render: (value?: string) => value ? <Tag>{value}</Tag> : '—' },
          { title: english ? 'Instance' : '实例', dataIndex: 'instance_id', width: 180, render: (value: string | undefined, row) => value ? <EvidenceLink to={withQuery('/logs', { project_id: projectID, application_id: serviceId, environment_id: row.environment_id, runtime_target_id: row.runtime_target_id, instance_id: value, deployment_id: row.deployment_id, from: data.logs.from, to: data.logs.to })}>{value}</EvidenceLink> : '—' },
          { title: english ? 'Message' : '消息', dataIndex: 'message', ellipsis: true, render: (value: string, row) => <EvidenceLink to={withQuery('/logs', { project_id: projectID, application_id: serviceId, environment_id: row.environment_id, runtime_target_id: row.runtime_target_id, instance_id: row.instance_id, deployment_id: row.deployment_id, trace_id: row.trace_id, from: data.logs.from, to: data.logs.to })}>{value}</EvidenceLink> },
          { title: english ? 'Trace' : '链路 ID', dataIndex: 'trace_id', width: 150, render: (value?: string) => value ? <EvidenceLink to={withQuery(`/traces/${encodeURIComponent(value)}`, { project_id: projectID, from: data.from, to: data.to })}>{value}</EvidenceLink> : '—' },
        ]} />}
      </Card>}
    </> : null}
  </div>
}

function Metric({ label, value }: { label: string; value: string }) { return <div className="telemetry-metric"><div><small>{label}</small><strong>{value}</strong></div></div> }

type RuntimeMetricRow = { cpu?: number; memory?: number; network_receive?: number; network_transmit?: number; disk_read?: number; disk_write?: number }

function runtimeMetricRows(series: ServiceOverviewMetricSeries[] | undefined) {
  const rows = new Map<string, RuntimeMetricRow>()
  const fields: Partial<Record<ServiceOverviewMetricSeries['metric'], keyof RuntimeMetricRow>> = { cpu_usage: 'cpu', memory_usage: 'memory', network_receive_bytes: 'network_receive', network_transmit_bytes: 'network_transmit', disk_read_bytes: 'disk_read', disk_write_bytes: 'disk_write' }
  for (const item of series ?? []) {
    const field = fields[item.metric]
    const value = latestMetricValue(item)
    if (!field || !item.instance_id || value === undefined) continue
    const row = rows.get(item.instance_id) ?? {}
    row[field] = value
    rows.set(item.instance_id, row)
  }
  return rows
}

function optionalSum(left: number | undefined, right: number | undefined) { return left === undefined && right === undefined ? undefined : (left ?? 0) + (right ?? 0) }
function formatMetric(value: number | undefined, formatter: (value: number) => string) { return value === undefined ? '—' : formatter(value) }
function deploymentColor(value: string) { return value === 'succeeded' ? 'success' : value === 'failed' ? 'error' : value === 'canceled' ? 'default' : 'processing' }

function EvidenceLink({ to, children }: { to: string; children: React.ReactNode }) { return <Link className="service-evidence-link" to={to}>{children}</Link> }

function resourcePath(projectID: string, resource: string, query: Record<string, string | undefined>) {
  return withQuery(`/projects/${encodeURIComponent(projectID)}/${resource}`, query)
}


function withQuery(path: string, values: Record<string, string | undefined>) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) query.set(key, value)
  return `${path}?${query.toString()}`
}
