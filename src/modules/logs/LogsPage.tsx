import { parseDate } from '../../shared/lib/parseDate'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, Descriptions, Drawer, Empty, Input, Modal, Segmented, Space, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { Braces, CircleAlert, Copy, Download, ExternalLink, Pause, RadioTower, Search, TerminalSquare } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { advancedLogAnalysisQuery, logExportKeys, logExportQuery, logExportsQuery, logsQuery } from './queries'
import { createLogExport, downloadLogExport, streamRuntimeLogs } from './api'
import type { LogExportInput, LogQuery, RuntimeLogEvent, StreamLogQuery } from './api'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { useAuth } from '../identity/AuthContext'
import { useProjectAccess } from '../projects/access'
import { applicationsQuery, deploymentsQuery, environmentsQuery, projectsQuery, targetsQuery } from '../projects/queries'
import { formatAppDateTime, formatAppPreciseTime } from '../../shared/lib/dateTime'
import { managedHostsQuery } from '../hosts/queries'
import { resourceOptions } from '../../shared/ui/resourceOptions'
import { enumLabel } from '../../shared/ui/enumLabel'
import { appendRetention } from '../../shared/lib/retention'

type Range = '1h' | '24h' | '7d'
type LiveState = 'idle' | 'connecting' | 'live' | 'unavailable' | 'overflow' | 'error'

