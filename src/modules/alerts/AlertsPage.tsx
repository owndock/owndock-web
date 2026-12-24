import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Empty, Form, Input, InputNumber, Modal, Skeleton, Space, Switch, Table, Tabs, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { BadgeCheck, BellRing, ChevronLeft, ChevronRight, Pencil, Plus, Search, Webhook } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { ApiError } from '../../shared/api/errors'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { booleanLabel, enumLabel } from '../../shared/ui/enumLabel'
import { resourceOptions } from '../../shared/ui/resourceOptions'
import { deploymentQuery, applicationsQuery, environmentsQuery, projectsQuery, targetsQuery } from '../projects/queries'
import { serviceLevelObjectivesQuery } from '../slo/queries'
import { useProjectAccess } from '../projects/access'
import { createAlertNotificationChannel, createAlertRule, getAlertRule, updateAlertNotificationChannel, updateAlertRule, verifyAlertNotificationChannel } from './api'
import type { AlertIncident, AlertListQuery, AlertNotificationChannel, AlertNotificationChannelInput, AlertRule, AlertRuleInput } from './api'
import { alertScope, formatAlertValue } from './format'
import { alertChannelsQuery, alertIncidentsQuery, alertKeys, alertRulesQuery } from './queries'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import { MaintenanceWindowsPanel } from './MaintenanceWindowsPanel'
import { actorLabel } from '../governance/actorLabel'
import { usersQuery } from '../governance/queries'
import { useAuth } from '../identity/AuthContext'

type RuleForm = AlertRuleInput & { project_id: string }
type ChannelForm = Omit<AlertNotificationChannelInput, 'enabled'> & { project_id: string }

const metricOptions = [
  'cpu_usage', 'memory_usage', 'network_receive_bytes', 'network_transmit_bytes', 'disk_read_bytes', 'disk_write_bytes',
  'request_rate', 'error_rate', 'latency_p95', 'slo_burn_rate',
].map((value) => ({ value, label: value }))

const burnRatePresets = [
  { value: '5m|1h', short_window: '5m' as const, long_window: '1h' as const, threshold: 14.4 },
  { value: '30m|6h', short_window: '30m' as const, long_window: '6h' as const, threshold: 6 },
  { value: '2h|24h', short_window: '2h' as const, long_window: '24h' as const, threshold: 3 },
]

