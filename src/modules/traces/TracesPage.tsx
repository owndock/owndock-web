import { parseDate } from '../../shared/lib/parseDate'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, Empty, InputNumber, Segmented, Select, Space, Table, Typography } from 'antd'
import { Activity, RefreshCw, Search } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'

import type { TraceSearchQuery, TraceSummary } from './api'
import { formatDuration } from './format'
import { traceSearchQuery } from './queries'
import { applicationsQuery, deploymentsQuery, environmentsQuery, projectsQuery } from '../projects/queries'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import { resourceOptions } from '../../shared/ui/resourceOptions'
import { enumLabel } from '../../shared/ui/enumLabel'
import { appendRetention } from '../../shared/lib/retention'

type Range = '1h' | '6h' | '24h' | 'custom'

export function TracesPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const projects = useQuery(projectsQuery())
  const range = normalizeRange(search.get('range'), search)
  const selectedProject = search.get('project_id') ?? projects.data?.[0]?.id ?? ''
  const selectedApplication = search.get('application_id') ?? ''
  const applications = useQuery({ ...applicationsQuery(selectedProject), enabled: Boolean(selectedProject) })
  const environments = useQuery({ ...environmentsQuery(selectedProject), enabled: Boolean(selectedProject) })
  const deployments = useQuery({ ...deploymentsQuery(selectedProject), enabled: Boolean(selectedProject) })

  useEffect(() => {
    if (!search.get('project_id') && projects.data?.[0]?.id) {
      const next = new URLSearchParams(search)
      next.set('project_id', projects.data[0].id)
      setSearch(next, { replace: true })
    }
  }, [projects.data, search, setSearch])

  const query = useMemo<TraceSearchQuery>(() => traceQueryFromSearch(search, selectedProject), [search, selectedProject])
  const result = useQuery(traceSearchQuery(query, Boolean(selectedProject), () => traceQueryFromSearch(search, selectedProject)))
  const data = result.data

  const update = (key: string, value: string, clear: string[] = []) => {
    const next = new URLSearchParams(search)
    if (value) next.set(key, value)
    else next.delete(key)
    clear.forEach((item) => next.delete(item))
    setSearch(next)
  }
  const setRange = (value: Range) => {
    if (value === 'custom') return
    const next = new URLSearchParams(search)
    next.set('range', value)
    next.delete('from')
    next.delete('to')
    setSearch(next)
  }
  const applySearch = () => {
    void result.refetch()
  }

  return <div className="page-stack traces-page">
    <header className="page-heading">
      <div><div className="demo-kicker"><span>{english ? 'Distributed traces' : '链路追踪'}</span>{english ? 'Cross-service evidence' : '跨服务关联'}</div><Typography.Title>{english ? 'Traces' : '链路追踪'}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Find slow or failed requests across services.' : '查找跨服务的慢请求和失败请求。'}</Typography.Paragraph></div>
      <Space wrap><Segmented<Range> value={range} options={[...(['1h', '6h', '24h'] as const), ...(range === 'custom' ? [{ value: 'custom' as const, label: english ? 'Evidence window' : '证据窗口', disabled: true }] : [])]} onChange={setRange} /><Button icon={<RefreshCw size={15} />} loading={result.isFetching} disabled={!selectedProject} onClick={() => void result.refetch()}>{english ? 'Refresh' : '刷新'}</Button></Space>
    </header>

    {result.isPending ? <DataSourceNotice kind="unavailable" title={english ? 'Searching traces' : '正在检索 Trace'} />
      : result.isError ? <DataSourceNotice kind="unavailable" title={english ? 'Trace search failed' : 'Trace 查询失败'} detail={result.error.message} />
        : data?.status === 'unavailable' ? <DataSourceNotice kind="unavailable" title={english ? 'Trace provider unavailable' : 'Trace 提供方不可用'} detail={appendRetention(english ? 'The mediated API is active, but private Tempo storage is not enabled.' : '中介 API 已启用，但当前安装尚未启用私有 Tempo 存储。', data.retention_seconds, english)} />
          : <DataSourceNotice kind="live" title={data?.status === 'no_data' ? (english ? 'No traces in this window' : '该时间段暂无 Trace') : (english ? 'Live API trace data' : '真实 API Trace 数据')} detail={appendRetention(data?.truncated ? (english ? 'Results reached the 100-trace safety bound. Narrow the filters.' : '结果已达到 100 条安全上限，请缩小筛选范围。') : undefined, data?.retention_seconds, english)} />}

    <Card className="control-card trace-filter-card">
      <div className="trace-filter-grid">
        <Select showSearch optionFilterProp="label" loading={projects.isPending} value={selectedProject || undefined} placeholder={english ? 'Select Project' : '选择项目'} onChange={(value) => update('project_id', value ?? '', ['application_id', 'environment_id', 'deployment_id'])} options={resourceOptions(projects.data, selectedProject, (project) => project.name, english)} />
        <Select allowClear showSearch optionFilterProp="label" loading={applications.isPending && Boolean(selectedProject)} disabled={!selectedProject} value={selectedApplication || undefined} onChange={(value) => update('application_id', value ?? '', ['deployment_id'])} placeholder={english ? 'Application' : '应用'} options={resourceOptions(applications.data, selectedApplication, (item) => item.name, english)} />
        <Select allowClear showSearch optionFilterProp="label" loading={environments.isPending && Boolean(selectedProject)} disabled={!selectedProject} value={search.get('environment_id') || undefined} onChange={(value) => update('environment_id', value ?? '', ['deployment_id'])} placeholder={english ? 'Environment' : '环境'} options={resourceOptions(environments.data, search.get('environment_id'), (item) => `${item.name} · ${enumLabel(item.stage, english)}`, english)} />
        <Select allowClear showSearch optionFilterProp="label" loading={deployments.isPending && Boolean(selectedProject)} disabled={!selectedProject} value={search.get('deployment_id') || undefined} onChange={(value) => update('deployment_id', value ?? '')} placeholder={english ? 'Deployment' : '部署'} options={resourceOptions((deployments.data ?? []).filter((item) => (!selectedApplication || item.application_id === selectedApplication) && (!search.get('environment_id') || item.environment_id === search.get('environment_id'))), search.get('deployment_id'), (item) => `${item.id.slice(0, 12)} · ${enumLabel(item.status, english)}`, english)} />
        <Button type="primary" icon={<Search size={15} />} onClick={applySearch}>{english ? 'Search' : '查询'}</Button>
      </div>
      <div className="trace-duration-filters">
        <div className="trace-duration-input"><InputNumber min={0} max={3_600_000} value={durationValue(search.get('min_duration_ms')) ?? null} onChange={(value) => update('min_duration_ms', value === null ? '' : String(value))} placeholder={english ? 'Minimum duration' : '最小时延'} aria-label={english ? 'Minimum trace duration' : 'Trace 最小时延'} /><span>ms</span></div>
        <div className="trace-duration-input"><InputNumber min={0} max={3_600_000} value={durationValue(search.get('max_duration_ms')) ?? null} onChange={(value) => update('max_duration_ms', value === null ? '' : String(value))} placeholder={english ? 'Maximum duration' : '最大时延'} aria-label={english ? 'Maximum trace duration' : 'Trace 最大时延'} /><span>ms</span></div>
      </div>
      <Typography.Text type="secondary">{english ? 'Exact Project authorization · maximum 24 hours · maximum 100 summaries' : '精确项目授权 · 最长 24 小时 · 最多 100 条摘要'}</Typography.Text>
    </Card>

    <Card className="control-card" title={<Space><Activity size={17} />{english ? 'Trace results' : 'Trace 结果'}</Space>}>
      <Table<TraceSummary> rowKey="trace_id" loading={result.isPending} dataSource={data?.traces ?? []} pagination={false} scroll={{ x: 850 }} locale={{ emptyText: <Empty description={english ? 'No authorized traces' : '暂无授权范围内的 Trace'} /> }} onRow={(row) => ({ onClick: () => void navigate(`/traces/${row.trace_id}?project_id=${encodeURIComponent(row.project_id)}&from=${encodeURIComponent(data?.from ?? query.from)}&to=${encodeURIComponent(data?.to ?? query.to)}`) })} columns={[
        { title: english ? 'Started' : '开始时间', dataIndex: 'start_time', width: 190, render: formatAppDateTime },
        { title: english ? 'Root service / operation' : '根服务 / 操作', render: (_, row) => <span className="trace-root"><strong>{row.root_service_name || '—'}</strong><small>{row.root_span_name || '—'}</small></span> },
        { title: english ? 'Duration' : '耗时', dataIndex: 'duration_ms', width: 130, render: (value: number) => formatDuration(value) },
        { title: english ? 'Spans' : '跨度数', dataIndex: 'span_count', width: 90 },
        { title: 'Trace ID', dataIndex: 'trace_id', width: 230, render: (value: string) => <Typography.Text code>{value.slice(0, 16)}…</Typography.Text> },
      ]} />
    </Card>
  </div>
}