export function LogsPage() {
  const { message } = App.useApp()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const [draft, setDraft] = useState(search.get('q') ?? '')
  const [selected, setSelected] = useState<RuntimeLogEvent>()
  const [live, setLive] = useState(false)
  const [liveState, setLiveState] = useState<LiveState>('idle')
  const [liveEvents, setLiveEvents] = useState<RuntimeLogEvent[]>([])
  const [exportOpen, setExportOpen] = useState(() => Boolean(search.get('log_export_id')))
  const liveCursor = useRef('')
  const query = useMemo(() => queryFromSearch(search), [search])
  const streamQuery = useMemo(() => streamQueryFromHistorical(query), [query])
  const result = useQuery({ ...logsQuery(query, () => queryFromSearch(search)), enabled: !live })
  const projects = useQuery(projectsQuery())
  const selectedProject = query.project_id ?? ''
  const applications = useQuery({ ...applicationsQuery(selectedProject), enabled: Boolean(selectedProject) })
  const environments = useQuery({ ...environmentsQuery(selectedProject), enabled: Boolean(selectedProject) })
  const targets = useQuery({ ...targetsQuery(selectedProject), enabled: Boolean(selectedProject) })
  const deployments = useQuery({ ...deploymentsQuery(selectedProject), enabled: Boolean(selectedProject) })
  const managedHosts = useQuery(managedHostsQuery())
  const projectAccess = useProjectAccess(query.project_id ?? '')
  const advancedAnalysis = useQuery({ ...advancedLogAnalysisQuery(), enabled: user?.role === 'owner' })
  const canExport = user?.role === 'owner' || user?.role === 'maintainer' || Boolean(query.project_id && !projectAccess.isPending && projectAccess.canMaintain)
  const exports = useQuery({ ...logExportsQuery(), enabled: canExport && exportOpen })
  const selectedExportId = search.get('log_export_id') ?? ''
  const selectedExport = useQuery({ ...logExportQuery(selectedExportId), enabled: canExport && Boolean(selectedExportId) })
  const createExport = useMutation({
    mutationFn: (input: LogExportInput) => createLogExport(input),
    async onSuccess(result) {
      setExportOpen(true)
      const next = new URLSearchParams(search)
      next.set('log_export_id', result.id)
      setSearch(next)
      queryClient.setQueryData(logExportKeys.detail(result.id), result)
      await queryClient.invalidateQueries({ queryKey: logExportKeys.all })
      void message.success(english ? 'Log export queued' : '日志导出任务已创建')
    },
    onError(error) {
      void message.error(error.message)
    },
  })
  const data = result.data
  const exportItems = [...(exports.data ?? [])]
  if (selectedExport.data) {
    const existing = exportItems.findIndex((item) => item.id === selectedExport.data?.id)
    if (existing >= 0) exportItems[existing] = selectedExport.data
    else exportItems.unshift(selectedExport.data)
  }
  const range = (search.get('range') ?? '1h') as Range
  const events = live ? liveEvents : (data?.events ?? [])
  const activeFilters = logFilterEntries(query)
  const advancedAnalysisURL = safeExternalURL(advancedAnalysis.data?.enabled ? advancedAnalysis.data.url : undefined)
  const projectNames = useMemo(() => new Map((projects.data ?? []).map((item) => [item.id, item.name])), [projects.data])
  const applicationNames = useMemo(() => new Map((applications.data ?? []).map((item) => [item.id, item.name])), [applications.data])
  const environmentNames = useMemo(() => new Map((environments.data ?? []).map((item) => [item.id, item.name])), [environments.data])
  const targetNames = useMemo(() => new Map((targets.data ?? []).map((item) => [item.id, item.name])), [targets.data])
  const hostNames = useMemo(() => new Map((managedHosts.data ?? []).map((item) => [item.id, item.name])), [managedHosts.data])
  const displayFilterValue = (key: string, value: string) => compactFilterValue(
    key === 'project_id' ? projectNames.get(value) ?? value
      : key === 'application_id' ? applicationNames.get(value) ?? value
        : key === 'environment_id' ? environmentNames.get(value) ?? value
          : key === 'managed_host_id' ? hostNames.get(value) ?? value
            : key === 'runtime_target_id' ? targetNames.get(value) ?? value
              : value,
  )

  useEffect(() => {
    if (!live) return
    const controller = new AbortController()
    let stoppedByServer = false
    const run = async () => {
      try {
        while (!controller.signal.aborted && !stoppedByServer) {
          await streamRuntimeLogs(
            { ...streamQuery, ...(liveCursor.current ? { cursor: liveCursor.current } : {}) },
            controller.signal,
            (event) => {
              if (event.type === 'log' && isRuntimeLogEvent(event.data)) {
                const logEvent = event.data
                if (event.id) liveCursor.current = event.id
                setLiveEvents((current) => [...current.filter((item) => item.id !== logEvent.id), logEvent].slice(-500))
                setLiveState('live')
              } else if (event.type === 'status') {
                setLiveState('unavailable')
                stoppedByServer = true
              } else if (event.type === 'overflow') {
                setLiveState('overflow')
                stoppedByServer = true
              } else if (event.type === 'error') {
                setLiveState('error')
                stoppedByServer = true
              }
            },
          )
          if (!controller.signal.aborted && !stoppedByServer) await waitForReconnect(controller.signal)
        }
      } catch (error) {
        if (!controller.signal.aborted) setLiveState(error instanceof DOMException && error.name === 'AbortError' ? 'idle' : 'error')
      }
    }
    void run()
    return () => controller.abort()
  }, [live, streamQuery])

  const toggleLive = () => {
    if (live) {
      setLive(false)
      setLiveState('idle')
      return
    }
    liveCursor.current = ''
    setLiveEvents([])
    setLiveState('connecting')
    setLive(true)
  }

  const update = (key: string, value: string, clear: string[] = []) => {
    const next = new URLSearchParams(search)
    if (value) next.set(key, value)
    else next.delete(key)
    clear.forEach((item) => next.delete(item))
    next.delete('cursor')
    next.delete('from')
    next.delete('to')
    if (live) {
      liveCursor.current = ''
      setLiveEvents([])
      setLiveState('connecting')
    }
    setSearch(next)
  }
  const applySearch = () => {
    if (draft.trim() === (search.get('q') ?? '')) void result.refetch()
    else update('q', draft.trim())
  }
  const clearFilter = (key: keyof LogQuery) => {
    if (key === 'q') setDraft('')
    update(key, '')
  }
  const nextPage = () => {
    if (!data?.next_cursor) return
    const next = new URLSearchParams(search)
    next.set('cursor', data.next_cursor)
    next.set('from', data.from)
    next.set('to', data.to)
    setSearch(next)
  }
  const startExport = () => {
    if (!query.project_id) return
    createExport.mutate(exportInputFromQuery(query))
  }
  const closeExports = () => {
    setExportOpen(false)
    if (!selectedExportId) return
    const next = new URLSearchParams(search)
    next.delete('log_export_id')
    setSearch(next)
  }
  const selectExport = (id: string) => {
    const next = new URLSearchParams(search)
    next.set('log_export_id', id)
    setSearch(next)
  }
  const download = async (item: NonNullable<typeof exports.data>[number]) => {
    try {
      const output = await downloadLogExport(item)
      const url = URL.createObjectURL(output.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = output.filename
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      void message.error(error instanceof Error ? error.message : (english ? 'Download failed' : '下载失败'))
    }
  }

  return <div className="page-stack logs-page">
    <header className="page-heading logs-heading">
      <div><div className="demo-kicker"><span>{english ? 'Centralized logs' : '集中日志'}</span>{english ? 'Redacted' : '已脱敏'}</div><Typography.Title>{english ? 'Logs' : '日志'}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Search redacted application and container logs.' : '搜索已脱敏的应用和容器日志。'}</Typography.Paragraph></div>
      <Space><Segmented<Range> disabled={live} value={range} options={['1h', '24h', '7d']} onChange={(value) => update('range', value)} /><Button type={live ? 'primary' : 'default'} icon={live ? <Pause size={15} /> : <RadioTower size={15} />} onClick={toggleLive}>{live ? (english ? 'Pause live' : '暂停实时流') : (english ? 'Live tail' : '实时日志')}</Button>{advancedAnalysisURL && <Button href={advancedAnalysisURL} target="_blank" rel="noopener noreferrer" icon={<ExternalLink size={15} />}>{english ? 'Open in Grafana' : '在 Grafana 中分析'}</Button>}{canExport && <Button loading={createExport.isPending} disabled={live || !query.project_id} icon={<Download size={15} />} onClick={startExport} title={!query.project_id ? (english ? 'Select a Project ID first' : '请先选择项目 ID') : undefined}>{english ? 'Export' : '导出'}</Button>}{canExport && <Button onClick={() => setExportOpen(true)}>{english ? 'Export jobs' : '导出任务'}</Button>}</Space>
    </header>

    {live ? <LiveNotice state={liveState} english={english} />
      : result.isPending ? <DataSourceNotice kind="unavailable" title={english ? 'Querying logs' : '正在查询日志'} />
      : result.isError ? <DataSourceNotice kind="unavailable" title={english ? 'Log query failed' : '日志查询失败'} detail={result.error.message} />
        : data?.status === 'unavailable' ? <DataSourceNotice kind="unavailable" title={english ? 'Runtime logs unavailable' : '暂时无法查询运行日志'} detail={appendRetention(english ? 'Check that Loki is enabled and reachable.' : '请检查日志服务 Loki 是否已启用且连接正常。', data.retention_seconds, english)} />
          : <DataSourceNotice kind="live" title={data?.status === 'no_data' ? (english ? 'No events in this window' : '该时间段暂无事件') : (english ? 'Live API log data' : '真实 API 日志数据')} detail={appendRetention(data?.truncated ? (english ? 'The page is bounded; use the next cursor or narrow filters.' : '当前页面已达到上限，请继续翻页或缩小筛选范围。') : undefined, data?.retention_seconds, english)} />}

    <Card className="control-card log-query-card">
      <div className="log-query-grid">
        <Input allowClear prefix={<Search size={15} />} value={draft} onChange={(event) => setDraft(event.target.value)} onPressEnter={applySearch} placeholder={english ? 'Literal message search (not LogQL)' : '按日志正文搜索（非 LogQL）'} />
        <Select allowClear remote={{ kind: 'projects' }} loading={projects.isPending} value={search.get('project_id') || undefined} onChange={(value) => update('project_id', value ?? '', ['application_id', 'environment_id', 'runtime_target_id', 'instance_id', 'deployment_id', 'trace_id'])} placeholder={english ? 'Project' : '项目'} options={resourceOptions(projects.data, selectedProject, (project) => project.name, english)} />
        <Select allowClear remote={{ kind: 'applications', project: selectedProject }} loading={applications.isPending && Boolean(selectedProject)} disabled={!selectedProject} value={search.get('application_id') || undefined} onChange={(value) => update('application_id', value ?? '', ['environment_id','deployment_id'])} placeholder={english ? 'Application' : '应用'} options={resourceOptions(applications.data, search.get('application_id'), (item) => item.name, english)} />
        <Select value={search.get('level') ?? ''} onChange={(value) => update('level', value)} options={[{ value: '', label: english ? 'All levels' : '全部级别' }, { value: 'ERROR', label: 'ERROR' }, { value: 'WARN', label: 'WARN' }, { value: 'INFO', label: 'INFO' }, { value: 'DEBUG', label: 'DEBUG' }]} />
        <Button type="primary" onClick={applySearch}>{english ? 'Run query' : '执行查询'}</Button>
      </div>
      <details className="log-advanced-filters" open={activeFilters.some(([key]) => !['project_id', 'application_id', 'level', 'q'].includes(key))}>
        <summary>{english ? 'Resource and correlation filters' : '资源与关联筛选'}</summary>
        <div>
          <Select allowClear remote={{ kind: 'environments', project: selectedProject, application: query.application_id }} loading={environments.isPending && Boolean(selectedProject)} disabled={!selectedProject} value={search.get('environment_id') || undefined} onChange={(value) => update('environment_id', value ?? '', ['deployment_id'])} placeholder={english ? 'Environment' : '环境'} options={resourceOptions(environments.data?.filter(e => !query.application_id || e.application_id === query.application_id), search.get('environment_id'), (item) => `${item.name} · ${enumLabel(item.stage, english)}`, english)} />
          <Select allowClear remote={{ kind: 'hosts' }} loading={managedHosts.isPending} value={search.get('managed_host_id') || undefined} onChange={(value) => update('managed_host_id', value ?? '')} placeholder={english ? 'Managed Host' : '受管主机'} options={resourceOptions(managedHosts.data, search.get('managed_host_id'), (item) => `${item.name} · ${enumLabel(item.status, english)}`, english)} />
          <Select allowClear remote={{ kind: 'targets', project: selectedProject }} loading={targets.isPending && Boolean(selectedProject)} disabled={!selectedProject} value={search.get('runtime_target_id') || undefined} onChange={(value) => update('runtime_target_id', value ?? '', ['instance_id', 'deployment_id'])} placeholder={english ? 'Runtime Target' : '运行目标'} options={resourceOptions(targets.data, search.get('runtime_target_id'), (item) => `${item.name} · ${enumLabel(item.status, english)}`, english)} />
          <Input allowClear value={search.get('instance_id') ?? ''} onChange={(event) => update('instance_id', event.target.value.trim())} placeholder={english ? 'Instance correlation ID' : '实例关联 ID'} />
          <Select allowClear remote={{ kind: 'deployments', project: selectedProject, application: query.application_id, environment: query.environment_id }} loading={deployments.isPending && Boolean(selectedProject)} disabled={!selectedProject} value={search.get('deployment_id') || undefined} onChange={(value) => update('deployment_id', value ?? '')} placeholder={english ? 'Deployment' : '部署'} options={resourceOptions((deployments.data ?? []).filter((item) => (!query.application_id || item.application_id === query.application_id) && (!query.environment_id || item.environment_id === query.environment_id) && (!query.runtime_target_id || item.runtime_target_id === query.runtime_target_id)), search.get('deployment_id'), (item) => `${item.id.slice(0, 12)} · ${enumLabel(item.status, english)}`, english)} />
          <Input allowClear value={search.get('trace_id') ?? ''} onChange={(event) => update('trace_id', event.target.value.trim())} placeholder="Trace ID" />
        </div>
      </details>
      <div className="active-query"><Braces /> {live
        ? (english ? 'Live · latest 500 entries' : '实时日志 · 最多保留最近 500 条')
        : `${range} · ${english ? 'Up to 100 entries per page' : '每页最多 100 条'}`} <Tag>{events.length}{english ? ' entries' : ' 条'}</Tag>{activeFilters.map(([key, value]) => <Tag key={key} closable onClose={(event) => { event.preventDefault(); clearFilter(key as keyof LogQuery) }}>{filterLabel(key, english)}: {displayFilterValue(key, value)}</Tag>)}</div>
    </Card>

    <Card className="log-stream-card" title={<span><TerminalSquare /> {english ? 'Event stream' : '日志事件流'}</span>} extra={<span className="refresh-note"><span /> {live ? (english ? 'Mediated live' : '受控实时流') : (english ? 'Historical query' : '历史查询')}</span>}>
      <div className="log-column-head"><span>{english ? 'Time' : '时间'}</span><span>{english ? 'Level' : '级别'}</span><span>{english ? 'Service / instance' : '服务 / 实例'}</span><span>{english ? 'Message' : '消息'}</span><span>{english ? 'Trace' : '链路'}</span></div>
      <div className="log-stream">
        {events.map((event) => <button type="button" key={event.id} onClick={() => setSelected(event)}><time>{formatTime(event.timestamp)}</time><Tag color={levelColor(event.level)}>{event.level || '—'}</Tag><span className="log-source"><strong>{event.application_id ? (applicationNames.get(event.application_id) ?? (english ? 'Unavailable application' : '应用不可用')) : '—'}</strong><small>{event.instance_id || '—'}</small></span><code>{event.message}</code><span className="log-trace">{event.trace_id || '—'}</span></button>)}
        {!result.isPending && events.length === 0 && <Empty description={english ? 'No authorized log events' : '暂无授权范围内的日志事件'} />}
      </div>
      {!live && data?.next_cursor && <Button block onClick={nextPage}>{english ? 'Next page' : '下一页'}</Button>}
    </Card>

    <Drawer size={560} open={Boolean(selected)} onClose={() => setSelected(undefined)} title={english ? 'Log event details' : '日志事件详情'} extra={<Button icon={<Copy size={14} />} onClick={() => void navigator.clipboard.writeText(selected?.message ?? '')}>{english ? 'Copy' : '复制'}</Button>}>
      {selected && <div className="log-detail"><div className={`log-detail-level ${(selected.level ?? '').toLowerCase()}`}><CircleAlert /><span><strong>{selected.level || 'UNKNOWN'}</strong><small>{formatAppDateTime(selected.timestamp)} · {selected.id}</small></span></div><pre>{selected.message}</pre><Descriptions column={1} size="small" colon={false} items={[
        { key: 'service', label: english ? 'Service' : '服务', children: selected.application_id ? <Button type="link" onClick={() => void navigate(`/monitoring/services/${encodeURIComponent(selected.application_id ?? '')}?project_id=${encodeURIComponent(selected.project_id)}`)}>{applicationNames.get(selected.application_id) ?? (english ? 'Unavailable application' : '应用不可用')} <ExternalLink size={12} /></Button> : '—' },
        { key: 'instance', label: english ? 'Instance' : '实例', children: <Typography.Text code>{selected.instance_id || '—'}</Typography.Text> },
        { key: 'scope', label: english ? 'Project / environment' : '项目 / 环境', children: `${projectNames.get(selected.project_id) ?? (english ? 'Unavailable project' : '项目不可用')} / ${selected.environment_id ? (environmentNames.get(selected.environment_id) ?? (english ? 'Unavailable environment' : '环境不可用')) : '—'}` },
        { key: 'trace', label: 'Trace ID', children: selected.trace_id ? <Space><Typography.Text copyable code>{selected.trace_id}</Typography.Text><Button size="small" type="link" onClick={() => void navigate(`/traces/${encodeURIComponent(selected.trace_id ?? '')}?project_id=${encodeURIComponent(selected.project_id)}&from=${encodeURIComponent(query.from)}&to=${encodeURIComponent(query.to)}`)}>{english ? 'Open trace' : '打开 Trace'} <ExternalLink size={12} /></Button></Space> : '—' },
        { key: 'deploy', label: english ? 'Deployment' : '部署', children: selected.deployment_id || '—' },
      ]} /><Card size="small" title={english ? 'Allowlisted structured fields' : '白名单结构化字段'}><pre>{JSON.stringify(selected.fields, null, 2)}</pre></Card></div>}
    </Drawer>
    <Modal width={760} open={exportOpen || Boolean(selectedExportId)} onCancel={closeExports} footer={null} title={english ? 'Audited log exports' : '可审计日志导出'}>
      <Typography.Paragraph type="secondary">{english ? 'Exports are redacted, limited to 10,000 records or 16 MiB, and expire after 24 hours.' : '导出内容已脱敏，最多 10,000 条或 16 MiB，24 小时后过期。'}</Typography.Paragraph>
      {selectedExport.isError && <DataSourceNotice kind="unavailable" title={english ? 'Could not load the selected export' : '无法加载所选导出任务'} detail={selectedExport.error.message} />}
      {exports.isError ? <DataSourceNotice kind="unavailable" title={english ? 'Could not load exports' : '无法加载导出任务'} detail={exports.error.message} />
        : exports.isPending || (Boolean(selectedExportId) && selectedExport.isPending) ? <Typography.Text type="secondary">{english ? 'Loading exports…' : '正在加载导出任务…'}</Typography.Text>
          : exportItems.length === 0 ? <Empty description={english ? 'No recent exports' : '暂无近期导出'} />
            : <div className="log-export-list" role="list">{exportItems.map((item) => <div className="log-export-item" role="listitem" key={item.id}><div><Space><Button type="link" onClick={() => selectExport(item.id)}><Typography.Text code>{item.id.slice(0, 12)}</Typography.Text></Button><Tag color={exportStatusColor(item.status)}>{enumLabel(item.status, english)}</Tag></Space><div className="log-export-meta">{projectNames.get(item.project_id) ?? (english ? 'Unavailable project' : '项目不可用')} · {formatAppDateTime(item.created_at)} · {item.status === 'ready' ? `${item.record_count} ${english ? 'records' : '条'} · ${formatBytes(item.compressed_size)}` : item.failure_code ? enumLabel(item.failure_code, english) : (english ? 'Processing' : '处理中')}</div></div>{item.status === 'ready' && <Button icon={<Download size={14} />} onClick={() => void download(item)}>{english ? 'Download' : '下载'}</Button>}</div>)}</div>}
    </Modal>
  </div>
}

function safeExternalURL(value: string | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '::1'].includes(url.hostname))) return undefined
    if (url.username || url.password) return undefined
    return url.toString()
  } catch {
    return undefined
  }
}