export function AlertsPage() {
  const { message } = App.useApp()
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('incidents')
  const [query, setQuery] = useState('')
  const [projectId, setProjectId] = useState<string>()
  const [status, setStatus] = useState<AlertListQuery['status']>()
  const [severity, setSeverity] = useState<AlertListQuery['severity']>()
  const [incidentCursor, setIncidentCursor] = useState<string>()
  const [incidentCursorHistory, setIncidentCursorHistory] = useState<string[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<AlertRule>()
  const [loadingRuleId, setLoadingRuleId] = useState<string>()
  const [channelOpen, setChannelOpen] = useState(false)
  const [form] = Form.useForm<RuleForm>()
  const [channelForm] = Form.useForm<ChannelForm>()
  const ruleProjectId = Form.useWatch('project_id', form) ?? ''
  const channelProjectId = Form.useWatch('project_id', channelForm) ?? ''
  const channelKind = Form.useWatch('kind', channelForm) ?? 'webhook'
  const selectedApplicationId = Form.useWatch('application_id', form)
  const selectedEnvironmentId = Form.useWatch('environment_id', form)
  const selectedRuntimeTargetId = Form.useWatch('runtime_target_id', form)
  const selectedMetric = Form.useWatch('metric', form)
  const selectedShortWindow = Form.useWatch('short_window', form)
  const selectedLongWindow = Form.useWatch('long_window', form)
  const projects = useQuery(projectsQuery())
  const organizationUsers = useQuery({ ...usersQuery(), enabled: user?.role === 'owner' })
  const projectNames = useMemo(() => new Map((projects.data ?? []).map((project) => [project.id, project.name])), [projects.data])
  const [params] = useSearchParams()
  const sourceProject = projects.data?.find(p => p.id === params.get('project_id'))?.id ?? ''
  const sourceDeployment = params.get('deployment_id') ?? ''
  const source = useQuery({ ...deploymentQuery(sourceProject, sourceDeployment), enabled: !!sourceProject && !!sourceDeployment, refetchInterval: false })
  const opened = useRef('')
  useEffect(() => {
    const item = source.data
    if (!item?.report?.reason || item.project_id !== sourceProject || opened.current === item.id) return
    const latency = item.report.reason === 'p95'
    const threshold = latency ? item.rollout?.p95_ms : (item.rollout?.error_bps ?? 0) / 10000
    if (!threshold) return
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      opened.current = item.id
      setProjectId(sourceProject)
      setCreateOpen(true)
      form.setFieldsValue({
        project_id: sourceProject, application_id: item.application_id, environment_id: item.environment_id, runtime_target_id: item.runtime_target_id,
        name: latency ? (english ? 'High service latency' : '服务延迟过高') : (english ? 'High service error rate' : '服务错误率过高'),
        metric: latency ? 'latency_p95' : 'error_rate', comparator: 'gt', threshold, for: '1m', severity: 'warning',
        description: english ? 'Service-wide alert based on the deployment threshold.' : '沿用发布阈值，监控整个服务。',
      })
    })
    return () => { cancelled = true }
  }, [source.data, sourceProject, form, english])
  const selectedProjectAccess = useProjectAccess(projectId ?? '')
  const ruleAccess = useProjectAccess(ruleProjectId)
  const channelAccess = useProjectAccess(channelProjectId)
  const ruleApplications = useQuery({ ...applicationsQuery(ruleProjectId), enabled: Boolean(ruleProjectId && createOpen) })
  const ruleEnvironments = useQuery({ ...environmentsQuery(ruleProjectId), enabled: Boolean(ruleProjectId && createOpen) })
  const ruleTargets = useQuery({ ...targetsQuery(ruleProjectId), enabled: Boolean(ruleProjectId && createOpen) })
  const ruleObjectives = useQuery({ ...serviceLevelObjectivesQuery(ruleProjectId), enabled: Boolean(ruleProjectId && createOpen && selectedMetric === 'slo_burn_rate') })
  const incidentParams = useMemo<AlertListQuery>(() => ({
    ...(projectId ? { project_id: projectId } : {}),
    ...(status ? { status } : {}),
    ...(severity ? { severity } : {}),
    ...(incidentCursor ? { cursor: incidentCursor } : {}),
    limit: 50,
  }), [incidentCursor, projectId, severity, status])
  const incidents = useQuery(alertIncidentsQuery(incidentParams))
  const rules = useQuery(alertRulesQuery(projectId ?? ''))
  const channels = useQuery(alertChannelsQuery(projectId ?? ''))
  const create = useMutation({
    mutationFn: (values: RuleForm) => createAlertRule(values.project_id, ruleInput(values)),
    async onSuccess(rule) {
      await queryClient.invalidateQueries({ queryKey: alertKeys.rules(rule.project_id) })
      setProjectId(rule.project_id)
      setIncidentCursor(undefined)
      setIncidentCursorHistory([])
      setTab('rules')
      setCreateOpen(false)
      form.resetFields()
      void message.success(english ? 'Alert rule created' : '告警规则已创建')
    },
  })
  const updateRule = useMutation({
    mutationFn: ({ rule, values }: { rule: AlertRule; values: RuleForm }) => {
      return updateAlertRule(values.project_id, rule.id, { ...ruleInput(values), expected_version: rule.version })
    },
    async onSuccess(rule) {
      await queryClient.invalidateQueries({ queryKey: alertKeys.rules(rule.project_id) })
      setCreateOpen(false)
      setEditingRule(undefined)
      form.resetFields()
      void message.success(english ? 'Alert rule updated' : '告警规则已更新')
    },
    onError(error) { void message.error(error.message) },
  })
  const createChannel = useMutation({
    mutationFn: ({ project_id, ...body }: ChannelForm) => createAlertNotificationChannel(project_id, { ...body, enabled: false }),
    async onSuccess(channel) {
      await queryClient.invalidateQueries({ queryKey: alertKeys.channels(channel.project_id) })
      setProjectId(channel.project_id)
      setIncidentCursor(undefined)
      setIncidentCursorHistory([])
      setTab('channels')
      setChannelOpen(false)
      channelForm.resetFields()
      void message.success(channel.kind === 'slack'
        ? (english ? 'Slack channel created; send a test message before enabling delivery' : 'Slack 渠道已创建，请先发送测试消息再启用投递')
        : channel.kind === 'email'
          ? (english ? 'Email channel created; send a test email before enabling delivery' : '邮件渠道已创建，请先发送测试邮件再启用投递')
          : channel.kind === 'pagerduty'
            ? (english ? 'PagerDuty channel created; send a test incident before enabling delivery' : 'PagerDuty 渠道已创建，请先发送测试事件再启用投递')
            : channel.kind === 'teams'
              ? (english ? 'Microsoft Teams channel created; send a test card before enabling delivery' : 'Microsoft Teams 渠道已创建，请先发送测试卡片再启用投递')
              : (english ? 'Notification channel created; verify its Endpoint before enabling delivery' : '通知渠道已创建，请先验证 Endpoint 再启用投递'))
    },
  })
  const toggleChannel = useMutation({
    mutationFn: ({ id, project_id, name, kind, enabled, events, version }: Pick<AlertNotificationChannel, 'id' | 'project_id' | 'name' | 'kind' | 'enabled' | 'events' | 'version'>) =>
      updateAlertNotificationChannel(project_id, id, { name, kind, enabled, events, clear_signing_secret: false, expected_version: version }),
    async onSuccess(channel) {
      await queryClient.invalidateQueries({ queryKey: alertKeys.channels(channel.project_id) })
      void message.success(channel.enabled ? (english ? 'Channel enabled' : '渠道已启用') : (english ? 'Channel disabled' : '渠道已停用'))
    },
  })
  const verifyChannel = useMutation({
    mutationFn: ({ id, project_id, version }: { id: string; project_id: string; version: number }) =>
      verifyAlertNotificationChannel(project_id, id, { expected_version: version }),
    async onSuccess(channel) {
      await queryClient.invalidateQueries({ queryKey: alertKeys.channels(channel.project_id) })
      void message.success(channel.kind === 'slack'
        ? (english ? 'Slack test message delivered' : 'Slack 测试消息已送达')
        : channel.kind === 'email'
          ? (english ? 'Test email accepted by the mail server' : '邮件服务器已接收测试邮件')
          : channel.kind === 'pagerduty'
            ? (english ? 'PagerDuty accepted and resolved the test incident' : 'PagerDuty 已接收并恢复测试事件')
            : channel.kind === 'teams'
              ? (english ? 'Microsoft Teams accepted the test card' : 'Microsoft Teams 已接收测试卡片')
              : (english ? 'Endpoint ownership verified' : 'Endpoint 所有权验证成功'))
    },
    onError(error) { void message.error(error.message) },
  })
  const visibleIncidents = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (incidents.data?.items ?? []).filter((item) => !needle ||
      `${item.rule_name} ${projectNames.get(item.project_id) ?? item.project_id} ${alertScope(item, english)} ${item.assignee_id ? actorLabel(item.assignee_id, organizationUsers.data, user, english) : ''}`.toLowerCase().includes(needle))
  }, [english, incidents.data?.items, organizationUsers.data, projectNames, query, user])
  const counts = useMemo(() => ({
    critical: visibleIncidents.filter((item) => item.severity === 'critical' && item.status !== 'resolved').length,
    warning: visibleIncidents.filter((item) => item.severity === 'warning' && item.status !== 'resolved').length,
    acknowledged: visibleIncidents.filter((item) => item.status === 'acknowledged').length,
    silenced: visibleIncidents.filter((item) => item.status === 'silenced').length,
  }), [visibleIncidents])

  const openCreate = () => {
    setEditingRule(undefined)
    form.resetFields()
    if (projectId) form.setFieldValue('project_id', projectId)
    setCreateOpen(true)
  }

  const openChannel = () => {
    channelForm.resetFields()
    if (projectId) channelForm.setFieldValue('project_id', projectId)
    setChannelOpen(true)
  }

  const resetIncidentPage = () => {
    setIncidentCursor(undefined)
    setIncidentCursorHistory([])
  }

  const changeProject = (value: string | undefined) => {
    setProjectId(value)
    resetIncidentPage()
  }

  const changeStatus = (value: AlertListQuery['status'] | undefined) => {
    setStatus(value)
    resetIncidentPage()
  }

  const changeSeverity = (value: AlertListQuery['severity'] | undefined) => {
    setSeverity(value)
    resetIncidentPage()
  }

  const nextIncidentPage = () => {
    const next = incidents.data?.next_cursor
    if (!next) return
    setIncidentCursorHistory((current) => [...current, incidentCursor ?? ''])
    setIncidentCursor(next)
  }

  const previousIncidentPage = () => {
    const previous = incidentCursorHistory.at(-1)
    if (previous === undefined) return
    setIncidentCursor(previous || undefined)
    setIncidentCursorHistory((current) => current.slice(0, -1))
  }

  const openEdit = async (rule: AlertRule) => {
    setLoadingRuleId(rule.id)
    try {
      const latest = await getAlertRule(rule.project_id, rule.id)
      setEditingRule(latest)
      form.resetFields()
      form.setFieldsValue({ project_id: latest.project_id, name: latest.name, enabled: latest.enabled, severity: latest.severity,
        metric: latest.metric, comparator: latest.comparator, threshold: latest.threshold, for: latest.for,
        no_data_state: latest.no_data_state,
        ...(latest.description ? { description: latest.description } : {}), ...(latest.runbook_url ? { runbook_url: latest.runbook_url } : {}),
        ...(latest.metric === 'slo_burn_rate' ? {
          ...(latest.slo_id ? { slo_id: latest.slo_id } : {}), ...(latest.short_window ? { short_window: latest.short_window } : {}), ...(latest.long_window ? { long_window: latest.long_window } : {}),
        } : {
          ...(latest.application_id ? { application_id: latest.application_id } : {}), ...(latest.environment_id ? { environment_id: latest.environment_id } : {}),
          ...(latest.release_id ? { release_id: latest.release_id } : {}), ...(latest.runtime_target_id ? { runtime_target_id: latest.runtime_target_id } : {}), ...(latest.instance_id ? { instance_id: latest.instance_id } : {}),
        }) })
      setCreateOpen(true)
    } catch (error) {
      void message.error(error instanceof Error ? error.message : (english ? 'Could not load the alert rule.' : '无法读取告警规则。'))
    } finally {
      setLoadingRuleId(undefined)
    }
  }

  return <div className="page-stack alerts-page">
    <header className="page-heading alerts-heading">
      <div><div className="demo-kicker"><span>{english ? 'Incidents' : '告警事件'}</span>{english ? 'Action required' : '待处理信号'}</div><Typography.Title>{t('nav.alerts')}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'View and handle alerts in one place.' : '集中查看和处理告警。'}</Typography.Paragraph></div>
      <Space><Button icon={<Webhook size={15} />} disabled={projects.isPending || !projects.data?.length} onClick={openChannel}>{english ? 'Add notification channel' : '添加通知渠道'}</Button><Button type="primary" icon={<Plus size={15} />} disabled={projects.isPending || !projects.data?.length} onClick={openCreate}>{english ? 'Create alert rule' : '创建告警规则'}</Button></Space>
    </header>
    <DataSourceNotice kind="live" />

    <section className="alert-summary"><div className="critical"><small>{english ? 'Critical' : '严重'}</small><strong>{counts.critical}</strong><span>{english ? 'Active in this page' : '本页活跃事件'}</span></div><div><small>{english ? 'Warning' : '警告'}</small><strong>{counts.warning}</strong><span>{english ? 'Active in this page' : '本页活跃事件'}</span></div><div><small>{english ? 'Acknowledged' : '已确认'}</small><strong>{counts.acknowledged}</strong><span>{english ? 'Being handled' : '正在处理中'}</span></div><div><small>{english ? 'Silenced' : '已静默'}</small><strong>{counts.silenced}</strong><span>{english ? 'Time-bounded suppressions' : '限时静默'}</span></div></section>

    <Card className="control-card alert-table-card">
      <Tabs activeKey={tab} onChange={setTab} items={[
        { key: 'incidents', label: english ? 'Incidents' : '告警事件', children: <>
          <div className="demo-toolbar"><Input allowClear value={query} onChange={(event) => setQuery(event.target.value)} prefix={<Search size={15} />} placeholder={english ? 'Search current incident page' : '搜索当前事件页'} /><ProjectSelect value={projectId} projects={projects.data ?? []} english={english} onChange={changeProject} /><Select virtual={false} allowClear value={status} onChange={changeStatus} placeholder={english ? 'All statuses' : '全部状态'} options={['open', 'acknowledged', 'silenced', 'resolved'].map((value) => ({ value, label: enumLabel(value, english) }))} /><Select virtual={false} allowClear value={severity} onChange={changeSeverity} placeholder={english ? 'All severities' : '全部级别'} options={['critical', 'warning'].map((value) => ({ value, label: enumLabel(value, english) }))} /></div>
          {incidents.isPending ? <Skeleton active /> : incidents.isError ? <Alert type="error" showIcon title={incidents.error.message} action={<Button onClick={() => void incidents.refetch()}>{english ? 'Retry' : '重试'}</Button>} /> : visibleIncidents.length === 0 ? <Empty description={english ? 'No incidents match these filters.' : '没有符合筛选条件的告警事件。'} /> : <Table rowKey="id" dataSource={visibleIncidents} pagination={false} scroll={{ x: 1040 }} onRow={(row) => ({ onClick: () => void navigate(`/alerts/${row.id}`) })} columns={[
            { title: english ? 'Severity' : '级别', dataIndex: 'severity', width: 110, render: (value: string) => <Tag color={value === 'critical' ? 'error' : 'warning'}>{enumLabel(value, english)}</Tag> },
            { title: english ? 'Rule / evidence' : '规则 / 证据', dataIndex: 'rule_name', render: (_value: string, row) => <span className="alert-name"><strong>{row.rule_name}</strong><small>{incidentEvidenceSummary(row, english)}</small></span> },
            { title: english ? 'Affected scope' : '影响范围', render: (_, row) => alertScope(row, english) },
            { title: english ? 'Project' : '项目', dataIndex: 'project_id', render: (value: string) => projectNames.get(value) ?? (english ? 'Unavailable project' : '项目不可用') },
            { title: english ? 'Assignee' : '负责人', dataIndex: 'assignee_id', render: (value?: string) => value ? actorLabel(value, organizationUsers.data, user, english) : (english ? 'Unassigned' : '未指派') },
            { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => <Tag color={statusColor(value)}>{enumLabel(value, english)}</Tag> },
            { title: english ? 'Updated' : '更新时间', dataIndex: 'updated_at', render: (value: string) => formatAppDateTime(value) },
          ]} />}
          {(incidentCursorHistory.length > 0 || incidents.data?.next_cursor) ? <div className="incident-pagination">
            <Typography.Text type="secondary">{english ? `Page ${incidentCursorHistory.length + 1}` : `第 ${incidentCursorHistory.length + 1} 页`}</Typography.Text>
            <Space>
              <Button icon={<ChevronLeft size={14} />} disabled={incidentCursorHistory.length === 0} onClick={previousIncidentPage}>{english ? 'Previous' : '上一页'}</Button>
              <Button icon={<ChevronRight size={14} />} iconPlacement="end" disabled={!incidents.data?.next_cursor} onClick={nextIncidentPage}>{english ? 'Next' : '下一页'}</Button>
            </Space>
          </div> : null}
        </> },
        { key: 'rules', label: english ? 'Rules' : '告警规则', children: <>
          <Space className="demo-toolbar"><ProjectSelect value={projectId} projects={projects.data ?? []} english={english} onChange={changeProject} /></Space>
          {!projectId ? <Empty description={english ? 'Select a Project to inspect its rules.' : '选择一个项目以查看规则。'} /> : rules.isPending ? <Skeleton active /> : rules.isError ? <Alert type="error" showIcon title={rules.error.message} /> : <Table rowKey="id" dataSource={rules.data} pagination={false} scroll={{ x: 900 }} columns={[
            { title: english ? 'Rule' : '规则', dataIndex: 'name', render: (value: string, row) => <span className="alert-name"><strong>{value}</strong><small>{row.description || row.id}</small></span> },
            { title: english ? 'Enabled' : '启用', dataIndex: 'enabled', render: (value: boolean) => <Tag color={value ? 'success' : 'default'}>{booleanLabel(value, english)}</Tag> },
            { title: english ? 'Severity' : '级别', dataIndex: 'severity', render: (value: string) => <Tag color={value === 'critical' ? 'error' : 'warning'}>{enumLabel(value, english)}</Tag> },
            { title: english ? 'Condition' : '条件', render: (_, row) => row.metric === 'slo_burn_rate'
              ? `${english ? 'Budget burn' : '预算消耗'} ≥ ${formatAlertValue(row.metric, row.threshold)} · ${row.short_window} + ${row.long_window}`
              : `${row.metric} ${row.comparator} ${formatAlertValue(row.metric, row.threshold)} / ${row.for}` },
            { title: english ? 'Missing data' : '数据缺失', dataIndex: 'no_data_state', render: (value: string) => <Tag color={value === 'alerting' ? 'warning' : 'default'}>{value === 'alerting' ? (english ? 'Open incident' : '打开告警') : (english ? 'Keep state' : '保持状态')}</Tag> },
            { title: english ? 'Scope' : '范围', render: (_, row) => alertScope(row, english) },
            { title: english ? 'Version' : '版本', dataIndex: 'version', render: (value: number) => `v${value}` },
            { title: '', width: 96, render: (_, row) => <Button size="small" icon={<Pencil size={13} />} disabled={!selectedProjectAccess.canMaintain} loading={loadingRuleId === row.id} onClick={() => void openEdit(row)}>{english ? 'Edit' : '编辑'}</Button> },
          ]} />}
        </> },
        { key: 'maintenance', label: english ? 'Maintenance' : '维护窗口', children: <MaintenanceWindowsPanel
          {...(projectId ? { projectId } : {})}
          projects={projects.data ?? []}
          english={english}
          active={tab === 'maintenance'}
          onProjectChange={changeProject}
        /> },
        { key: 'channels', label: english ? 'Notifications' : '通知渠道', children: <>
          <Space className="demo-toolbar"><ProjectSelect value={projectId} projects={projects.data ?? []} english={english} onChange={changeProject} /><Typography.Text type="secondary">{english ? 'Webhook, Slack, email, PagerDuty, or Microsoft Teams · tested before enablement · up to 8 attempts · 90-day evidence' : 'Webhook、Slack、邮件、PagerDuty 或 Microsoft Teams · 测试后启用 · 最多重试 8 次 · 证据保留 90 天'}</Typography.Text></Space>
          {!projectId ? <Empty description={english ? 'Select a Project to inspect its notification channels.' : '选择一个项目以查看通知渠道。'} /> : channels.isPending ? <Skeleton active /> : channels.isError ? <Alert type="error" showIcon title={channels.error.message} /> : channels.data.length === 0 ? <Empty description={english ? 'No notification channels are configured.' : '尚未配置通知渠道。'} /> : <Table rowKey="id" dataSource={channels.data} pagination={false} scroll={{ x: 1120 }} columns={[
            { title: english ? 'Channel' : '渠道', dataIndex: 'name', render: (value: string, row) => <span className="alert-name"><strong>{value}</strong><small>{row.id}</small></span> },
            { title: english ? 'Type' : '类型', dataIndex: 'kind', render: (value: string) => <Tag>{enumLabel(value, english)}</Tag> },
            { title: english ? 'Events' : '事件', dataIndex: 'events', render: (values: string[]) => <Space size={4}>{values.map((value) => <Tag key={value}>{enumLabel(value, english)}</Tag>)}</Space> },
            { title: english ? 'Secrets' : '密钥', render: (_, row) => <Space size={4}><Tag color={row.endpoint_configured ? 'success' : 'error'}>{row.kind === 'slack' ? 'Slack URL' : row.kind === 'email' ? (english ? 'recipient' : '收件人') : row.kind === 'pagerduty' ? (english ? 'routing key' : '路由密钥') : row.kind === 'teams' ? 'Teams Workflow URL' : 'endpoint'}</Tag>{row.kind === 'webhook' ? <Tag color={row.signing_secret_configured ? 'success' : 'default'}>HMAC</Tag> : null}</Space> },
            { title: english ? 'Verification' : '验证', render: (_, row) => row.verified ? <span className="alert-name"><Tag color="success" icon={<BadgeCheck size={12} />}>{english ? 'verified' : '已验证'}</Tag><small>{row.verified_at ? formatAppDateTime(row.verified_at) : ''}</small></span> : <Tag color="warning">{english ? 'verification required' : '待验证'}</Tag> },
            { title: english ? 'Version' : '版本', dataIndex: 'version', render: (value: number) => `v${value}` },
            { title: english ? 'Enabled' : '启用', dataIndex: 'enabled', render: (value: boolean, row) => <Switch checked={value} disabled={!selectedProjectAccess.canMaintain || (!row.verified && !value)} loading={toggleChannel.isPending && toggleChannel.variables?.id === row.id} onChange={(enabled) => toggleChannel.mutate({ ...row, enabled })} /> },
            { title: '', width: 128, render: (_, row) => <Button size="small" icon={<BadgeCheck size={13} />} disabled={!selectedProjectAccess.canMaintain} loading={verifyChannel.isPending && verifyChannel.variables?.id === row.id} onClick={() => verifyChannel.mutate(row)}>{row.kind !== 'webhook' ? (row.verified ? (english ? 'Retest' : '重新测试') : (english ? 'Send test' : '发送测试')) : (row.verified ? (english ? 'Reverify' : '重新验证') : (english ? 'Verify' : '验证'))}</Button> },
          ]} />}
          {toggleChannel.error instanceof ApiError ? <Alert type="error" showIcon title={toggleChannel.error.message} /> : null}
          {verifyChannel.error instanceof ApiError ? <Alert type="error" showIcon title={verifyChannel.error.message} /> : null}
        </> },
      ]} />
    </Card>

    <Modal title={editingRule ? (english ? 'Edit alert rule' : '编辑告警规则') : (english ? 'Create alert rule' : '创建告警规则')} open={createOpen} footer={null} destroyOnHidden onCancel={() => { setCreateOpen(false); setEditingRule(undefined); create.reset(); updateRule.reset(); form.resetFields() }}>
      <Form form={form} layout="vertical" initialValues={{ enabled: true, severity: 'warning', comparator: 'gte', for: '5m', metric: 'cpu_usage', no_data_state: 'alerting' }} onFinish={(values) => editingRule ? updateRule.mutate({ rule: editingRule, values }) : create.mutate(values)}>
        {create.error instanceof ApiError ? <Alert type="error" showIcon title={create.error.message} /> : null}
        {updateRule.error instanceof ApiError ? <Alert type="error" showIcon title={updateRule.error.message} /> : null}
        <Form.Item name="project_id" label={english ? 'Project' : '项目'} rules={[{ required: true }]}><ProjectSelect projects={projects.data ?? []} english={english} onChange={() => form.resetFields(['application_id', 'environment_id', 'runtime_target_id', 'slo_id'])} {...(editingRule ? { disabled: true } : {})} /></Form.Item>
        <Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, max: 120 }]}><Input autoFocus /></Form.Item>
        <Form.Item name="description" label={english ? 'Description' : '说明'} rules={[{ max: 1000 }]}><Input.TextArea rows={2} /></Form.Item>
        <Space align="start" wrap>
          <Form.Item name="severity" label={english ? 'Severity' : '级别'} rules={[{ required: true }]}><Select style={{ width: 130 }} options={[{ value: 'critical', label: english ? 'Critical' : '严重' }, { value: 'warning', label: english ? 'Warning' : '警告' }]} /></Form.Item>
          <Form.Item name="metric" label={english ? 'Metric' : '指标'} rules={[{ required: true }]}><Select style={{ width: 220 }} options={metricOptions.map((option) => ({ ...option, label: option.value === 'slo_burn_rate' ? (english ? 'SLO budget burn rate' : 'SLO 预算消耗速率') : option.label }))} onChange={(value) => {
            if (value === 'slo_burn_rate') {
              form.resetFields(['application_id', 'environment_id', 'release_id', 'runtime_target_id', 'instance_id'])
              form.setFieldsValue({ comparator: 'gte', for: '1m', threshold: 14.4, short_window: '5m', long_window: '1h' })
            } else form.resetFields(['slo_id', 'short_window', 'long_window'])
          }} /></Form.Item>
          {selectedMetric !== 'slo_burn_rate' ? <Form.Item name="comparator" label={english ? 'Compare' : '比较'} rules={[{ required: true }]}><Select style={{ width: 100 }} options={['gt', 'gte', 'lt', 'lte'].map((value) => ({ value, label: value }))} /></Form.Item> : null}
        </Space>
        {selectedMetric === 'slo_burn_rate' ? <>
          <Alert type="info" showIcon title={english ? 'Both windows must exceed the threshold before an incident opens.' : '短窗口和长窗口必须同时超过阈值，才会打开告警事件。'} />
          <Form.Item name="slo_id" label={english ? 'Service objective' : '服务目标'} rules={[{ required: true }]}><Select remote={{ kind: 'objectives', project: ruleProjectId }} loading={ruleObjectives.isPending} placeholder={english ? 'Select a service objective' : '选择服务目标'} options={(ruleObjectives.data ?? []).map((item) => ({ value: item.id, disabled: !item.enabled, label: `${item.name} · ${item.indicator === 'latency' ? (english ? `${item.latency_threshold_ms}ms latency` : `${item.latency_threshold_ms}ms 延迟`) : (english ? 'availability' : '可用性')} · ${item.objective_percent}% · ${item.window}${item.enabled ? '' : (english ? ' · disabled' : ' · 已停用')}` }))} /></Form.Item>
          <Space align="start" wrap>
            <Form.Item label={english ? 'Detection speed' : '检测速度'} required><Select style={{ width: 270 }} value={`${selectedShortWindow ?? ''}|${selectedLongWindow ?? ''}`} options={burnRatePresets.map((preset) => ({ value: preset.value, label: burnPresetLabel(preset, english) }))} onChange={(value) => {
              const preset = burnRatePresets.find((item) => item.value === value)
              if (preset) form.setFieldsValue({ short_window: preset.short_window, long_window: preset.long_window, threshold: preset.threshold })
            }} /></Form.Item>
            <Form.Item name="threshold" label={english ? 'Burn-rate threshold (×)' : '消耗速率阈值（倍）'} rules={[{ required: true }]}><InputNumber min={1} step={0.1} /></Form.Item>
            <Form.Item name="enabled" label={english ? 'Enabled' : '启用'} valuePropName="checked"><Switch /></Form.Item>
          </Space>
          <Form.Item name="short_window" hidden><Input /></Form.Item><Form.Item name="long_window" hidden><Input /></Form.Item><Form.Item name="comparator" hidden><Input /></Form.Item><Form.Item name="for" hidden><Input /></Form.Item>
        </> : <>
          <Space align="start"><Form.Item name="threshold" label={selectedMetric === 'error_rate' ? (english ? 'Error ratio (0.05 = 5%)' : '错误率（0.05 表示 5%）') : selectedMetric === 'latency_p95' ? 'P95 (ms)' : english ? 'Threshold' : '阈值'} rules={[{ required: true }]}><InputNumber min={0} /></Form.Item><Form.Item name="for" label={english ? 'Sustained for' : '持续时间'} rules={[{ required: true, pattern: /^(?:[1-9]\d*)(?:s|m|h)$/ }]}><Input placeholder="5m" /></Form.Item><Form.Item name="enabled" label={english ? 'Enabled' : '启用'} valuePropName="checked"><Switch /></Form.Item></Space>
        </>}
        {selectedMetric === 'slo_burn_rate' && ruleObjectives.isError ? <Alert type="warning" showIcon title={english ? 'Service objectives could not be loaded.' : '服务目标加载失败。'} /> : null}
        <Form.Item name="no_data_state" label={english ? 'When metric data is missing' : '指标数据缺失时'} extra={english ? 'Open incident is recommended so a telemetry outage cannot look healthy. Keep state preserves the current incident and creates nothing new.' : '建议打开告警，避免监控中断被误认为正常；“保持状态”不会新建事件，也不会恢复现有事件。'} rules={[{ required: true }]}><Select options={[{ value: 'alerting', label: english ? 'Open a missing-data incident (recommended)' : '打开数据缺失告警（推荐）' }, { value: 'keep_state', label: english ? 'Keep the current incident state' : '保持当前事件状态' }]} /></Form.Item>
        {selectedMetric !== 'slo_burn_rate' && (ruleApplications.isError || ruleEnvironments.isError || ruleTargets.isError) ? <Alert type="warning" showIcon title={english ? 'Some authorized scope options could not be loaded.' : '部分授权作用域选项加载失败。'} /> : null}
        {ruleProjectId && !ruleAccess.isPending && !ruleAccess.canMaintain ? <Alert type="warning" showIcon title={english ? 'Project Maintainer permission is required to manage alert rules.' : '管理告警规则需要项目维护者权限。'} /> : null}
        {selectedMetric !== 'slo_burn_rate' ? <>
          <Form.Item name="application_id" label={english ? 'Application scope' : '应用作用域'}><Select allowClear remote={{ kind: 'applications', project: ruleProjectId }} loading={ruleApplications.isPending && Boolean(ruleProjectId)} disabled={!ruleProjectId} placeholder={english ? 'All Applications' : '全部应用'} onChange={() => form.resetFields(['environment_id'])} options={resourceOptions(ruleApplications.data, selectedApplicationId, (item) => item.name, english)} /></Form.Item>
          <Form.Item name="environment_id" label={english ? 'Environment scope' : '环境作用域'}><Select allowClear remote={{ kind: 'environments', project: ruleProjectId, application: selectedApplicationId }} loading={ruleEnvironments.isPending && Boolean(ruleProjectId)} disabled={!selectedApplicationId} placeholder={english ? 'All Environments' : '全部环境'} options={resourceOptions(ruleEnvironments.data?.filter(e => e.application_id === selectedApplicationId), selectedEnvironmentId, (item) => `${item.name} · ${enumLabel(item.stage, english)}`, english)} /></Form.Item>
          <Form.Item name="runtime_target_id" label={english ? 'Runtime Target scope' : '运行目标作用域'}><Select allowClear remote={{ kind: 'targets', project: ruleProjectId }} loading={ruleTargets.isPending && Boolean(ruleProjectId)} disabled={!ruleProjectId} placeholder={english ? 'All Runtime Targets' : '全部运行目标'} options={resourceOptions(ruleTargets.data, selectedRuntimeTargetId, (item) => `${item.name} · ${enumLabel(item.status, english)}`, english)} /></Form.Item>
        </> : null}
        <Form.Item name="runbook_url" label={english ? 'Runbook URL' : '处置手册地址'} rules={[{ type: 'url' }]}><Input /></Form.Item>
        <Space className="modal-actions"><Button onClick={() => { setCreateOpen(false); setEditingRule(undefined) }}>{english ? 'Cancel' : '取消'}</Button><Button type="primary" htmlType="submit" disabled={!ruleProjectId || ruleAccess.isPending || !ruleAccess.canMaintain} loading={create.isPending || updateRule.isPending} icon={<BellRing size={15} />}>{editingRule ? (english ? 'Save rule' : '保存规则') : (english ? 'Create rule' : '创建规则')}</Button></Space>
      </Form>
    </Modal>

    <Modal title={english ? 'Add notification channel' : '添加通知渠道'} open={channelOpen} footer={null} destroyOnHidden onCancel={() => { setChannelOpen(false); createChannel.reset(); channelForm.resetFields() }}>
      <Form form={channelForm} layout="vertical" initialValues={{ kind: 'webhook', events: ['opened', 'recovered'] }} onFinish={(values) => createChannel.mutate(values)}>
        {createChannel.error instanceof ApiError ? <Alert type="error" showIcon title={createChannel.error.message} /> : null}
        <Form.Item name="project_id" label={english ? 'Project' : '项目'} rules={[{ required: true }]}><ProjectSelect projects={projects.data ?? []} english={english} /></Form.Item>
        {channelProjectId && !channelAccess.isPending && !channelAccess.canMaintain ? <Alert type="warning" showIcon title={english ? 'Project Maintainer permission is required to manage notification channels.' : '管理通知渠道需要项目维护者权限。'} /> : null}
        <Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, max: 120 }]}><Input autoFocus placeholder={english ? 'Primary incident notifications' : '主要告警通知'} /></Form.Item>
        <Form.Item name="kind" label={english ? 'Type' : '类型'} rules={[{ required: true }]}><Select onChange={(value) => {
          if (value !== 'webhook') channelForm.setFieldValue('signing_secret_ref', undefined)
        }} options={[{ value: 'webhook', label: english ? 'Signed Webhook' : '签名 Webhook' }, { value: 'slack', label: 'Slack Incoming Webhook' }, { value: 'email', label: english ? 'Email (SMTP)' : '邮件（SMTP）' }, { value: 'pagerduty', label: 'PagerDuty Events API v2' }, { value: 'teams', label: 'Microsoft Teams Workflows Webhook' }, { value: 'feishu', label: english ? 'Feishu' : '飞书' }, { value: 'dingtalk', label: english ? 'DingTalk' : '钉钉' }, { value: 'wecom', label: english ? 'WeCom' : '企业微信' }]} /></Form.Item>
        <Form.Item name="events" label={english ? 'Events' : '事件'} rules={[{ required: true }]}><Select mode="multiple" options={[{ value: 'opened', label: english ? 'opened' : '已打开' }, { value: 'recovered', label: english ? 'recovered' : '已恢复' }]} /></Form.Item>
        <Form.Item name="endpoint_ref" label={channelKind === 'slack' ? (english ? 'Slack URL secret reference' : 'Slack URL 密钥引用') : channelKind === 'email' ? (english ? 'Recipient secret reference' : '收件人密钥引用') : channelKind === 'pagerduty' ? (english ? 'PagerDuty routing key secret reference' : 'PagerDuty 路由密钥引用') : channelKind === 'teams' ? (english ? 'Teams Workflow URL secret reference' : 'Teams Workflow URL 密钥引用') : (english ? 'Endpoint secret reference' : 'Endpoint 密钥引用')} extra={channelKind === 'slack'
          ? (english ? 'Set OWNDOCK_ALERT_<ALIAS>_ENDPOINT to an official hooks.slack.com Incoming Webhook URL.' : '将 OWNDOCK_ALERT_<ALIAS>_ENDPOINT 设置为 hooks.slack.com 官方 Incoming Webhook URL。')
          : channelKind === 'email'
            ? (english ? 'Set OWNDOCK_ALERT_<ALIAS>_ENDPOINT to one recipient email address. The administrator must also configure the TLS SMTP relay.' : '将 OWNDOCK_ALERT_<ALIAS>_ENDPOINT 设置为一个收件邮箱；管理员还需配置 TLS SMTP 服务。')
            : channelKind === 'pagerduty'
              ? (english ? 'Set OWNDOCK_ALERT_<ALIAS>_ENDPOINT to the 32-character PagerDuty Events API v2 routing key.' : '将 OWNDOCK_ALERT_<ALIAS>_ENDPOINT 设置为 32 位 PagerDuty Events API v2 路由密钥。')
              : channelKind === 'teams'
                ? (english ? 'Set OWNDOCK_ALERT_<ALIAS>_ENDPOINT to the URL generated by a Microsoft Teams Workflow webhook.' : '将 OWNDOCK_ALERT_<ALIAS>_ENDPOINT 设置为 Microsoft Teams Workflow 生成的 Webhook URL。')
                : (english ? 'Set OWNDOCK_ALERT_<ALIAS>_ENDPOINT on the Server. Only public HTTPS domain targets are allowed.' : '在 Server 设置 OWNDOCK_ALERT_<ALIAS>_ENDPOINT；仅允许公网 HTTPS 域名。')} rules={[{ required: true, pattern: /^secret:\/\/[a-z0-9][a-z0-9-]{0,62}$/ }]}><Input placeholder={channelKind === 'slack' ? 'secret://slack' : channelKind === 'email' ? 'secret://ops-email' : channelKind === 'pagerduty' ? 'secret://pagerduty' : channelKind === 'teams' ? 'secret://teams' : 'secret://primary'} /></Form.Item>
        {channelKind === 'webhook' ? <Form.Item name="signing_secret_ref" label={english ? 'HMAC secret reference (optional)' : 'HMAC 密钥引用（可选）'} extra={english ? 'Resolves from OWNDOCK_ALERT_<ALIAS>_SIGNING_SECRET; it may use the same alias as the endpoint.' : '从 OWNDOCK_ALERT_<ALIAS>_SIGNING_SECRET 解析，可与 Endpoint 使用相同别名。'} rules={[{ pattern: /^secret:\/\/[a-z0-9][a-z0-9-]{0,62}$/ }]}><Input placeholder="secret://primary" /></Form.Item> : null}
        <Alert type="info" showIcon title={channelKind === 'slack'
          ? (english ? 'The channel starts disabled. Sending a test posts one visible message to Slack; enable delivery after it arrives.' : '渠道创建后默认停用。发送测试会在 Slack 中产生一条可见消息；收到后再启用投递。')
          : channelKind === 'email'
            ? (english ? 'The channel starts disabled. Send a visible test email, confirm it arrived, and then enable delivery.' : '渠道创建后默认停用。请发送测试邮件，确认收到后再启用投递。')
            : channelKind === 'pagerduty'
              ? (english ? 'The channel starts disabled. Testing creates a visible PagerDuty incident and immediately resolves it; confirm it appears before enabling delivery.' : '渠道创建后默认停用。测试会创建一条可见的 PagerDuty 事件并立即恢复；确认可见后再启用投递。')
              : channelKind === 'teams'
                ? (english ? 'The channel starts disabled. Sending a test posts one visible Adaptive Card to Microsoft Teams; enable delivery after it arrives.' : '渠道创建后默认停用。发送测试会在 Microsoft Teams 中产生一张可见卡片；收到后再启用投递。')
                : ['feishu', 'dingtalk', 'wecom'].includes(channelKind)
                  ? (english ? 'Testing sends a visible text to the group. Use a webhook without extra signing and allow the OwnDock keyword.' : '测试会向群内发送消息。使用无需额外签名的机器人，关键词请放行 OwnDock。')
                  : (english ? 'The channel is created disabled. Verify Endpoint ownership from the channel list before enabling delivery.' : '渠道将以停用状态创建；请先在渠道列表验证 Endpoint 所有权，再启用投递。')} />
        <Space className="modal-actions"><Button onClick={() => setChannelOpen(false)}>{english ? 'Cancel' : '取消'}</Button><Button type="primary" htmlType="submit" disabled={!channelProjectId || channelAccess.isPending || !channelAccess.canMaintain} loading={createChannel.isPending} icon={<Webhook size={15} />}>{english ? 'Create channel' : '创建渠道'}</Button></Space>
      </Form>
    </Modal>
  </div>
}