function normalizeRange(value: string | null, search?: URLSearchParams): Range {
  if (value === 'custom' && search && absoluteWindow(search)) return 'custom'
  return value === '6h' || value === '24h' ? value : '1h'
}

function rangeHours(value: Range) {
  return value === '24h' ? 24 : value === '6h' ? 6 : 1
}

export function traceQueryFromSearch(search: URLSearchParams, projectId: string, currentTime = new Date()): TraceSearchQuery {
  const range = normalizeRange(search.get('range'), search)
  const to = new Date(Math.floor(currentTime.getTime() / 60_000) * 60_000)
  const from = new Date(to.getTime() - rangeHours(range) * 3_600_000)
  const fixed = range === 'custom' ? absoluteWindow(search) : undefined
  const minDuration = durationValue(search.get('min_duration_ms'))
  const maxDuration = durationValue(search.get('max_duration_ms'))
  return {
    from: fixed?.from.toISOString() ?? from.toISOString(), to: fixed?.to.toISOString() ?? to.toISOString(), project_id: projectId, limit: 50,
    ...(search.get('application_id') ? { application_id: search.get('application_id')! } : {}),
    ...(search.get('environment_id') ? { environment_id: search.get('environment_id')! } : {}),
    ...(search.get('deployment_id') ? { deployment_id: search.get('deployment_id')! } : {}),
    ...(minDuration !== undefined ? { min_duration_ms: minDuration } : {}),
    ...(maxDuration !== undefined ? { max_duration_ms: maxDuration } : {}),
  }
}

function absoluteWindow(search: URLSearchParams) {
  const from = parseDate(search.get('from'))
  const to = parseDate(search.get('to'))
  if (!from || !to || from >= to || to.getTime() - from.getTime() > 24 * 3_600_000) return undefined
  return { from, to }
}


function durationValue(value: string | null) {
  if (!value) return undefined
  const duration = Number(value)
  return Number.isFinite(duration) && duration >= 0 && duration <= 3_600_000 ? duration : undefined
}