function LiveNotice({ state, english }: { state: LiveState; english: boolean }) {
  if (state === 'live') return <DataSourceNotice kind="live" title={english ? 'Live stream connected' : '实时日志流已连接'} detail={english ? 'The stream is mediated by OwnDock and reconnects periodically for authorization.' : '日志流由 OwnDock 中介，并会定期重连以重新鉴权。'} />
  if (state === 'connecting') return <DataSourceNotice kind="unavailable" title={english ? 'Connecting live stream' : '正在连接实时日志流'} />
  if (state === 'overflow') return <DataSourceNotice kind="unavailable" title={english ? 'Live stream overflowed' : '实时日志流已溢出'} detail={english ? 'Narrow the filters before reconnecting; events were not silently skipped.' : '请缩小筛选范围后重新连接；系统没有静默跳过事件。'} />
  if (state === 'unavailable') return <DataSourceNotice kind="unavailable" title={english ? 'Runtime logs unavailable' : '暂时无法查询运行日志'} />
  if (state === 'error') return <DataSourceNotice kind="unavailable" title={english ? 'Live stream disconnected' : '实时日志流已断开'} detail={english ? 'Pause and reconnect, or narrow the current filters.' : '请暂停后重新连接，或缩小当前筛选范围。'} />
  return null
}

