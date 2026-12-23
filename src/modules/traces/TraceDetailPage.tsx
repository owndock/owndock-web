import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Descriptions, Empty, Space, Table, Tag, Typography } from 'antd'
import { ArrowLeft, FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'

import type { TraceSpan } from './api'
import { formatDuration } from './format'
import { traceDetailQuery } from './queries'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { enumLabel } from '../../shared/ui/enumLabel'

export function TraceDetailPage() {
  const { traceId = '' } = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const projectId = search.get('project_id') ?? ''
  const from = search.get('from') ?? ''
  const to = search.get('to') ?? ''
  const valid = Boolean(projectId && from && to)
  const result = useQuery(traceDetailQuery(traceId, { project_id: projectId, from, to }, valid))

  if (!valid) return <div className="page-stack"><Button className="host-back" type="text" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/traces')}>{english ? 'Back to traces' : '返回 Trace'}</Button><Alert type="warning" showIcon title={english ? 'Project and time-window context is required.' : '必须提供项目和时间窗口上下文。'} /></div>
  if (result.isError) return <div className="page-stack"><Button className="host-back" type="text" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/traces')}>{english ? 'Back to traces' : '返回 Trace'}</Button><Alert type="error" showIcon title={result.error.message} action={<Button onClick={() => void result.refetch()}>{english ? 'Retry' : '重试'}</Button>} /></div>
  const trace = result.data?.trace
  const start = trace ? new Date(trace.summary.start_time).getTime() : 0
  const total = Math.max(trace?.summary.duration_ms ?? 1, 1)

  return <div className="page-stack trace-detail-page">
    <Button className="host-back" type="text" icon={<ArrowLeft size={15} />} onClick={() => void navigate(`/traces?project_id=${encodeURIComponent(projectId)}`)}>{english ? 'Back to traces' : '返回 Trace'}</Button>
    <DataSourceNotice kind="live" title={english ? 'Trace data' : '调用链数据'} detail={english ? 'Sensitive details are hidden and project access has been checked.' : '敏感信息已隐藏，并已校验项目权限。'} />
    {result.isPending ? <Card loading /> : trace ? <>
      <section className="trace-detail-hero"><div><div className="demo-kicker"><span>{english ? 'Trace detail' : '链路详情'}</span>{english ? 'Evidence window' : '证据窗口'}</div><Typography.Title level={2}>{trace.summary.root_service_name || (english ? 'Trace' : '调用链')} · {trace.summary.root_span_name || traceId}</Typography.Title><Typography.Text copyable code>{traceId}</Typography.Text></div><Space><Tag>{english ? `${trace.summary.span_count} spans` : `${trace.summary.span_count} 个 Span`}</Tag><Tag color="blue">{formatDuration(trace.summary.duration_ms)}</Tag><Button icon={<FileText size={14} />} onClick={() => void navigate(`/logs?project_id=${encodeURIComponent(projectId)}&trace_id=${encodeURIComponent(traceId)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)}>{english ? 'Correlated logs' : '关联日志'}</Button></Space></section>
      {trace.truncated && <Alert type="warning" showIcon title={english ? 'This trace exceeded the 1,000-span response bound.' : '该 Trace 超过 1,000 Span 响应上限。'} />}
      <Card className="control-card" title={english ? 'Span waterfall' : 'Span 瀑布图'}>
        <Table<TraceSpan> rowKey="span_id" dataSource={trace.spans} pagination={false} scroll={{ x: 1000 }} locale={{ emptyText: <Empty /> }} expandable={{ expandedRowRender: (span) => <Descriptions size="small" column={1} items={Object.entries(span.attributes).map(([key, value]) => ({ key, label: key, children: <Typography.Text code>{value}</Typography.Text> }))} /> }} columns={[
          { title: english ? 'Service / span' : '服务 / Span', width: 310, render: (_, span) => <span className="trace-root"><strong>{span.service_name}</strong><small>{span.name}</small></span> },
          { title: english ? 'Timeline' : '时间线', render: (_, span) => { const offset = Math.max(0, ((new Date(span.start_time).getTime() - start) / total) * 100); const width = Math.max(0.5, (span.duration_ms / total) * 100); return <div className="trace-waterfall"><span style={{ marginLeft: `${Math.min(offset, 99)}%`, width: `${Math.min(width, 100 - Math.min(offset, 99))}%` }} /></div> } },
          { title: english ? 'Duration' : '耗时', dataIndex: 'duration_ms', width: 120, render: (value: number) => formatDuration(value) },
          { title: english ? 'Status' : '状态', dataIndex: 'status', width: 100, render: (value: string) => <Tag color={value === 'error' ? 'error' : value === 'ok' ? 'success' : 'default'}>{enumLabel(value, english)}</Tag> },
          { title: english ? 'Kind' : '类型', dataIndex: 'kind', width: 110 },
        ]} />
      </Card>
    </> : null}
  </div>
}
