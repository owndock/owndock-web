import { useQuery } from '@tanstack/react-query'
import { Button, Card, Empty, Segmented, Select, Space, Switch, Table, Tag, Typography } from 'antd'
import { ArrowDownToLine, CircleAlert, Clock3, Cpu, HardDrive, MemoryStick, Network, RadioTower, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { formatBytes, formatCompact } from './format'
import { MetricSeriesChart } from './MetricSeriesChart'
import { monitoringQuery } from './queries'
import { localDateTimeToISO, localDateTimeValue, metricsQueryFromSearch } from './range'
import { resourceMetricSeries, formatCombinedLatest, formatLatest } from './series'
import type { MetricSeries } from './api'
import type { MetricsRange } from './range'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { managedHostsQuery } from '../hosts/queries'
import { applicationsQuery, environmentsQuery, projectsQuery, releasesQuery, targetsQuery } from '../projects/queries'
import { preserveSelectedOption, resourceOptions } from '../../shared/ui/resourceOptions'
import { enumLabel } from '../../shared/ui/enumLabel'
import { appendRetention } from '../../shared/lib/retention'
import { formatReleaseReference } from '../projects/releaseReference'

const ranges: MetricsRange[] = ['1h', '24h', '7d', '30d', 'custom']

export function MonitoringPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const locale = english ? 'en-US' : 'zh-CN'
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const selectedRange = (search.get('range') ?? '24h') as MetricsRange
  const query = useMemo(() => metricsQueryFromSearch(search), [search])
  const [live, setLive] = useState(selectedRange !== 'custom')
  const result = useQuery(monitoringQuery(query, live, selectedRange === 'custom' ? undefined : () => metricsQueryFromSearch(search)))
  const projects = useQuery(projectsQuery())
  const managedHosts = useQuery(managedHostsQuery())
  const data = result.data
  const available = data?.status === 'available'
  const summary = available ? data.summary : undefined
  const { cpuSeries, memorySeries, networkReceiveSeries, networkTransmitSeries, diskReadSeries, diskWriteSeries } = resourceMetricSeries(data?.series)

  const setRange = (range: MetricsRange) => {
    const next = new URLSearchParams(search)
    next.set('range', range)
    if (range !== 'custom') {
      next.delete('from')
      next.delete('to')
      setLive(true)
    } else {
      const visibleWindow = data ?? metricsQueryFromSearch(search)
      next.set('from', visibleWindow.from)
      next.set('to', visibleWindow.to)
      setLive(false)
    }
    setSearch(next)
  }

  return (
    <div className="page-stack monitoring-page">
      <header className="page-heading monitoring-heading">
        <div>
          <div className="demo-kicker"><span>{english ? 'Operations metrics' : '运行指标'}</span>{english ? 'Authorized scope' : '权限内数据'}</div>
          <Typography.Title>{english ? 'Monitoring' : '监控'}</Typography.Title>
          <Typography.Paragraph type="secondary">{english ? 'View requests, errors, latency, traffic, and resource usage.' : '查看请求、错误、延迟、流量和资源使用情况。'}</Typography.Paragraph>
        </div>
        <Space wrap>
          <Segmented<MetricsRange> value={ranges.includes(selectedRange) ? selectedRange : '24h'} options={ranges.map((value) => ({ value, label: value === 'custom' ? (english ? 'Custom' : '自定义') : value }))} onChange={setRange} />
          <span className="live-control"><Switch checked={live} onChange={setLive} size="small" /> {english ? 'Live refresh' : '实时刷新'}</span>
          <Button icon={<RefreshCw size={15} />} loading={result.isFetching} onClick={() => void result.refetch()}>{english ? 'Refresh' : '刷新'}</Button>
        </Space>
      </header>

      <MonitoringFilters key={search.toString()} search={search} query={query} metricSeries={data?.series} english={english} projects={projects.data ?? []} projectsPending={projects.isPending} managedHosts={managedHosts.data ?? []} managedHostsPending={managedHosts.isPending} onChange={setSearch} />

      {result.isPending ? <DataSourceNotice kind="unavailable" title={english ? 'Querying telemetry' : '正在查询遥测'} detail={english ? 'Waiting for the authorized metrics response.' : '正在等待授权的指标响应。'} />
        : result.isError ? <DataSourceNotice kind="unavailable" title={english ? 'Metrics request failed' : '监控查询失败'} detail={result.error.message} />
        : data?.status === 'unavailable' ? <DataSourceNotice kind="unavailable" title={english ? 'Telemetry provider unavailable' : '遥测提供方不可用'} detail={appendRetention(english ? 'The product query API is active, but this installation has not configured a tenant-safe telemetry provider. Operational Prometheus metrics are not exposed as customer data.' : '产品查询 API 已启用，但当前安装尚未配置租户安全的遥测提供方。运维侧 Prometheus 指标不会作为客户数据暴露。', data.retention_seconds, english)} />
          : data?.status === 'no_data' ? <DataSourceNotice kind="live" title={english ? 'No samples in this window' : '该时间段暂无样本'} detail={appendRetention(english ? 'The provider responded successfully; broaden the range or adjust filters.' : '遥测提供方已正常响应，请扩大时间范围或调整筛选条件。', data.retention_seconds, english)} />
            : <DataSourceNotice kind="live" title={english ? 'Live product telemetry' : '实时产品遥测'} detail={appendRetention(data?.truncated ? (english ? 'Results reached a bounded query limit; narrow the filters.' : '结果达到有界查询限制，请缩小筛选范围。') : undefined, data?.retention_seconds, english)} />}

      <section className="telemetry-metrics">
        <Metric icon={<RadioTower />} label={english ? 'Requests' : '请求数'} value={summary ? formatCompact(summary.request_count, locale) : '—'} />
        <Metric icon={<CircleAlert />} label={english ? 'Error rate' : '错误率'} value={summary ? `${(summary.error_rate * 100).toFixed(2)}%` : '—'} />
        <Metric icon={<Clock3 />} label="P95 LATENCY" value={summary ? `${summary.p95_latency_ms.toFixed(0)}ms` : '—'} />
        <Metric icon={<ArrowDownToLine />} label={english ? 'Egress traffic' : '出站流量'} value={summary ? formatBytes(summary.egress_bytes, locale) : '—'} />
      </section>

      <section className="telemetry-metrics">
        <Metric icon={<Cpu />} label={english ? 'CPU now' : '当前 CPU'} value={formatLatest(cpuSeries, (value) => `${value.toFixed(1)}%`)} />
        <Metric icon={<MemoryStick />} label={english ? 'Memory now' : '当前内存'} value={formatLatest(memorySeries, (value) => formatBytes(value, locale))} />
        <Metric icon={<Network />} label={english ? 'Network now' : '当前网络'} value={formatCombinedLatest(networkReceiveSeries, networkTransmitSeries, (value) => `${formatBytes(value, locale)}/s`)} />
        <Metric icon={<HardDrive />} label={english ? 'Disk I/O now' : '当前磁盘 I/O'} value={formatCombinedLatest(diskReadSeries, diskWriteSeries, (value) => `${formatBytes(value, locale)}/s`)} />
      </section>

      <div className="monitoring-chart-grid">
        <SeriesCard title={english ? 'Request rate' : '请求速率'} series={findSeries(data?.series, 'request_rate')} empty={english ? 'No request series' : '暂无请求序列'} />
        <SeriesCard title={english ? 'P95 latency' : 'P95 延迟'} series={findSeries(data?.series, 'latency_p95')} empty={english ? 'No latency series' : '暂无延迟序列'} />
        <SeriesCard title={english ? 'Average CPU' : '平均 CPU'} series={cpuSeries} empty={english ? 'No CPU samples' : '暂无 CPU 样本'} />
        <SeriesCard title={english ? 'Memory usage' : '内存用量'} series={memorySeries} empty={english ? 'No memory samples' : '暂无内存样本'} />
        <SeriesCard title={english ? 'Network receive' : '网络接收'} series={networkReceiveSeries} empty={english ? 'No network samples' : '暂无网络样本'} />
        <SeriesCard title={english ? 'Disk write' : '磁盘写入'} series={diskWriteSeries} empty={english ? 'No disk samples' : '暂无磁盘样本'} />
      </div>

      <Card className="control-card service-observability" title={english ? 'Request health by service' : '服务请求健康'}>
        <Table rowKey={(row) => `${row.project_id}:${row.application_id}`} dataSource={data?.services ?? []} pagination={false} locale={{ emptyText: <Empty description={english ? 'No service metrics available' : '暂无服务指标'} /> }} onRow={(row) => ({ onClick: () => void navigate(`/monitoring/services/${encodeURIComponent(row.application_id)}?project_id=${encodeURIComponent(row.project_id)}&range=${selectedRange}`) })} columns={[
          { title: english ? 'Service' : '服务', dataIndex: 'application_name' },
          { title: english ? 'Requests' : '请求数', dataIndex: 'request_count', render: (value: number) => formatCompact(value, locale) },
          { title: english ? 'Error rate' : '错误率', dataIndex: 'error_rate', render: (value: number) => `${(value * 100).toFixed(2)}%` },
          { title: 'P95', dataIndex: 'p95_latency_ms', render: (value: number) => `${value.toFixed(0)}ms` },
          { title: english ? 'Traffic' : '流量', render: (_, row) => formatBytes(row.ingress_bytes + row.egress_bytes, locale) },
          { title: english ? 'Source' : '来源', render: () => <Tag color="green">API</Tag> },
        ]} />
      </Card>
    </div>
  )
}

