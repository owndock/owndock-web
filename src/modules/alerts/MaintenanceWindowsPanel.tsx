import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Empty, Form, Input, Modal, Skeleton, Space, Switch, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { CalendarClock, Pencil } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../../shared/api/errors'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import { resourceOptions } from '../../shared/ui/resourceOptions'
import { applicationsQuery, environmentsQuery, targetsQuery } from '../projects/queries'
import { useProjectAccess } from '../projects/access'
import {
  createAlertMaintenanceWindow,
  getAlertMaintenanceWindow,
  updateAlertMaintenanceWindow,
} from './api'
import type { AlertMaintenanceWindow, AlertMaintenanceWindowInput } from './api'
import { alertKeys, alertMaintenanceWindowsQuery } from './queries'

type WindowForm = {
  name: string
  reason: string
  enabled: boolean
  application_id?: string
  environment_id?: string
  runtime_target_id?: string
  starts_at: string
  ends_at: string
}

type Project = { id: string; name: string }

export function MaintenanceWindowsPanel({
  projectId,
  projects,
  english,
  active,
  onProjectChange,
}: {
  projectId?: string
  projects: Project[]
  english: boolean
  active: boolean
  onProjectChange: (value: string | undefined) => void
}) {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId ?? '')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<AlertMaintenanceWindow>()
  const [loadingId, setLoadingId] = useState<string>()
  const [form] = Form.useForm<WindowForm>()
  const selectedApplicationId = Form.useWatch('application_id', form)
  const selectedEnvironmentId = Form.useWatch('environment_id', form)
  const selectedRuntimeTargetId = Form.useWatch('runtime_target_id', form)
  const windows = useQuery({ ...alertMaintenanceWindowsQuery(projectId ?? ''), enabled: Boolean(projectId) })
  const applications = useQuery({ ...applicationsQuery(projectId ?? ''), enabled: Boolean(projectId && (open || active)) })
  const environments = useQuery({ ...environmentsQuery(projectId ?? ''), enabled: Boolean(projectId && (open || active)) })
  const targets = useQuery({ ...targetsQuery(projectId ?? ''), enabled: Boolean(projectId && (open || active)) })

  const create = useMutation({
    mutationFn: (values: WindowForm) => createAlertMaintenanceWindow(projectId ?? '', maintenanceInput(values)),
    async onSuccess(item) {
      await queryClient.invalidateQueries({ queryKey: alertKeys.maintenanceWindows(item.project_id) })
      closeModal()
      void message.success(english ? 'Maintenance window scheduled' : '维护窗口已安排')
    },
  })
  const update = useMutation({
    mutationFn: ({ item, values }: { item: AlertMaintenanceWindow; values: WindowForm }) =>
      updateAlertMaintenanceWindow(item.project_id, item.id, { ...maintenanceInput(values), expected_version: item.version }),
    async onSuccess(item) {
      await queryClient.invalidateQueries({ queryKey: alertKeys.maintenanceWindows(item.project_id) })
      closeModal()
      void message.success(item.enabled ? (english ? 'Maintenance window updated' : '维护窗口已更新') : (english ? 'Maintenance window disabled' : '维护窗口已停用'))
    },
    onError(error) { void message.error(error.message) },
  })

  const closeModal = () => {
    setOpen(false)
    setEditing(undefined)
    create.reset()
    update.reset()
    form.resetFields()
  }
  const openCreate = () => {
    const start = new Date(Date.now() + 5 * 60_000)
    const end = new Date(start.getTime() + 60 * 60_000)
    setEditing(undefined)
    form.setFieldsValue({ enabled: true, starts_at: toLocalInput(start), ends_at: toLocalInput(end) })
    setOpen(true)
  }
  const openEdit = async (item: AlertMaintenanceWindow) => {
    setLoadingId(item.id)
    try {
      const latest = await getAlertMaintenanceWindow(item.project_id, item.id)
      setEditing(latest)
      form.setFieldsValue({
        name: latest.name,
        reason: latest.reason,
        enabled: latest.enabled,
        starts_at: toLocalInput(new Date(latest.starts_at)),
        ends_at: toLocalInput(new Date(latest.ends_at)),
        ...(latest.application_id ? { application_id: latest.application_id } : {}),
        ...(latest.environment_id ? { environment_id: latest.environment_id } : {}),
        ...(latest.runtime_target_id ? { runtime_target_id: latest.runtime_target_id } : {}),
      })
      setOpen(true)
    } catch (error) {
      void message.error(error instanceof Error ? error.message : (english ? 'Could not load the maintenance window.' : '无法读取维护窗口。'))
    } finally {
      setLoadingId(undefined)
    }
  }

  return <>
    <div className="demo-toolbar">
      <Select<string>
        allowClear
        remote={{ kind: 'projects' }}
        {...(projectId !== undefined ? { value: projectId } : {})}
        placeholder={english ? 'Select Project' : '选择项目'}
        style={{ minWidth: 180 }}
        options={projects.map((project) => ({ value: project.id, label: project.name }))}
        onChange={onProjectChange}
      />
      <Typography.Text type="secondary">
        {english ? 'Suppress matching new alerts during planned work; existing evidence is kept.' : '计划内操作期间抑制匹配的新告警，已有告警和证据不会被删除。'}
      </Typography.Text>
      <Button type="primary" icon={<CalendarClock size={15} />} disabled={!projectId || access.isPending || !access.canMaintain} onClick={openCreate}>
        {english ? 'Schedule window' : '安排维护窗口'}
      </Button>
    </div>
    {!projectId ? <Empty description={english ? 'Select a Project to inspect maintenance windows.' : '选择一个项目以查看维护窗口。'} />
      : windows.isPending ? <Skeleton active />
        : windows.isError ? <Alert type="error" showIcon title={windows.error.message} action={<Button onClick={() => void windows.refetch()}>{english ? 'Retry' : '重试'}</Button>} />
          : windows.data.length === 0 ? <Empty description={english ? 'No maintenance windows have been scheduled.' : '尚未安排维护窗口。'} />
            : <Table rowKey="id" dataSource={windows.data} pagination={false} scroll={{ x: 940 }} columns={[
              { title: english ? 'Window' : '维护窗口', dataIndex: 'name', render: (value: string, row) => <span className="alert-name"><strong>{value}</strong><small>{row.reason}</small></span> },
              { title: english ? 'Status' : '状态', dataIndex: 'status', width: 110, render: (value: AlertMaintenanceWindow['status']) => <Tag color={maintenanceStatusColor(value)}>{maintenanceStatusLabel(value, english)}</Tag> },
              { title: english ? 'Scope' : '范围', render: (_, row) => maintenanceScope(row, english, applications.data, environments.data, targets.data) },
              { title: english ? 'Starts' : '开始时间', dataIndex: 'starts_at', render: (value: string) => formatAppDateTime(value) },
              { title: english ? 'Ends' : '结束时间', dataIndex: 'ends_at', render: (value: string) => formatAppDateTime(value) },
              { title: english ? 'Version' : '版本', dataIndex: 'version', width: 80, render: (value: number) => `v${value}` },
              { title: '', width: 96, render: (_, row) => <Button size="small" icon={<Pencil size={13} />} disabled={row.status === 'expired' || access.isPending || !access.canMaintain} loading={loadingId === row.id} onClick={() => void openEdit(row)}>{english ? 'Edit' : '编辑'}</Button> },
            ]} />}

    <Modal title={editing ? (english ? 'Edit maintenance window' : '编辑维护窗口') : (english ? 'Schedule maintenance window' : '安排维护窗口')} open={open} footer={null} destroyOnHidden onCancel={closeModal}>
      <Form form={form} layout="vertical" onFinish={(values) => editing ? update.mutate({ item: editing, values }) : create.mutate(values)}>
        {create.error instanceof ApiError ? <Alert type="error" showIcon title={create.error.message} /> : null}
        {update.error instanceof ApiError ? <Alert type="error" showIcon title={update.error.message} /> : null}
        <Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, max: 120 }]}><Input autoFocus placeholder={english ? 'Production release' : '生产发布'} /></Form.Item>
        <Form.Item name="reason" label={english ? 'Reason' : '原因'} rules={[{ required: true, max: 500 }]}><Input.TextArea rows={2} placeholder={english ? 'What planned work is taking place?' : '本次计划内操作的内容'} /></Form.Item>
        <Space align="start" wrap>
          <Form.Item name="starts_at" label={english ? 'Starts' : '开始时间'} rules={[{ required: true }]}><Input type="datetime-local" /></Form.Item>
          <Form.Item name="ends_at" label={english ? 'Ends' : '结束时间'} dependencies={['starts_at']} rules={[
            { required: true },
            ({ getFieldValue }) => ({ validator(_, value: string) {
              const start = new Date(getFieldValue('starts_at') as string).getTime()
              const end = new Date(value).getTime()
              if (!Number.isFinite(start) || !Number.isFinite(end) || end - start < 5 * 60_000 || end - start > 30 * 24 * 60 * 60_000) {
                return Promise.reject(new Error(english ? 'Choose a window from 5 minutes to 30 days.' : '维护时长需为 5 分钟至 30 天。'))
              }
              return Promise.resolve()
            } }),
          ]}><Input type="datetime-local" /></Form.Item>
          <Form.Item name="enabled" label={english ? 'Enabled' : '启用'} valuePropName="checked"><Switch /></Form.Item>
        </Space>
        <Alert type="info" showIcon title={english ? 'Leave all scope fields empty to cover the entire Project.' : '作用域全部留空时，维护窗口覆盖整个项目。'} />
        {(applications.isError || environments.isError || targets.isError) ? <Alert type="warning" showIcon title={english ? 'Some authorized scope options could not be loaded.' : '部分授权作用域选项加载失败。'} /> : null}
        <Form.Item name="application_id" label={english ? 'Application scope' : '应用作用域'}><Select allowClear remote={{ kind: 'applications', project: projectId }} loading={applications.isPending} options={resourceOptions(applications.data, selectedApplicationId, (item) => item.name, english)} onChange={() => form.resetFields(['environment_id'])} /></Form.Item>
        <Form.Item name="environment_id" label={english ? 'Environment scope' : '环境作用域'}><Select allowClear remote={{ kind: 'environments', project: projectId, application: selectedApplicationId }} disabled={!selectedApplicationId} loading={environments.isPending} options={resourceOptions(environments.data?.filter(e => e.application_id === selectedApplicationId), selectedEnvironmentId, (item) => item.name, english)} /></Form.Item>
        <Form.Item name="runtime_target_id" label={english ? 'Runtime Target scope' : '运行目标作用域'}><Select allowClear remote={{ kind: 'targets', project: projectId }} loading={targets.isPending} options={resourceOptions(targets.data, selectedRuntimeTargetId, (item) => item.name, english)} /></Form.Item>
        <Space className="modal-actions"><Button onClick={closeModal}>{english ? 'Cancel' : '取消'}</Button><Button type="primary" htmlType="submit" disabled={!projectId || access.isPending || !access.canMaintain} loading={create.isPending || update.isPending} icon={<CalendarClock size={15} />}>{editing ? (english ? 'Save window' : '保存窗口') : (english ? 'Schedule window' : '安排窗口')}</Button></Space>
      </Form>
    </Modal>
  </>
}