export function streamQueryFromHistorical(query: LogQuery): StreamLogQuery {
  return {
    ...(query.project_id ? { project_id: query.project_id } : {}),
    ...(query.application_id ? { application_id: query.application_id } : {}),
    ...(query.environment_id ? { environment_id: query.environment_id } : {}),
    ...(query.managed_host_id ? { managed_host_id: query.managed_host_id } : {}),
    ...(query.runtime_target_id ? { runtime_target_id: query.runtime_target_id } : {}),
    ...(query.instance_id ? { instance_id: query.instance_id } : {}),
    ...(query.deployment_id ? { deployment_id: query.deployment_id } : {}),
    ...(query.trace_id ? { trace_id: query.trace_id } : {}),
    ...(query.level ? { level: query.level } : {}),
    ...(query.q ? { q: query.q } : {}),
  }
}

export function exportInputFromQuery(query: LogQuery): LogExportInput {
  return {
    from: query.from,
    to: query.to,
    project_id: query.project_id!,
    ...(query.application_id ? { application_id: query.application_id } : {}),
    ...(query.environment_id ? { environment_id: query.environment_id } : {}),
    ...(query.managed_host_id ? { managed_host_id: query.managed_host_id } : {}),
    ...(query.runtime_target_id ? { runtime_target_id: query.runtime_target_id } : {}),
    ...(query.instance_id ? { instance_id: query.instance_id } : {}),
    ...(query.deployment_id ? { deployment_id: query.deployment_id } : {}),
    ...(query.trace_id ? { trace_id: query.trace_id } : {}),
    ...(query.level ? { level: query.level } : {}),
    ...(query.q ? { q: query.q } : {}),
  }
}

