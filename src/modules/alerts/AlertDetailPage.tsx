import { PanelTitle } from '../../shared/ui/PanelTitle'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Descriptions, Empty, Form, Input, InputNumber, Modal, Skeleton, Space, Table, Tag, Timeline, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { Activity, ArrowLeft, BellRing, CheckCircle2, FileText, Gauge, ScrollText, UserRoundPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'

import { ApiError } from '../../shared/api/errors'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { enumLabel } from '../../shared/ui/enumLabel'
import { actorLabel } from '../governance/actorLabel'
import { acknowledgeAlert, assignAlert, resolveAlert, silenceAlert } from './api'
import type { AlertIncident } from './api'
import { alertScope, formatAlertValue } from './format'
import { alertDeliveriesQuery, alertIncidentQuery, alertKeys } from './queries'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import { useAuth } from '../identity/AuthContext'
import { projectMembersQuery, projectsQuery } from '../projects/queries'
import { useProjectAccess } from '../projects/access'
import { usersQuery } from '../governance/queries'

type ActionKind = 'assign' | 'silence' | 'resolve'
type ActionForm = { assignee_id?: string; reason?: string; minutes?: number }

export function AlertDetailPage() {
  const { alertId = '' } = useParams()
  const { message } = App.useApp()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const [action, setAction] = useState<ActionKind>()
  const [form] = Form.useForm<ActionForm>()
  const detail = useQuery(alertIncidentQuery(alertId))
  const deliveries = useQuery(alertDeliveriesQuery(alertId))
  const incidentProjectId = detail.data?.project_id ?? ''
  const access = useProjectAccess(incidentProjectId)
  const projectMembers = useQuery({ ...projectMembersQuery(incidentProjectId), enabled: Boolean(incidentProjectId) })
  const projects = useQuery(projectsQuery())
  const organizationUsers = useQuery({ ...usersQuery(), enabled: Boolean(incidentProjectId && user?.role === 'owner') })
  const mutation = useMutation({
    mutationFn: async ({ item, kind, values }: { item: AlertIncident; kind: 'acknowledge' | ActionKind; values?: ActionForm }) => {
      if (kind === 'acknowledge') return acknowledgeAlert(item.id, { expected_version: item.version })
      if (kind === 'assign') return assignAlert(item.id, { expected_version: item.version, assignee_id: values?.assignee_id?.trim() ?? '' })
      if (kind === 'silence') return silenceAlert(item.id, {
        expected_version: item.version,
        reason: values?.reason?.trim() ?? '',
        silenced_until: new Date(Date.now() + (values?.minutes ?? 60) * 60_000).toISOString(),
      })
      const reason = values?.reason?.trim()
      return resolveAlert(item.id, { expected_version: item.version, ...(reason ? { reason } : {}) })
    },
    async onSuccess(item) {
      queryClient.setQueryData(alertKeys.detail(item.id), item)
      await queryClient.invalidateQueries({ queryKey: alertKeys.all })
      setAction(undefined)
      form.resetFields()
      void message.success(english ? 'Incident updated' : '告警事件已更新')
    },
  })

  if (detail.isPending) return <div className="page-stack"><Skeleton active /></div>
  if (detail.isError) return <div className="page-stack"><Button className="host-back" type="text" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/alerts')}>{english ? 'Back to alerts' : '返回告警中心'}</Button><Alert type="error" showIcon title={detail.error.message} action={<Button onClick={() => void detail.refetch()}>{english ? 'Retry' : '重试'}</Button>} /></div>
  const item = detail.data
  const missingData = item.evidence.data_status
  const assigneeOptions = alertAssigneeOptions(projectMembers.data, organizationUsers.data, item.assignee_id, english)
  const projectName = projects.data?.find((project) => project.id === item.project_id)?.name ?? (english ? 'Unavailable project' : '项目不可用')
  const assigneeName = item.assignee_id
    ? projectMembers.data?.find((member) => member.user_id === item.assignee_id)?.email ?? actorLabel(item.assignee_id, organizationUsers.data, user, english)
    : (english ? 'Unassigned' : '未指派')
  const active = item.status !== 'resolved'
  const logQuery = new URLSearchParams({ project_id: item.project_id, from: item.evidence.window_from, to: item.evidence.window_to })
  if (item.application_id) logQuery.set('application_id', item.application_id)
  if (item.environment_id) logQuery.set('environment_id', item.environment_id)
  if (item.runtime_target_id) logQuery.set('runtime_target_id', item.runtime_target_id)
  if (item.instance_id) logQuery.set('instance_id', item.instance_id)
  const evidenceQuery = new URLSearchParams({ project_id: item.project_id, range: 'custom', from: item.evidence.window_from, to: item.evidence.window_to })
  if (item.application_id) evidenceQuery.set('application_id', item.application_id)
  if (item.environment_id) evidenceQuery.set('environment_id', item.environment_id)

  return <div className="page-stack alert-detail-page">
    <Button className="host-back" type="text" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/alerts')}>{english ? 'Back to alerts' : '返回告警中心'}</Button>
    <DataSourceNotice kind="live" compact />

    <section className={`alert-detail-hero ${item.severity}`}>
      <span className="alert-detail-icon"><BellRing /></span>
      <div><div className="demo-kicker"><span>{enumLabel(item.severity, english)}</span>{enumLabel(item.status, english)}</div><Typography.Title>{item.rule_name}</Typography.Title><Typography.Paragraph>{missingData ? missingDataDescription(missingData, english) : item.evidence.metric === 'slo_burn_rate' ? (english ? 'Both error-budget burn windows exceeded the threshold.' : '短、长两个错误预算窗口均超过阈值。') : `${item.evidence.metric} ${english ? 'breached the configured threshold.' : '已超过配置的触发阈值。'}`}</Typography.Paragraph><span className="alert-detail-scope">{projectName} · {alertScope(item, english)} · {formatAppDateTime(item.opened_at)}</span></div>
      <div className="alert-detail-actions">
        <Button icon={<CheckCircle2 size={15} />} disabled={!access.canDevelop || !active || item.status !== 'open'} loading={mutation.isPending && !action} onClick={() => mutation.mutate({ item, kind: 'acknowledge' })}>{english ? 'Acknowledge' : '确认'}</Button>
        <Button icon={<UserRoundPlus size={15} />} disabled={!access.canDevelop || !active} onClick={() => setAction('assign')}>{english ? 'Assign' : '指派'}</Button>
        <Button disabled={!access.canDevelop || !active} onClick={() => setAction('silence')}>{english ? 'Silence' : '静默'}</Button>
        <Button type="primary" disabled={!access.canDevelop || !active} onClick={() => setAction('resolve')}>{english ? 'Resolve' : '恢复'}</Button>
      </div>
    </section>

    {mutation.error instanceof ApiError ? <Alert type="error" showIcon title={mutation.error.message} description={mutation.error.status === 409 ? (english ? 'The incident changed. Refresh and retry with the latest version.' : '该事件已被其他操作更新，请刷新后重试。') : undefined} /> : null}

    <div className="alert-detail-grid">
      <div className="alert-detail-main">
        <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Trigger evidence' : '触发证据'} title={english ? 'Condition and evidence' : '触发条件与证据'} />}>
          <section className="alert-evidence-metrics">{missingData ? <Evidence label={english ? 'Data state' : '数据状态'} value={missingDataLabel(missingData, english)} danger /> : <Evidence label={english ? 'Observed value' : '观测值'} value={formatAlertValue(item.evidence.metric, item.evidence.observed ?? 0)} danger />}<Evidence label={english ? 'Configured threshold' : '配置阈值'} value={formatAlertValue(item.evidence.metric, item.evidence.threshold)} /><Evidence label={english ? 'Metric' : '指标'} value={item.evidence.metric} /><Evidence label={english ? 'Affected scope' : '影响范围'} value={alertScope(item, english)} />{item.evidence.slo_burn_rate ? <><Evidence label={`${english ? 'Short window' : '短窗口'} · ${item.evidence.slo_burn_rate.short_window}`} value={formatAlertValue('slo_burn_rate', item.evidence.slo_burn_rate.short_burn_rate)} danger /><Evidence label={`${english ? 'Long window' : '长窗口'} · ${item.evidence.slo_burn_rate.long_window}`} value={formatAlertValue('slo_burn_rate', item.evidence.slo_burn_rate.long_burn_rate)} danger /></> : null}</section>
          <Descriptions column={{ xs: 1, md: 2 }} colon={false} items={[
            { key: 'project', label: english ? 'Project' : '项目', children: projectName },
            { key: 'rule', label: english ? 'Rule ID' : '规则 ID', children: <Typography.Text copyable code>{item.rule_id}</Typography.Text> },
            { key: 'owner', label: english ? 'Assignee' : '负责人', children: assigneeName },
            { key: 'version', label: english ? 'Incident version' : '事件版本', children: `v${item.version}` },
            { key: 'window', label: english ? 'Evidence window' : '证据窗口', children: `${formatAppDateTime(item.evidence.window_from)} – ${formatAppDateTime(item.evidence.window_to)}` },
            ...(item.evidence.slo_burn_rate ? [{ key: 'slo', label: english ? 'Service objective' : '服务目标', children: <Button type="link" className="inline-link" onClick={() => void navigate('/slos')}>{item.evidence.slo_burn_rate.slo_id}</Button> }] : []),
            { key: 'silence', label: english ? 'Silenced until' : '静默至', children: item.silenced_until ? formatAppDateTime(item.silenced_until) : '—' },
          ]} />
          {item.evidence.points.length > 0 ? <Table size="small" rowKey="timestamp" pagination={false} dataSource={item.evidence.points} columns={[
            { title: english ? 'Timestamp' : '时间', dataIndex: 'timestamp', render: (value: string) => formatAppDateTime(value) },
            { title: english ? 'Observed' : '观测值', dataIndex: 'value', render: (value: number) => formatAlertValue(item.evidence.metric, value) },
          ]} /> : null}
        </Card>

        <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Correlation' : '关联信息'} title={english ? 'Related operational context' : '关联运维上下文'} />}>
          <div className="alert-context-links">
            <button type="button" disabled={!item.application_id} onClick={() => void navigate(`/monitoring/services/${encodeURIComponent(item.application_id ?? '')}?${evidenceQuery.toString()}`)}><Gauge /><span><strong>{english ? 'Service monitoring' : '服务监控'}</strong><small>{english ? 'View metrics from when the alert was triggered.' : '查看告警触发时的服务指标。'}</small></span></button>
            <button type="button" onClick={() => void navigate(`/logs?${logQuery.toString()}`)}><FileText /><span><strong>{english ? 'Correlated logs' : '关联日志'}</strong><small>{english ? 'Open the same authorized scope and time window.' : '打开相同授权范围与时间窗口。'}</small></span></button>
            <button type="button" disabled={!item.application_id} onClick={() => void navigate(`/traces?${evidenceQuery.toString()}`)}><Activity /><span><strong>{english ? 'Correlated traces' : '关联 Trace'}</strong><small>{english ? 'Find traces from when the alert was triggered.' : '查找告警触发时的调用链。'}</small></span></button>
            <button type="button" onClick={() => void navigate(`/audit-events?project_id=${encodeURIComponent(item.project_id)}`)}><ScrollText /><span><strong>{english ? 'Audit history' : '审计历史'}</strong><small>{english ? 'Review project changes related to this incident.' : '查看与该事件相关的项目变更。'}</small></span></button>
          </div>
        </Card>
      </div>

      <aside>
        <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Incident history' : '事件记录'} title={english ? 'Lifecycle timeline' : '生命周期时间线'} />}><Timeline items={item.timeline.map((entry) => ({ color: timelineColor(entry.action), content: <History title={enumLabel(entry.action, english)} detail={`${actorLabel(entry.actor_id, organizationUsers.data, user, english)} · ${formatAppDateTime(entry.created_at)}${entry.note ? ` · ${enumLabel(entry.note, english)}` : ''}`} /> }))} /></Card>
        <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Delivery evidence' : '投递证据'} title={english ? 'Notifications' : '通知投递'} />}>
          {deliveries.isPending ? <Skeleton active paragraph={{ rows: 2 }} /> : deliveries.isError ? <Alert type="error" showIcon title={deliveries.error.message} /> : deliveries.data.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={english ? 'No notification delivery records.' : '暂无通知投递记录。'} /> : <Table size="small" rowKey="id" pagination={false} dataSource={deliveries.data} columns={[
            { title: english ? 'Channel / event' : '渠道 / 事件', render: (_, row) => <span className="alert-name"><strong>{row.channel_name}</strong><small>{enumLabel(row.event, english)} · {row.attempts} {english ? 'attempts' : '次尝试'}</small></span> },
            { title: english ? 'Result' : '结果', dataIndex: 'status', render: (value: string, row) => <span className="alert-name"><Tag color={value === 'delivered' ? 'success' : value === 'failed' ? 'error' : 'processing'}>{enumLabel(value, english)}</Tag><small>{row.http_status || row.error_code || '—'}{row.retry_scheduled ? (english ? ' · retry scheduled' : ' · 已安排重试') : ''}</small></span> },
          ]} />}
        </Card>
      </aside>
    </div>

    <Modal title={actionTitle(action, english)} open={Boolean(action)} footer={null} destroyOnHidden onCancel={() => { setAction(undefined); mutation.reset(); form.resetFields() }}>
      <Form form={form} layout="vertical" initialValues={{ minutes: 60 }} onFinish={(values) => action && mutation.mutate({ item, kind: action, values })}>
        {action === 'assign' ? <><Form.Item name="assignee_id" label={english ? 'Assignee' : '负责人'} rules={[{ required: true }]}><Select autoFocus searchable loading={projectMembers.isPending || organizationUsers.isPending} placeholder={english ? 'Select an authorized Project member' : '选择已授权项目成员'} notFoundContent={english ? 'No assignable members' : '暂无可指派成员'} options={assigneeOptions} /></Form.Item>{projectMembers.isError || organizationUsers.isError ? <Alert type="warning" showIcon title={english ? 'Some assignable members could not be loaded.' : '部分可指派成员加载失败。'} /> : null}</> : null}
        {action === 'silence' ? <Form.Item name="minutes" label={english ? 'Silence duration (minutes)' : '静默时长（分钟）'} rules={[{ required: true }]}><InputNumber min={5} max={43_200} autoFocus /></Form.Item> : null}
        {action !== 'assign' ? <Form.Item name="reason" label={english ? 'Reason' : '原因'} rules={action === 'silence' ? [{ required: true, max: 500 }] : [{ max: 500 }]}><Input.TextArea rows={3} /></Form.Item> : null}
        <Space className="modal-actions"><Button onClick={() => setAction(undefined)}>{english ? 'Cancel' : '取消'}</Button><Button type="primary" danger={action === 'resolve'} htmlType="submit" loading={mutation.isPending}>{english ? 'Confirm' : '确认'}</Button></Space>
      </Form>
    </Modal>
  </div>
}

function Evidence({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) { return <div className={danger ? 'danger' : ''}><small>{label}</small><strong>{value}</strong></div> }
function History({ title, detail }: { title: string; detail: string }) { return <span className="alert-history"><strong>{title}</strong><small>{detail}</small></span> }
function missingDataLabel(status: 'no_data' | 'unavailable', english: boolean) {
  if (status === 'unavailable') return english ? 'Telemetry provider unavailable' : '指标数据源不可用'
  return english ? 'No data in the evaluation window' : '评估窗口内没有数据'
}
function missingDataDescription(status: 'no_data' | 'unavailable', english: boolean) {
  if (status === 'unavailable') return english ? 'The telemetry provider could not be reached. This is a monitoring outage, not a healthy value.' : '指标数据源无法访问。这表示监控中断，不代表服务正常。'
  return english ? 'No matching metric samples were found in the evaluation window.' : '评估窗口内没有找到符合条件的指标样本。'
}
function timelineColor(action: string) { return ['resolved', 'recovered'].includes(action) ? 'green' : action === 'opened' ? 'red' : 'blue' }
function actionTitle(action: ActionKind | undefined, english: boolean) {
  if (action === 'assign') return english ? 'Assign incident' : '指派告警事件'
  if (action === 'silence') return english ? 'Silence incident' : '静默告警事件'
  return english ? 'Resolve incident' : '恢复告警事件'
}

function alertAssigneeOptions(projectMembers: Array<{ user_id: string; email: string; role: string }> | undefined, organizationUsers: Array<{ id: string; email: string; role: string }> | undefined, current: string | undefined, english: boolean) {
  const candidates = new Map<string, { value: string; label: string }>()
  for (const member of projectMembers ?? []) candidates.set(member.user_id, { value: member.user_id, label: `${member.email} · ${enumLabel(member.role, english)}` })
  for (const member of organizationUsers ?? []) if (member.role === 'owner') candidates.set(member.id, { value: member.id, label: `${member.email} · ${enumLabel('owner', english)}` })
  if (current && !candidates.has(current)) candidates.set(current, { value: current, label: `${actorLabel(current, organizationUsers, undefined, english)} · ${english ? 'currently assigned' : '当前负责人'}` })
  return [...candidates.values()].sort((left, right) => left.label.localeCompare(right.label))
}
