import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Empty, Form, Input, InputNumber, Modal, Progress, Select, Skeleton, Space, Switch, Table, Tag, Typography } from 'antd'
import { Gauge, Pencil, Plus, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createServiceLevelObjective, getServiceLevelObjective, updateServiceLevelObjective } from './api'
import type { ServiceLevelObjective, ServiceLevelObjectiveInput } from './api'
import { serviceLevelObjectivesQuery, serviceLevelObjectiveStatusQuery, sloKeys } from './queries'
import { useAuth } from '../identity/AuthContext'
import { applicationsQuery, environmentsQuery, projectsQuery } from '../projects/queries'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'

type SLOForm = ServiceLevelObjectiveInput & { project_id: string }

export function SLOPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const projects = useQuery(projectsQuery())
  const [projectId, setProjectId] = useState('')
  const selectedProjectId = projectId || projects.data?.[0]?.id || ''
  const [editing, setEditing] = useState<ServiceLevelObjective>()
  const [open, setOpen] = useState(false)
  const [loadingId, setLoadingId] = useState<string>()
  const [form] = Form.useForm<SLOForm>()
  const indicator = Form.useWatch('indicator', form) ?? 'availability'
  const objectives = useQuery(serviceLevelObjectivesQuery(selectedProjectId))
  const applications = useQuery({ ...applicationsQuery(selectedProjectId), enabled: Boolean(selectedProjectId) })
  const environments = useQuery({ ...environmentsQuery(selectedProjectId), enabled: Boolean(selectedProjectId) })
  const applicationNames = useMemo(() => new Map((applications.data ?? []).map((item) => [item.id, item.name])), [applications.data])
  const environmentNames = useMemo(() => new Map((environments.data ?? []).map((item) => [item.id, item.name])), [environments.data])
  const canManage = user?.role === 'owner' || user?.role === 'maintainer'

  const save = useMutation({
    mutationFn: async (values: SLOForm) => {
      const { project_id, ...input } = values
      if (input.indicator !== 'latency') delete input.latency_threshold_ms
      return editing
        ? updateServiceLevelObjective(project_id, editing.id, { ...input, expected_version: editing.version })
        : createServiceLevelObjective(project_id, input)
    },
    async onSuccess(result) {
      setOpen(false)
      setEditing(undefined)
      form.resetFields()
      setProjectId(result.project_id)
      await queryClient.invalidateQueries({ queryKey: sloKeys.all(result.project_id) })
      void message.success(english ? 'Objective saved' : '目标已保存')
    },
    onError(error) { void message.error(error.message) },
  })

  const openCreate = () => {
    setEditing(undefined)
    form.resetFields()
    form.setFieldsValue({ project_id: selectedProjectId, enabled: true, indicator: 'availability', objective_percent: 99.9, window: '7d' })
    setOpen(true)
  }

  const openEdit = async (item: ServiceLevelObjective) => {
    setLoadingId(item.id)
    try {
      const latest = await getServiceLevelObjective(item.project_id, item.id)
      setEditing(latest)
      form.setFieldsValue({ ...latest, project_id: latest.project_id })
      setOpen(true)
    } catch (error) {
      void message.error(error instanceof Error ? error.message : (english ? 'Could not load the objective.' : '无法读取目标。'))
    } finally {
      setLoadingId(undefined)
    }
  }

  return <div className="page-stack slo-page">
    <header className="page-heading">
      <div><div className="demo-kicker"><span>{english ? 'Service objectives' : '服务目标'}</span>{english ? 'Error budgets' : '错误预算'}</div><Typography.Title>{english ? 'Service objectives' : '服务目标'}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Set availability or response-time targets and track error-budget consumption.' : '设置可用性或响应时间目标，跟踪错误预算消耗。'}</Typography.Paragraph></div>
      <Space wrap><Select value={selectedProjectId || null} loading={projects.isPending} style={{ minWidth: 210 }} placeholder={english ? 'Select project' : '选择项目'} options={(projects.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(value: string) => setProjectId(value)} /><Button icon={<RefreshCw size={15} />} disabled={!selectedProjectId} loading={objectives.isFetching} onClick={() => void objectives.refetch()}>{english ? 'Refresh' : '刷新'}</Button>{canManage && <Button type="primary" icon={<Plus size={15} />} disabled={!selectedProjectId} onClick={openCreate}>{english ? 'Create objective' : '新建目标'}</Button>}</Space>
    </header>
    <DataSourceNotice kind="live" title={english ? 'Calculated from authorized metrics' : '基于授权指标计算'} detail={english ? 'No telemetry is shown as no data or unavailable, never as healthy.' : '没有遥测数据时会明确显示暂无数据或不可用，不会显示为健康。'} />
    <Card className="control-card">
      {!selectedProjectId ? <Empty description={english ? 'Select a Project first.' : '请先选择项目。'} /> : objectives.isPending ? <Skeleton active /> : objectives.isError ? <Alert type="error" showIcon title={objectives.error.message} action={<Button onClick={() => void objectives.refetch()}>{english ? 'Retry' : '重试'}</Button>} /> : <Table<ServiceLevelObjective> rowKey="id" dataSource={objectives.data ?? []} pagination={false} locale={{ emptyText: english ? 'No service objectives yet.' : '暂无服务目标。' }} scroll={{ x: 980 }} columns={[
        { title: english ? 'Objective' : '目标', render: (_, item) => <span className="alert-name"><strong>{item.name}</strong><small>{applicationNames.get(item.application_id) ?? (english ? 'Unavailable application' : '应用不可用')}{item.environment_id ? ` · ${environmentNames.get(item.environment_id) ?? (english ? 'Unavailable environment' : '环境不可用')}` : ` · ${english ? 'All environments' : '全部环境'}`}</small></span> },
        { title: english ? 'Indicator / target' : '指标 / 目标', width: 190, render: (_, item) => <span className="alert-name"><strong>{item.indicator === 'latency' ? (english ? 'Response time' : '响应时间') : (english ? 'Availability' : '可用性')}</strong><small>{item.objective_percent}%{item.indicator === 'latency' ? ` ≤ ${item.latency_threshold_ms}ms` : ''} · {item.window}</small></span> },
        { title: english ? 'Current status' : '当前状态', width: 310, render: (_, item) => <SLOStatusCell item={item} english={english} /> },
        { title: english ? 'State' : '状态', width: 100, render: (_, item) => <Tag color={item.enabled ? 'success' : 'default'}>{item.enabled ? (english ? 'Enabled' : '已启用') : (english ? 'Disabled' : '已停用')}</Tag> },
        { title: '', width: 70, render: (_, item) => canManage ? <Button type="text" aria-label={english ? 'Edit objective' : '编辑目标'} loading={loadingId === item.id} icon={<Pencil size={15} />} onClick={() => void openEdit(item)} /> : null },
      ]} />}
    </Card>
    <Modal open={open} title={editing ? (english ? 'Edit service objective' : '编辑服务目标') : (english ? 'Create service objective' : '新建服务目标')} okText={english ? 'Save' : '保存'} cancelText={english ? 'Cancel' : '取消'} confirmLoading={save.isPending} onCancel={() => { setOpen(false); setEditing(undefined) }} onOk={() => void form.validateFields().then((values) => save.mutate(values))} destroyOnHidden>
      <Form form={form} layout="vertical">
        <Form.Item name="project_id" label={english ? 'Project' : '项目'} rules={[{ required: true }]}><Select disabled options={(projects.data ?? []).map((item) => ({ value: item.id, label: item.name }))} /></Form.Item>
        <Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, max: 120 }]}><Input placeholder={english ? 'Checkout availability' : '结算服务可用性'} /></Form.Item>
        <Form.Item name="description" label={english ? 'Description' : '说明'} rules={[{ max: 1000 }]}><Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} /></Form.Item>
        <Form.Item name="application_id" label={english ? 'Application' : '应用'} rules={[{ required: true }]}><Select showSearch optionFilterProp="label" loading={applications.isPending} options={(applications.data ?? []).map((item) => ({ value: item.id, label: item.name }))} /></Form.Item>
        <Form.Item name="environment_id" label={english ? 'Environment (optional)' : '环境（可选）'}><Select allowClear showSearch optionFilterProp="label" loading={environments.isPending} options={(environments.data ?? []).map((item) => ({ value: item.id, label: item.name }))} /></Form.Item>
        <Form.Item name="indicator" label={english ? 'Indicator' : '指标类型'} rules={[{ required: true }]}><Select onChange={(value) => { if (value !== 'latency') form.setFieldValue('latency_threshold_ms', undefined) }} options={[
          { value: 'availability', label: english ? 'Availability · non-5xx requests' : '可用性 · 非 5xx 请求' },
          { value: 'latency', label: english ? 'Response time · requests within threshold' : '响应时间 · 在阈值内完成的请求' },
        ]} /></Form.Item>
        {indicator === 'latency' && <Form.Item name="latency_threshold_ms" label={english ? 'Response-time threshold' : '响应时间阈值'} rules={[{ required: true }]} extra={english ? 'The objective measures the percentage of requests completed within this time.' : '目标衡量在该时间内完成的请求比例。'}><Select options={[100, 250, 500, 1000, 2500, 5000].map((value) => ({ value, label: value >= 1000 ? `${value / 1000}s` : `${value}ms` }))} /></Form.Item>}
        <Space align="start" size="large" wrap>
          <Form.Item name="objective_percent" label={english ? 'Compliance target (%)' : '达标目标（%）'} rules={[{ required: true }]}><InputNumber min={90} max={99.999} step={0.1} precision={3} /></Form.Item>
          <Form.Item name="window" label={english ? 'Rolling window' : '滚动周期'} rules={[{ required: true }]}><Select style={{ width: 140 }} options={['1d', '7d', '30d'].map((value) => ({ value, label: value }))} /></Form.Item>
          <Form.Item name="enabled" label={english ? 'Enabled' : '启用'} valuePropName="checked"><Switch /></Form.Item>
        </Space>
      </Form>
    </Modal>
  </div>
}