function isRuntimeLogEvent(value: unknown): value is RuntimeLogEvent {
  return Boolean(value && typeof value === 'object' && 'id' in value && typeof value.id === 'string' &&
    'timestamp' in value && typeof value.timestamp === 'string' && 'message' in value && typeof value.message === 'string' &&
    'project_id' in value && typeof value.project_id === 'string')
}

function waitForReconnect(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timeout = window.setTimeout(resolve, 750)
    signal.addEventListener('abort', () => {
      window.clearTimeout(timeout)
      resolve()
    }, { once: true })
  })
}

export function queryFromSearch(search: URLSearchParams, currentTime = new Date()): LogQuery {
  const now = new Date(Math.floor(currentTime.getTime() / 60_000) * 60_000)
  const range = search.get('range') === '7d' ? '7d' : search.get('range') === '24h' ? '24h' : '1h'
  const duration = range === '7d' ? 7 * 86400_000 : range === '24h' ? 86400_000 : 3600_000
  const fixedFrom = parseDate(search.get('from'))
  const fixedTo = parseDate(search.get('to'))
  const query: LogQuery = {
    from: fixedFrom?.toISOString() ?? new Date(now.getTime() - duration).toISOString(),
    to: fixedTo?.toISOString() ?? now.toISOString(),
    limit: 100,
  }
  for (const key of ['cursor', 'project_id', 'application_id', 'environment_id', 'managed_host_id', 'runtime_target_id', 'instance_id', 'deployment_id', 'trace_id', 'level', 'q'] as const) {
    const value = search.get(key)?.trim()
    if (value) query[key] = value
  }
  return query
}