function ruleInput(values: RuleForm): AlertRuleInput {
  const base: AlertRuleInput = {
    name: values.name,
    enabled: values.enabled,
    severity: values.severity,
    metric: values.metric,
    comparator: values.metric === 'slo_burn_rate' ? 'gte' : values.comparator,
    threshold: values.threshold,
    for: values.metric === 'slo_burn_rate' ? '1m' : values.for,
    no_data_state: values.no_data_state ?? 'alerting',
    ...(values.description ? { description: values.description } : {}),
    ...(values.runbook_url ? { runbook_url: values.runbook_url } : {}),
  }
  if (values.metric === 'slo_burn_rate') return {
    ...base,
    ...(values.slo_id ? { slo_id: values.slo_id } : {}),
    ...(values.short_window ? { short_window: values.short_window } : {}),
    ...(values.long_window ? { long_window: values.long_window } : {}),
  }
  return {
    ...base,
    ...(values.application_id ? { application_id: values.application_id } : {}),
    ...(values.environment_id ? { environment_id: values.environment_id } : {}),
    ...(values.release_id ? { release_id: values.release_id } : {}),
    ...(values.runtime_target_id ? { runtime_target_id: values.runtime_target_id } : {}),
    ...(values.instance_id ? { instance_id: values.instance_id } : {}),
  }
}