function SLOStatusCell({ item, english }: { item: ServiceLevelObjective; english: boolean }) {
  const query = useQuery(serviceLevelObjectiveStatusQuery(item.project_id, item.id, item.enabled))
  if (!item.enabled) return <Typography.Text type="secondary">{english ? 'Calculation paused' : '已暂停计算'}</Typography.Text>
  if (query.isPending) return <Skeleton.Input active size="small" />
  if (query.isError) return <Tag color="error">{english ? 'Query failed' : '查询失败'}</Tag>
  if (query.data.status === 'unavailable') return <Tag color="error">{english ? 'Metrics unavailable' : '指标不可用'}</Tag>
  if (query.data.status === 'no_data') return <Tag>{english ? 'No data' : '暂无数据'}</Tag>
  const remaining = query.data.error_budget_remaining_percent ?? 0
  const exhausted = query.data.budget_exhausted
  const compliance = query.data.observed_compliance_percent ?? query.data.observed_availability_percent
  const badEventLabel = query.data.indicator === 'latency' ? (english ? 'slow' : '慢请求') : (english ? 'errors' : '错误')
  return <div style={{ minWidth: 260 }}><Space><Gauge size={15} /><strong>{compliance?.toFixed(3)}%</strong><Tag color={exhausted ? 'error' : remaining < 25 ? 'warning' : 'success'}>{exhausted ? (english ? 'Budget exhausted' : '预算已耗尽') : `${remaining.toFixed(1)}% ${english ? 'remaining' : '剩余'}`}</Tag></Space><Progress percent={Math.min(100, query.data.error_budget_consumed_percent ?? 0)} status={exhausted ? 'exception' : 'normal'} showInfo={false} size="small" /><Typography.Text type="secondary">{english ? 'Burn rate' : '消耗速率'} {query.data.burn_rate?.toFixed(2)}× · {query.data.bad_event_count.toLocaleString(english ? 'en-US' : 'zh-CN')} {badEventLabel} / {query.data.request_count.toLocaleString(english ? 'en-US' : 'zh-CN')}</Typography.Text></div>
}