function MonitoringFilters({ search, query, metricSeries, english, projects, projectsPending, managedHosts, managedHostsPending, onChange }: {
  search: URLSearchParams
  query: ReturnType<typeof metricsQueryFromSearch>
  metricSeries: MetricSeries[] | undefined
  english: boolean
  projects: Array<{ id: string; name: string }>
  projectsPending: boolean
  managedHosts: Array<{ id: string; name: string; status: string }>
  managedHostsPending: boolean
  onChange: (value: URLSearchParams) => void
}) {
  const [project, setProject] = useState(search.get('project_id') ?? '')
  const [managedHost, setManagedHost] = useState(search.get('managed_host_id') ?? '')
  const [application, setApplication] = useState(search.get('application_id') ?? '')
  const [environment, setEnvironment] = useState(search.get('environment_id') ?? '')
  const [release, setRelease] = useState(search.get('release_id') ?? '')
  const [runtimeTarget, setRuntimeTarget] = useState(search.get('runtime_target_id') ?? '')
  const [instance, setInstance] = useState(search.get('instance_id') ?? '')
  const [from, setFrom] = useState(localDateTimeValue(query.from))
  const [to, setTo] = useState(localDateTimeValue(query.to))
  const hasProject = Boolean(project.trim())
  const applications = useQuery({ ...applicationsQuery(project), enabled: hasProject })
  const environments = useQuery({ ...environmentsQuery(project), enabled: hasProject })
  const releases = useQuery(releasesQuery(project, application))
  const targets = useQuery({ ...targetsQuery(project), enabled: hasProject })
  const instanceOptions = preserveSelectedOption(Array.from(new Set((metricSeries ?? []).flatMap((series) => series.instance_id ? [series.instance_id] : []))).map((id) => ({ value: id, label: id })), instance, english)
  const apply = () => {
    const next = new URLSearchParams(search)
    setOrDelete(next, 'project_id', project)
    setOrDelete(next, 'managed_host_id', managedHost)
    for (const [key, value] of [['application_id', application], ['environment_id', environment], ['release_id', release], ['runtime_target_id', runtimeTarget], ['instance_id', instance]] as const) {
      setOrDelete(next, key, hasProject ? value : '')
    }
    if (next.get('range') === 'custom') {
      setOrDelete(next, 'from', localDateTimeToISO(from) ?? '')
      setOrDelete(next, 'to', localDateTimeToISO(to) ?? '')
    }
    onChange(next)
  }
  return <Card className="control-card monitoring-filter-card"><Space wrap>
    <Select allowClear showSearch optionFilterProp="label" loading={projectsPending} value={project || undefined} onChange={(value) => { setProject(value ?? ''); setApplication(''); setEnvironment(''); setRelease(''); setRuntimeTarget(''); setInstance('') }} placeholder={english ? 'All authorized Projects' : '全部授权项目'} options={resourceOptions(projects, project, (item) => item.name, english)} />
    <Select allowClear showSearch optionFilterProp="label" loading={managedHostsPending} value={managedHost || undefined} onChange={(value) => setManagedHost(value ?? '')} placeholder={english ? 'All Managed Hosts' : '全部受管主机'} options={resourceOptions(managedHosts, managedHost, (host) => `${host.name} · ${enumLabel(host.status, english)}`, english)} />
    <Select allowClear showSearch optionFilterProp="label" loading={applications.isPending && hasProject} value={application || undefined} disabled={!hasProject} onChange={(value) => { setApplication(value ?? ''); setRelease('') }} placeholder={english ? 'All Applications' : '全部应用'} options={resourceOptions(applications.data, application, (item) => item.name, english)} />
    <Select allowClear showSearch optionFilterProp="label" loading={environments.isPending && hasProject} value={environment || undefined} disabled={!hasProject} onChange={(value) => setEnvironment(value ?? '')} placeholder={english ? 'All Environments' : '全部环境'} options={resourceOptions(environments.data, environment, (item) => `${item.name} · ${enumLabel(item.stage, english)}`, english)} />
    <Select allowClear showSearch optionFilterProp="label" loading={releases.isPending && Boolean(application)} value={release || undefined} disabled={!application} onChange={(value) => setRelease(value ?? '')} placeholder={english ? 'All Releases' : '全部版本'} options={resourceOptions(releases.data, release, (item) => formatReleaseReference(item.image_digest, english), english)} />
    <Select allowClear showSearch optionFilterProp="label" loading={targets.isPending && hasProject} value={runtimeTarget || undefined} disabled={!hasProject} onChange={(value) => { setRuntimeTarget(value ?? ''); setInstance('') }} placeholder={english ? 'All Runtime Targets' : '全部运行目标'} options={resourceOptions(targets.data, runtimeTarget, (item) => `${item.name} · ${enumLabel(item.status, english)}`, english)} />
    <Select allowClear showSearch optionFilterProp="label" value={instance || undefined} disabled={!hasProject} onChange={(value) => setInstance(value ?? '')} placeholder={english ? 'Observed Instances' : '已观测实例'} options={instanceOptions} />
    {search.get('range') === 'custom' && <><input type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="Metrics start time" /><input type="datetime-local" value={to} onChange={(event) => setTo(event.target.value)} aria-label="Metrics end time" /></>}
    <Button type="primary" onClick={apply}>{english ? 'Apply filters' : '应用筛选'}</Button>
  </Space></Card>
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div className="telemetry-metric"><span>{icon}</span><div><small>{label}</small><strong>{value}</strong></div></div>
}

function SeriesCard({ title, series, empty }: { title: string; series: MetricSeries | undefined; empty: string }) {
  return <Card className="control-card telemetry-chart-card" title={title}><MetricSeriesChart series={series} empty={empty} /></Card>
}

function findSeries(series: MetricSeries[] | undefined, metric: MetricSeries['metric']) {
  return series?.find((item) => item.metric === metric)
}

function setOrDelete(search: URLSearchParams, key: string, value: string) {
  if (value.trim()) search.set(key, value.trim())
  else search.delete(key)
}