function logFilterEntries(query: LogQuery) {
  return (['project_id', 'application_id', 'environment_id', 'managed_host_id', 'runtime_target_id', 'instance_id', 'deployment_id', 'trace_id', 'level', 'q'] as const)
    .flatMap((key) => query[key] ? [[key, String(query[key])]] as Array<[string, string]> : [])
}

function filterLabel(key: string, english: boolean) {
  const labels: Record<string, [string, string]> = {
    project_id: ['Project', '项目'], application_id: ['Application', '应用'], environment_id: ['Environment', '环境'], managed_host_id: ['Host', '主机'],
    runtime_target_id: ['Target', '运行目标'], instance_id: ['Instance', '实例'], deployment_id: ['Deployment', '部署'], trace_id: ['Trace', 'Trace'], level: ['Level', '级别'], q: ['Text', '正文'],
  }
  return labels[key]?.[english ? 0 : 1] ?? key
}

function compactFilterValue(value: string) {
  return value.length > 24 ? `${value.slice(0, 21)}…` : value
}


function formatTime(value: string) { return formatAppPreciseTime(value) }

function levelColor(level: string | undefined) {
  if (level === 'ERROR' || level === 'FATAL') return 'error'
  if (level === 'WARN') return 'warning'
  return 'cyan'
}

function exportStatusColor(status: string) {
  if (status === 'ready') return 'success'
  if (status === 'failed') return 'error'
  if (status === 'running') return 'processing'
  return 'default'
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KiB`
  return `${(value / (1024 * 1024)).toFixed(1)} MiB`
}
