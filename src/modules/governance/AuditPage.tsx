import { matchOption } from '../../shared/ui/optionSearch'
import { useQuery } from '@tanstack/react-query'
import { AutoComplete, Button, Card, Col, Form, Input, message, Row, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ChevronLeft, ChevronRight, Download, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

import { exportAuditEvents, type AuditEvent, type AuditEventFilters } from './api'
import { actorLabel } from './actorLabel'
import { auditEventsQuery, usersQuery } from './queries'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import { useAuth } from '../identity/AuthContext'
import { projectsQuery } from '../projects/queries'
import { resourceOptions } from '../../shared/ui/resourceOptions'

type FilterForm = {
  projectId?: string | undefined
  actorId?: string | undefined
  action?: string | undefined
  resourceType?: string | undefined
  resourceId?: string | undefined
  requestId?: string | undefined
  from?: string | undefined
  to?: string | undefined
}

function localTimeToISO(value?: string) {
  if (!value) return undefined
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString()
}

function isoToLocalTime(value: string | null) {
  if (!value) return undefined
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return undefined
  const local = new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function terminalActionLabel(value: string, english: boolean) {
  const labels: Record<string, [string, string]> = {
    'terminal_totp.bind': ['申请绑定验证器', 'Authenticator binding requested'],
    'terminal_totp.reset': ['申请重置验证器', 'Authenticator reset requested'],
    'terminal_totp.confirm': ['验证器绑定成功', 'Authenticator confirmed'],
    'terminal_totp.unbind': ['已解绑验证器', 'Authenticator removed'],
    'terminal_totp.verification_failed': ['验证器身份校验失败', 'Authenticator check failed'],
    'terminal_admin.create': ['管理员终端验证通过', 'Administrator verified'],
    'terminal_admin.connect': ['管理员终端使用连接凭证', 'Administrator ticket used'],
    'terminal_admin.close': ['管理员终端关闭', 'Administrator terminal closed'],
    'terminal_admin.terminate': ['管理员终端终止请求', 'Administrator termination requested'],
    'terminal_admin.fail': ['管理员终端连接失败', 'Administrator connection failed'],
    'terminal_admin.verification_failed': ['管理员终端验证失败', 'Administrator verification failed'],
    'terminal_admin.denied': ['管理员终端访问被拒绝', 'Administrator access denied'],
  }
  return labels[value]?.[english ? 1 : 0] ?? value
}

export function AuditPage() {
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [form] = Form.useForm<FilterForm>()
  const [cursor, setCursor] = useState<string>()
  const [cursorHistory, setCursorHistory] = useState<Array<string | undefined>>([])
  const [exporting, setExporting] = useState(false)
  const projectId = searchParams.get('project_id') ?? ''
  const projects = useQuery(projectsQuery())
  const projectNames = useMemo(() => new Map((projects.data ?? []).map((project) => [project.id, project.name])), [projects.data])
  const organizationUsers = useQuery({ ...usersQuery(), enabled: user?.role === 'owner' })
  const canQuery = user?.role === 'owner' || Boolean(projectId.trim())
  const filters = useMemo<AuditEventFilters>(() => ({
    projectId: projectId || undefined,
    actorId: searchParams.get('actor_id') || undefined,
    action: searchParams.get('action') || undefined,
    resourceType: searchParams.get('resource_type') || undefined,
    resourceId: searchParams.get('resource_id') || undefined,
    requestId: searchParams.get('request_id') || undefined,
    from: searchParams.get('from') || undefined,
    to: searchParams.get('to') || undefined,
    cursor,
    limit: 50,
  }), [cursor, projectId, searchParams])
  const query = useQuery({ ...auditEventsQuery(filters), enabled: canQuery })

  const applyFilters = (values: FilterForm) => {
    const next = new URLSearchParams()
    if (values.projectId?.trim()) next.set('project_id', values.projectId.trim())
    const stringValues = {
      actor_id: values.actorId,
      action: values.action,
      resource_type: values.resourceType,
      resource_id: values.resourceId,
      request_id: values.requestId,
    }
    for (const [key, value] of Object.entries(stringValues)) {
      if (value?.trim()) next.set(key, value.trim())
    }
    const from = localTimeToISO(values.from)
    const to = localTimeToISO(values.to)
    if (from) next.set('from', from)
    if (to) next.set('to', to)
    setCursor(undefined)
    setCursorHistory([])
    setSearchParams(next, { replace: true })
  }

  const clearFilters = () => {
    form.resetFields()
    setCursor(undefined)
    setCursorHistory([])
    setSearchParams({}, { replace: true })
  }

  const nextPage = () => {
    if (!query.data?.next_cursor) return
    setCursorHistory((items) => [...items, cursor])
    setCursor(query.data.next_cursor)
  }

  const previousPage = () => {
    if (cursorHistory.length === 0) return
    setCursor(cursorHistory[cursorHistory.length - 1])
    setCursorHistory((items) => items.slice(0, -1))
  }

  const downloadExport = async () => {
    setExporting(true)
    try {
      const output = await exportAuditEvents(filters)
      const url = URL.createObjectURL(output.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = output.filename
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      void message.error(error instanceof Error ? error.message : (english ? 'Export failed' : '导出失败'))
    } finally {
      setExporting(false)
    }
  }

  const initialValues: FilterForm = {
    projectId: projectId || undefined,
    actorId: searchParams.get('actor_id') || undefined,
    action: searchParams.get('action') || undefined,
    resourceType: searchParams.get('resource_type') || undefined,
    resourceId: searchParams.get('resource_id') || undefined,
    requestId: searchParams.get('request_id') || undefined,
    from: isoToLocalTime(searchParams.get('from')),
    to: isoToLocalTime(searchParams.get('to')),
  }

  return <div className="page-stack audit-page">
    <header className="page-heading"><div><p className="page-kicker">{english ? 'Governance · Audit trail' : '治理 · 审计记录'}</p><Typography.Title>{t('nav.audit')}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Find who changed what, when, and from which request.' : '查询谁在什么时间、通过哪个请求修改了哪些资源。'}</Typography.Paragraph></div><Space><Button disabled={!canQuery} icon={<Download size={15} />} loading={exporting} onClick={() => void downloadExport()}>{english ? 'Export NDJSON' : '导出 NDJSON'}</Button><Button disabled={!canQuery} icon={<RefreshCw size={15} />} loading={query.isFetching} onClick={() => void query.refetch()}>{english ? 'Refresh' : '刷新'}</Button></Space></header>
    <Card>
      <Form<FilterForm> form={form} layout="vertical" initialValues={initialValues} onFinish={applyFilters}>
        <Row gutter={12}>
          <Col xs={24} md={12} xl={6}><Form.Item name="projectId" label={english ? 'Project' : '项目'}><Select allowClear remote={{ kind: 'projects' }} loading={projects.isPending} placeholder={user?.role === 'owner' ? (english ? 'All organization events' : '全部组织事件') : (english ? 'Select an authorized Project' : '选择有权访问的项目')} options={resourceOptions(projects.data, projectId, (project) => project.name, english)} /></Form.Item></Col>
          <Col xs={24} md={12} xl={6}><Form.Item name="actorId" label={english ? 'Actor' : '操作人'}><AutoComplete allowClear showSearch={{ filterOption: matchOption }} placeholder={english ? 'Name, user ID, or system actor' : '名称、用户 ID 或系统操作'} options={[...(organizationUsers.data ?? []).map((item) => ({ value: item.id, label: item.display_name?.trim() || item.email })), { value: 'system', label: english ? 'System' : '系统' }, { value: 'system:operator-recovery', label: english ? 'Installation operator recovery' : '系统运维恢复' }]} /></Form.Item></Col>
          <Col xs={24} md={12} xl={6}><Form.Item name="action" label={english ? 'Action' : '动作'}><Input allowClear placeholder="deployment.create" /></Form.Item></Col>
          <Col xs={24} md={12} xl={6}><Form.Item name="resourceType" label={english ? 'Resource type' : '资源类型'}><Input allowClear placeholder="deployment" /></Form.Item></Col>
          <Col xs={24} md={12} xl={6}><Form.Item name="resourceId" label={english ? 'Resource ID' : '资源 ID'}><Input allowClear /></Form.Item></Col>
          <Col xs={24} md={12} xl={6}><Form.Item name="requestId" label={english ? 'Request ID' : '请求 ID'}><Input allowClear /></Form.Item></Col>
          <Col xs={24} md={12} xl={6}><Form.Item name="from" label={english ? 'From' : '开始时间'}><Input type="datetime-local" /></Form.Item></Col>
          <Col xs={24} md={12} xl={6}><Form.Item name="to" label={english ? 'To' : '结束时间'}><Input type="datetime-local" /></Form.Item></Col>
        </Row>
        <Space><Button type="primary" htmlType="submit" icon={<Search size={15} />}>{english ? 'Search' : '查询'}</Button><Button onClick={clearFilters}>{english ? 'Clear' : '清空'}</Button></Space>
      </Form>
    </Card>
    <Card>
      <Table<AuditEvent> rowKey="id" loading={canQuery && query.isPending} dataSource={query.data?.items ?? []} pagination={false} locale={{ emptyText: !canQuery ? (english ? 'Select an authorized Project to view its audit events.' : '请选择有权访问的项目以查看审计事件。') : query.isError ? query.error.message : (english ? 'No matching audit events' : '没有符合条件的审计事件') }} columns={[
        { title: english ? 'Time' : '时间', dataIndex: 'created_at', render: formatAppDateTime },
        { title: english ? 'Action' : '动作', dataIndex: 'action', render: (value: string) => <Tag title={value} color="blue">{terminalActionLabel(value, english)}</Tag> },
        { title: english ? 'Resource' : '资源', render: (_, item) => <span>{item.resource_type}<br /><Typography.Text code>{item.resource_id}</Typography.Text></span> },
        { title: english ? 'Project' : '项目', dataIndex: 'project_id', render: (value?: string) => value ? (projectNames.get(value) ?? (english ? 'Unavailable project' : '项目不可用')) : (english ? 'Organization' : '组织') },
        { title: english ? 'Actor' : '操作人', dataIndex: 'actor_id', render: (value: string) => actorLabel(value, organizationUsers.data, user, english) },
        { title: english ? 'Request' : '请求', dataIndex: 'request_id', ellipsis: true, render: (value?: string) => value ?? '—' },
      ]} />
      <Space style={{ marginTop: 16 }}><Button icon={<ChevronLeft size={15} />} disabled={cursorHistory.length === 0 || query.isFetching} onClick={previousPage}>{english ? 'Previous' : '上一页'}</Button><Button icon={<ChevronRight size={15} />} disabled={!query.data?.next_cursor || query.isFetching} onClick={nextPage}>{english ? 'Next' : '下一页'}</Button><Typography.Text type="secondary">{english ? `${query.data?.items.length ?? 0} events on this page` : `本页 ${query.data?.items.length ?? 0} 条`}</Typography.Text></Space>
    </Card>
  </div>
}