function maintenanceInput(values: WindowForm): AlertMaintenanceWindowInput {
  return {
    name: values.name,
    reason: values.reason,
    enabled: values.enabled,
    starts_at: new Date(values.starts_at).toISOString(),
    ends_at: new Date(values.ends_at).toISOString(),
    ...(values.application_id ? { application_id: values.application_id } : {}),
    ...(values.environment_id ? { environment_id: values.environment_id } : {}),
    ...(values.runtime_target_id ? { runtime_target_id: values.runtime_target_id } : {}),
  }
}

function toLocalInput(value: Date) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function maintenanceScope(
  item: AlertMaintenanceWindow,
  english: boolean,
  applications?: Array<{ id: string; name: string }>,
  environments?: Array<{ id: string; name: string }>,
  targets?: Array<{ id: string; name: string }>,
) {
  const unavailable = english ? 'Unavailable resource' : '资源不可用'
  const values = [
    item.application_id ? applications?.find((value) => value.id === item.application_id)?.name ?? unavailable : undefined,
    item.environment_id ? environments?.find((value) => value.id === item.environment_id)?.name ?? unavailable : undefined,
    item.runtime_target_id ? targets?.find((value) => value.id === item.runtime_target_id)?.name ?? unavailable : undefined,
  ].filter(Boolean)
  return values.length > 0 ? values.join(' / ') : (english ? 'Entire Project' : '整个项目')
}

function maintenanceStatusLabel(status: AlertMaintenanceWindow['status'], english: boolean) {
  const labels: Record<AlertMaintenanceWindow['status'], [string, string]> = {
    scheduled: ['Scheduled', '待开始'],
    active: ['Active', '进行中'],
    expired: ['Expired', '已结束'],
    disabled: ['Disabled', '已停用'],
  }
  return labels[status][english ? 0 : 1]
}

function maintenanceStatusColor(status: AlertMaintenanceWindow['status']) {
  if (status === 'active') return 'processing'
  if (status === 'scheduled') return 'gold'
  return 'default'
}