function incidentEvidenceSummary(item: AlertIncident, english: boolean) {
  if (item.evidence.data_status === 'unavailable') return english ? `${item.evidence.metric}: telemetry provider unavailable` : `${item.evidence.metric}：指标数据源不可用`
  if (item.evidence.data_status === 'no_data') return english ? `${item.evidence.metric}: no data in the evaluation window` : `${item.evidence.metric}：评估窗口内没有数据`
  return `${item.evidence.metric}: ${formatAlertValue(item.evidence.metric, item.evidence.observed ?? 0)} · ${english ? 'threshold' : '阈值'} ${formatAlertValue(item.evidence.metric, item.evidence.threshold)}`
}

function burnPresetLabel(preset: (typeof burnRatePresets)[number], english: boolean) {
  const speed = preset.short_window === '5m' ? (english ? 'Fast' : '快速') : preset.short_window === '30m' ? (english ? 'Balanced' : '均衡') : (english ? 'Slow' : '慢速')
  return `${speed} · ${preset.short_window} + ${preset.long_window} · ${preset.threshold}×`
}

function ProjectSelect({ id, value, projects, english, onChange, disabled }: { id?: string; value?: string | undefined; projects: Array<{ id: string; name: string }>; english: boolean; onChange?: ((value: string | undefined) => void) | undefined; disabled?: boolean }) {
  return <Select<string> {...(id ? { id } : {})} allowClear remote={{ kind: 'projects' }} {...(disabled !== undefined ? { disabled } : {})} {...(value !== undefined ? { value } : {})} {...(onChange ? { onChange } : {})} placeholder={english ? 'All Projects' : '全部项目'} style={{ minWidth: 180 }} options={projects.map((project) => ({ value: project.id, label: project.name }))} />
}

function statusColor(status: string) {
  if (status === 'open') return 'error'
  if (status === 'acknowledged') return 'processing'
  if (status === 'silenced') return 'gold'
  return 'success'
}
