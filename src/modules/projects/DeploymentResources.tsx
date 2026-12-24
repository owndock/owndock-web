import { ComposeDeploy } from "./ComposeDeploy"
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Descriptions, Drawer, Form, Input, Modal, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ExternalLink, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { approveDeployment, rejectDeployment, cancelDeployment, createApplicationRoute, createDeployment, deleteApplicationRoute, retryDeployment, rollbackDeployment, updateApplicationRoute } from './api'
import type { ApplicationRoute, ApplicationRouteRequest, CreateProjectDeploymentRequest, ProjectDeployment } from './api'
import { applicationsQuery, deploymentQuery, deploymentsQuery, environmentsQuery, projectKeys, releasesQuery, routeQuery, routesQuery, targetsQuery } from './queries'
import { BindingFields } from "./ResourceControl"
import { StrategyField, strategyLabel, policySummary } from './StrategyField'
import { useAuth } from '../identity/AuthContext'
import { useProjectAccess } from './access'
import { formatReleaseReference, ReleaseReference } from './releaseReference'
import { enumLabel } from '../../shared/ui/enumLabel'
import { ResourceLayout } from './ResourceLayout'
import { resourceName, dateTime, statusTag, emptyLocale, setSearchParam } from './resourceHelpers'

function WatchReport({ item, english }: { item: ProjectDeployment; english: boolean }) {
  const report = item.report
  const [search, setSearch] = useSearchParams()
  const navigate = useNavigate()
  const { notification } = App.useApp()
  const previous = useRef(item.report?.state)
  useEffect(() => {
    const state = report?.state
    if (state !== previous.current && state && ['breach', 'blocked', 'requested', 'no_target'].includes(state)) {
      notification.warning({
        key: item.id + state,
        title: state === 'requested' ? (english ? 'Rollback requested' : '已发起回滚') : (english ? 'Deployment threshold exceeded' : '发布指标超限'),
        description: (report?.reason?.toUpperCase() ?? '') + ' · ' + (report?.current?.map(s => s.host).join(', ') ?? ''),
      })
    }
    previous.current = state
  }, [report, notification, item.id, english])
  if (!report) return item.status === 'succeeded' && item.rollout?.watch ? <Tag>{english ? 'Waiting for first check' : '等待首次检查'}</Tag> : null
  const labels = {
    healthy: ['Healthy', '监控正常'], insufficient: ['Waiting for samples', '等待有效数据'],
    breach: ['Threshold exceeded once', '首次超限'], superseded: ['Replaced', '已有更新部署'],
    no_target: ['No rollback target', '没有可回滚版本'], blocked: ['Rollback blocked', '回滚受阻'],
    requested: ['Rollback requested', '已发起回滚'],
  }
  const samples = (rows: typeof report.current, label: string) => <div>
    <strong>{label}</strong>
    {rows?.length ? rows.map(row => <div key={row.host}>{row.host} · ≈{row.requests} {english ? 'requests' : '次请求'}
      {!!item.rollout?.error_bps && ' · 5xx ' + (row.error_bps / 100).toFixed(2) + '%'}
      {!!item.rollout?.p95_ms && ' · P95 ' + row.p95_ms.toFixed(1) + ' ms'}</div>) : (english ? ' — No samples' : ' — 暂无数据')}
  </div>
  return <details>
    <summary style={{ cursor: 'pointer' }}>{labels[report.state][english ? 0 : 1]} {report.reason?.toUpperCase()}</summary>
    {dateTime(report.checked)}
    {report.rollback_id && <Button size="small" type="link" onClick={() => setSearchParam(search, setSearch, 'deployment_id', report.rollback_id!)}>{english ? 'View rollback' : '查看回滚结果'}</Button>}
    {samples(report.current, english ? 'Current' : '新版')}
    {samples(report.previous, english ? 'Before rollout' : '旧版（发布前）')}
    {report.reason && <Button size="small" type="link" onClick={() => void navigate('/alerts?' + new URLSearchParams({
      project_id: item.project_id, deployment_id: item.id,
    }).toString())}>{english ? 'Create service alert' : '创建服务告警'}</Button>}
  </details>
}

export function Deployments({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const [search, setSearch] = useSearchParams()
  const app = search.get('application_id') ?? ''
  const env = search.get('environment_id') ?? ''
  const releaseFilter = search.get('release_id') ?? ''
  const scoped = (row: ProjectDeployment) => (!releaseFilter || row.release_id === releaseFilter) && (!app || row.application_id === app) && (!env || row.environment_id === env)
  const selectedDeploymentId = search.get('deployment_id') ?? ''
  const query = useQuery(deploymentsQuery(projectId))
  const selectedDeployment = useQuery(deploymentQuery(projectId, selectedDeploymentId))
  const applications = useQuery(applicationsQuery(projectId))
  const environments = useQuery(environmentsQuery(projectId))
  const targets = useQuery(targetsQuery(projectId))
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<CreateProjectDeploymentRequest>()
  const applicationId = Form.useWatch('application_id', form) ?? ''
  const environmentId = Form.useWatch('environment_id', form)
  const releaseId = Form.useWatch('release_id', form)
  const selectedEnvironment = environments.data?.find(env => env.id === environmentId)
  const production = selectedEnvironment?.stage === 'production'
  const releases = useQuery(releasesQuery(projectId, applicationId || (releaseFilter ? app : '')))
  const requiredKeys = releases.data?.find(item => item.id === releaseId)?.runtime_spec?.environment_keys ?? []
  const missing = selectedEnvironment ? requiredKeys.filter(key => !selectedEnvironment.variable_keys.includes(key)) : []
  const create = useMutation({ mutationFn: (body: CreateProjectDeploymentRequest) => createDeployment(projectId, body), async onSuccess(deployment) { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'deployments') }); void message.success(deployment.status === 'pending_approval' ? (english ? 'Approval requested' : '已提交审批') : (english ? 'Deployment queued' : '部署已进入队列')) }, onError(error) { void message.error(error.message) } })
  const actions = <Space wrap>{access.canDevelop && <ComposeDeploy key={projectId} projectId={projectId} english={english} />}{selectedDeploymentId ? <Tag closable onClose={() => setSearchParam(search, setSearch, 'deployment_id', '')}>{english ? 'Deployment' : '部署'} · {selectedDeploymentId}</Tag> : null}{access.canDevelop ? <Button type="primary" icon={<Plus size={15} />} onClick={() => { form.resetFields(); form.setFieldsValue({ ...(app && { application_id: app }), ...(app && releaseFilter && { release_id: releaseFilter }), ...(env && { environment_id: env }) }); setOpen(true) }}>{english ? 'Deploy Release' : '发起部署'}</Button> : <Tag>{english ? 'Read only' : '只读'}</Tag>}</Space>
  const deployments = (query.data ?? []).filter(scoped).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  const filteredImage = deployments[0]?.release_image_digest ?? releases.data?.find(item => item.id === releaseFilter)?.image_digest
  const pendingOnly = search.get('review') === 'pending'
  const deploymentRows = selectedDeploymentId ? (selectedDeployment.data ? [selectedDeployment.data] : [])
    : pendingOnly ? deployments.filter(d => d.status === 'pending_approval') : deployments
  const visibleQuery = selectedDeploymentId ? selectedDeployment : query
  return <ResourceLayout titleKey="nav.deployments" description="Choose a release, environment and target. Each deployment records its progress and result." zhDescription="选择发布版本、环境和运行目标，启动应用。每次部署都会记录进度和结果。" query={visibleQuery} actions={actions}>
    {!selectedDeploymentId && <Space wrap style={{ marginBottom: 12 }}>
      {releaseFilter && <Tag closable onClose={() => setSearchParam(search, setSearch, 'release_id', '', ['application_id'])}>{english ? 'Release' : '发布版本'} · {filteredImage ? formatReleaseReference(filteredImage, english) : releaseFilter.slice(0, 12)}</Tag>}
      <Button type={pendingOnly ? 'default' : 'primary'} onClick={() => setSearchParam(search, setSearch, 'review', '')}>{english ? 'All deployments' : '全部部署'}</Button>
      <Button type={pendingOnly ? 'primary' : 'default'} onClick={() => setSearchParam(search, setSearch, 'review', 'pending')}>{english ? 'Pending approval' : '待审批'} · {deployments.filter(d => d.status === 'pending_approval').length}</Button>
    </Space>}
    <Table<ProjectDeployment> className="delivery-table" scroll={{ x: 1270 }} rowKey="id" loading={visibleQuery.isPending} pagination={{ pageSize: 20, hideOnSinglePage: true }} dataSource={deploymentRows} locale={{ emptyText: pendingOnly && !selectedDeploymentId ? (english ? 'No pending approvals' : '暂无待审批的部署') : (english ? 'No deployments' : '暂无部署') }} columns={[
      { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string, item) => <Space orientation="vertical" size={2}>
        {statusTag(value, english)}
        {item.failure_category?.startsWith('rollout_') && <Typography.Text type="danger">{enumLabel(item.failure_category, english)}</Typography.Text>}
      </Space> },
      { title: english ? 'Strategy' : '发布策略', width: 205, render: (_, item) => <Space orientation="vertical" size={2}>
        {strategyLabel(item.strategy, english)}
        {item.bindings?.volumes?.map(m => <Tag key={m.path}>{m.volume} → {m.path} {m.read_only ? (english ? 'Read only' : '只读') : ''}</Tag>)}
        {item.bindings?.networks?.map(n => <Tag key={n}>{english ? 'Network' : '网络'} · {n}</Tag>)}
        {item.bindings?.volume && <Tag>{item.bindings.volume} → {item.bindings.path} {item.bindings.read_only ? (english ? 'Read only' : '只读') : ''}</Tag>}
        {item.bindings?.network && <Tag>{english ? 'Network' : '网络'} · {item.bindings.network}</Tag>}
        <WatchReport item={item} english={english} />
        {item.strategy && <Typography.Text type="secondary">{policySummary(item.strategy, item.rollout ?? {}, english)}</Typography.Text>}
      </Space> },
      { title: english ? 'Operation' : '操作', dataIndex: 'operation', render: (value: string, item) => <Tag>{value === 'rollback' && item.trigger_source === 'automatic'
        ? (english ? 'Automatic rollback' : '自动回滚') : enumLabel(value, english)}</Tag> },
      { title: english ? 'Application' : '应用', dataIndex: 'application_id', width: 135, render: (value: string) => resourceName(applications.data, value, english ? 'Application unavailable' : '应用信息不可用') },
      { title: english ? 'Environment' : '环境', dataIndex: 'environment_id', width: 138, render: (value: string) => resourceName(environments.data, value, english ? 'Environment unavailable' : '环境信息不可用') },
      { title: english ? 'Target' : '运行目标', render: (_, d) => resourceName(targets.data, d.runtime_target_id, english ? 'Unavailable' : '暂不可用') },
      { title: english ? 'Release' : '发布版本', dataIndex: 'release_id', width: 175, render: (value: string, item) => <ReleaseReference image={item.release_image_digest} id={value} english={english} /> },
      { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', width: 180, render: dateTime },
      { title: english ? 'Actions' : '操作', width: 210, render: (_, item) => <DeploymentActions projectId={projectId} item={item} canDevelop={access.canDevelop} canMaintain={access.canMaintain} rollbackReleases={[...new Map((query.data ?? []).filter((candidate) => candidate.status === 'succeeded' && candidate.application_id === item.application_id && candidate.environment_id === item.environment_id && candidate.runtime_target_id === item.runtime_target_id && candidate.release_id !== item.release_id).map((candidate) => [candidate.release_id, { value: candidate.release_id, label: formatReleaseReference(candidate.release_image_digest, english) }])).values()]} /> },
    ]} />
    <Modal open={open} title={english ? 'Deploy immutable Release' : '发起部署'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Form form={form} layout="vertical" onFinish={(body) => { if (!missing.length) create.mutate(body) }}><Form.Item name="application_id" label={english ? 'Application' : '应用'} rules={[{ required: true }]}><Select remote={{ kind: 'applications', project: projectId }} onChange={() => form.resetFields(['release_id', 'environment_id'])} options={(applications.data ?? []).map((item) => ({ value: item.id, label: item.name }))} /></Form.Item><Form.Item name="release_id" label={english ? 'Release' : '发布版本'} rules={[{ required: true }]}><Select remote={{ kind: 'releases', project: projectId, application: applicationId }} disabled={!applicationId} loading={releases.isPending} options={(releases.data ?? []).map((item) => ({ value: item.id, label: formatReleaseReference(item.image_digest, english) }))} /></Form.Item><Form.Item name="environment_id" label={english ? 'Environment' : '环境'} rules={[{ required: true }]}><Select remote={{ kind: 'environments', project: projectId, application: applicationId }} disabled={!applicationId} options={(environments.data ?? []).filter(item => item.application_id === applicationId).map((item) => ({ value: item.id, label: `${item.name} · ${enumLabel(item.stage, english)}` }))} /></Form.Item><Form.Item name="runtime_target_id" label={english ? 'Deployment target' : '部署目标'} rules={[{ required: true }]}><Select remote={{ kind: 'targets', project: projectId }} eligibility="ready" onChange={() => form.setFieldValue('bindings', undefined)} options={(targets.data ?? []).filter((item) => item.status === 'ready').map((item) => ({ value: item.id, label: item.name }))} /></Form.Item>{access.canMaintain && <BindingFields project={projectId} english={english} />}<StrategyField canWatch={access.canMaintain} english={english} />
      {missing.length > 0 && <Alert type="error" showIcon title={english ? 'Missing environment variables' : '环境缺少以下变量'}
        description={<Space wrap>{missing.map(key => <Tag key={key}>{key}</Tag>)}</Space>} />}{production && <Alert showIcon type="warning" title={english ? 'Another maintainer or owner must approve before production deployment.' : '生产环境需要其他维护者或所有者批准后才会部署。'} />}<Button block type="primary" htmlType="submit" disabled={missing.length > 0} loading={create.isPending}>{production ? (english ? 'Request approval' : '提交审批') : (english ? 'Deploy' : '开始部署')}</Button></Form></Modal>
  </ResourceLayout>
}

function DeploymentActions({ projectId, item, canDevelop, canMaintain, rollbackReleases }: { projectId: string; item: ProjectDeployment; canDevelop: boolean; canMaintain: boolean; rollbackReleases: Array<{ value: string; label: string }> }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [rollbackOpen, setRollbackOpen] = useState(false)
  const [rollbackReleaseId, setRollbackReleaseId] = useState<string>()
  const refresh = () => queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'deployments') })
  const { user } = useAuth()
  const review = useMutation({
    mutationFn: (approve: boolean) => (approve ? approveDeployment : rejectDeployment)(projectId, item.id),
    onSuccess: async () => { await refresh() },
    onError: (error) => { void message.error(error.message) },
  })
  const pending = item.status === 'pending_approval'
  const confirmReview = (approve: boolean) => modal.confirm({
    title: approve ? (english ? 'Approve production deployment?' : '批准生产部署？') : (english ? 'Reject production deployment?' : '拒绝生产部署？'),
    content: <Typography.Text code>{item.release_image_digest ?? item.release_id}</Typography.Text>,
    okButtonProps: { danger: true },
    onOk: () => review.mutateAsync(approve),
  })
  const cancel = useMutation({ mutationFn: () => cancelDeployment(projectId, item.id), async onSuccess() { await refresh(); void message.success(english ? 'Cancellation requested' : '已请求取消') }, onError(error) { void message.error(error.message) } })
  const retry = useMutation({ mutationFn: () => retryDeployment(projectId, item.id), async onSuccess(deployment) { await refresh(); void message.success(deployment.status === 'pending_approval' ? (english ? 'Retry awaiting approval' : '重试已提交审批') : (english ? 'Retry queued' : '重试已进入队列')) }, onError(error) { void message.error(error.message) } })
  const rollback = useMutation({ mutationFn: () => rollbackDeployment(projectId, item.id, rollbackReleaseId ?? ''), async onSuccess(deployment) { setRollbackOpen(false); setRollbackReleaseId(undefined); await refresh(); void navigate(`/projects/${projectId}/deployments?deployment_id=${deployment.id}`); void message.success(deployment.status === 'pending_approval' ? (english ? 'Rollback awaiting approval' : '回滚已提交审批') : (english ? 'Rollback queued' : '回滚已进入队列')) }, onError(error) { void message.error(error.message) } })
  const active = ['pending_approval', 'queued', 'preparing', 'deploying'].includes(item.status)
  return <Space size="small" wrap>
    {pending && item.requested_by === user?.id && <Tag>{english ? 'Waiting for another reviewer' : '等待他人审批'}</Tag>}
    {pending && canMaintain && item.requested_by !== user?.id && <>
      <Button size="small" type="primary" disabled={review.isPending} onClick={() => confirmReview(true)}>{english ? 'Approve' : '批准'}</Button>
      <Button size="small" danger disabled={review.isPending} onClick={() => confirmReview(false)}>{english ? 'Reject' : '拒绝'}</Button>
    </>}
    {canDevelop && active && <Button size="small" danger loading={cancel.isPending} onClick={() => modal.confirm({ title: english ? 'Cancel this Deployment?' : '取消此部署？', content: english ? 'The deployment will stop. Its history will remain available.' : '部署会停止，历史记录仍会保留。', okButtonProps: { danger: true }, onOk: () => cancel.mutateAsync() })}>{english ? 'Cancel' : '取消'}</Button>}{canDevelop && item.status === 'failed' && <Button size="small" loading={retry.isPending} onClick={() => modal.confirm({ title: english ? 'Retry as a new Deployment?' : '创建新的重试部署？', onOk: () => retry.mutateAsync() })}>{english ? 'Retry' : '重试'}</Button>}{canMaintain && ['succeeded', 'failed', 'canceled'].includes(item.status) && rollbackReleases.length > 0 && <Button size="small" onClick={() => setRollbackOpen(true)}>{english ? 'Rollback' : '回滚'}</Button>}<Modal open={rollbackOpen} title={english ? 'Select a previously successful Release' : '选择此前成功的发布版本'} onCancel={() => { setRollbackOpen(false); setRollbackReleaseId(undefined) }} onOk={() => rollback.mutate()} okButtonProps={{ disabled: !rollbackReleaseId, loading: rollback.isPending }}><Select searchable style={{ width: '100%' }} value={rollbackReleaseId} onChange={setRollbackReleaseId} options={rollbackReleases} /><Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>{english ? 'Rollback creates a new deployment using the selected Release.' : '回滚会使用所选发布版本创建一次新部署。'}</Typography.Paragraph></Modal></Space>
}

export function Routes({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const [search, setSearch] = useSearchParams()
  const app = search.get('application_id') ?? ''
  const env = search.get('environment_id') ?? ''
  const scoped = (row: { application_id: string, environment_id: string }) => (!app || row.application_id === app) && (!env || row.environment_id === env)
  const selectedRouteId = search.get('application_route_id') ?? ''
  const query = useQuery(routesQuery(projectId))
  const selectedRoute = useQuery(routeQuery(projectId, selectedRouteId))
  const applications = useQuery(applicationsQuery(projectId))
  const environments = useQuery(environmentsQuery(projectId))
  const targets = useQuery(targetsQuery(projectId))
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ApplicationRoute>()
  const [form] = Form.useForm<ApplicationRouteRequest>()
  const applicationId = Form.useWatch('application_id', form)
  const selectedEnvironmentId = Form.useWatch('environment_id', form)
  const selectedEnvironment = environments.data?.find((item) => item.id === selectedEnvironmentId)
  const create = useMutation({ mutationFn: (body: ApplicationRouteRequest) => createApplicationRoute(projectId, body), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'routes') }); void message.success(english ? 'Application Route created' : '应用路由已创建') }, onError(error) { void message.error(error.message) } })
  const update = useMutation({ mutationFn: (body: ApplicationRouteRequest) => updateApplicationRoute(projectId, editing?.id ?? '', { ...body, expected_version: editing?.version ?? 0 }), async onSuccess() { setOpen(false); setEditing(undefined); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'routes') }); void message.success(english ? 'Route revision queued' : '路由新版本已进入队列') }, onError(error) { void message.error(error.message) } })
  const remove = useMutation({ mutationFn: (id: string) => deleteApplicationRoute(projectId, id), async onSuccess() { await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'routes') }); void message.success(english ? 'Route retirement started' : '路由退役已开始') }, onError(error) { void message.error(error.message) } })
  const beginCreate = () => { setEditing(undefined); form.resetFields(); form.setFieldsValue({ tls_mode: 'automatic', ...(app && { application_id: app }), ...(env && { environment_id: env }) }); setOpen(true) }
  const beginEdit = (item: ApplicationRoute) => { setEditing(item); form.setFieldsValue({ application_id: item.application_id, environment_id: item.environment_id, runtime_target_id: item.runtime_target_id, hostname: item.hostname, port_name: item.port_name, tls_mode: item.tls_mode }); setOpen(true) }
  const selectRoute = (id?: string) => setSearchParam(search, setSearch, 'application_route_id', id ?? '')
  const actions = access.canMaintain ? <Button type="primary" icon={<Plus size={15} />} onClick={beginCreate}>{english ? 'Create route' : '创建路由'}</Button> : <Tag>{english ? 'Maintainer required' : '需要维护者权限'}</Tag>
  return <ResourceLayout titleKey="nav.routes" description="Manage public addresses and view their current status." zhDescription="管理应用访问地址并查看当前状态。" query={query} actions={actions}>
    <Table<ApplicationRoute> rowKey="id" pagination={false} dataSource={(query.data ?? []).filter(scoped)} locale={emptyLocale()} columns={[
      { title: english ? 'Hostname' : '主机名', dataIndex: 'hostname', render: (value: string, item) => <Typography.Link href={`${item.tls_mode === 'automatic' ? 'https' : 'http'}://${value}`} target="_blank" rel="noreferrer">{value} <ExternalLink size={12} /></Typography.Link> },
      { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => statusTag(value, english) },
      { title: english ? 'Application' : '应用', dataIndex: 'application_id', width: 135, render: (value: string) => resourceName(applications.data, value, english ? 'Application unavailable' : '应用信息不可用') },
      { title: english ? 'Target' : '运行目标', dataIndex: 'runtime_target_id', ellipsis: true, render: (value: string) => resourceName(targets.data, value, english ? 'Target unavailable' : '运行目标不可用') },
      { title: english ? 'Revision' : '版本', dataIndex: 'revision' },
      { title: english ? 'Observed' : '观测时间', render: (_, item) => item.observation ? dateTime(item.observation.observed_at) : '—' },
      { title: '', render: (_, item) => <Space size="small"><Button size="small" onClick={() => selectRoute(item.id)}>{english ? 'Details' : '详情'}</Button>{access.canMaintain && item.status !== 'retiring' && item.status !== 'retired' ? <><Button size="small" onClick={() => beginEdit(item)}>{english ? 'Edit' : '编辑'}</Button><Button danger size="small" loading={remove.isPending && remove.variables === item.id} onClick={() => modal.confirm({ title: english ? `Retire ${item.hostname}?` : `退役 ${item.hostname}？`, content: english ? 'Admission closes before the gateway transaction. Cleanup may continue asynchronously.' : '准入会先关闭，网关清理可能异步继续。', okButtonProps: { danger: true }, onOk: () => remove.mutateAsync(item.id) })}>{english ? 'Retire' : '退役'}</Button></> : null}</Space> },
    ]} />
    <Drawer title={english ? 'Application route details' : '应用路由详情'} open={Boolean(selectedRouteId)} size={560} destroyOnHidden onClose={() => selectRoute()}>{selectedRoute.isError ? <Alert type="error" showIcon title={selectedRoute.error.message} /> : selectedRoute.data ? <Descriptions column={1} items={[
      { key: 'id', label: 'ID', children: <Typography.Text code copyable>{selectedRoute.data.id}</Typography.Text> }, { key: 'hostname', label: english ? 'Hostname' : '主机名', children: selectedRoute.data.hostname }, { key: 'status', label: english ? 'Status' : '状态', children: statusTag(selectedRoute.data.status, english) }, { key: 'application', label: english ? 'Application' : '应用', children: resourceName(applications.data, selectedRoute.data.application_id, english ? 'Application unavailable' : '应用信息不可用') }, { key: 'environment', label: english ? 'Environment' : '环境', children: resourceName(environments.data, selectedRoute.data.environment_id, english ? 'Environment unavailable' : '环境信息不可用') }, { key: 'target', label: english ? 'Runtime Target' : '运行目标', children: resourceName(targets.data, selectedRoute.data.runtime_target_id, english ? 'Target unavailable' : '运行目标不可用') }, { key: 'port', label: english ? 'Port name' : '端口名', children: selectedRoute.data.port_name }, { key: 'tls', label: 'TLS', children: enumLabel(selectedRoute.data.tls_mode, english) }, { key: 'revision', label: english ? 'Desired revision' : '期望版本', children: selectedRoute.data.revision }, { key: 'observed', label: english ? 'Observed at' : '观测时间', children: dateTime(selectedRoute.data.observation?.observed_at) }, { key: 'failure', label: english ? 'Failure' : '失败原因', children: selectedRoute.data.failure_code ? enumLabel(selectedRoute.data.failure_code, english) : '—' },
    ]} /> : <Typography.Text type="secondary">{english ? 'Loading route…' : '正在加载应用路由…'}</Typography.Text>}</Drawer>
    <Modal open={open} title={editing ? (english ? 'Create next Route revision' : '创建下一路由版本') : (english ? 'Create managed Application Route' : '创建托管应用路由')} onCancel={() => { setOpen(false); setEditing(undefined); form.resetFields() }} footer={null} destroyOnHidden><Form form={form} layout="vertical" initialValues={{ tls_mode: 'automatic' }} onFinish={(body) => editing ? update.mutate(body) : create.mutate(body)}><Form.Item name="application_id" label={english ? 'Application' : '应用'} rules={[{ required: true }]}><Select remote={{ kind: 'applications', project: projectId }} onChange={() => form.setFieldValue('environment_id', undefined)} disabled={Boolean(editing)} options={(applications.data ?? []).map((item) => ({ value: item.id, label: item.name }))} /></Form.Item><Form.Item name="environment_id" label={english ? 'Environment' : '环境'} rules={[{ required: true }]}><Select remote={{ kind: 'environments', project: projectId, application: applicationId }} disabled={!applicationId || Boolean(editing)} onChange={(value: string) => { if (environments.data?.find((item) => item.id === value)?.stage !== 'development') form.setFieldValue('tls_mode', 'automatic') }} options={(environments.data ?? []).filter(item => item.application_id === applicationId).map((item) => ({ value: item.id, label: `${item.name} · ${enumLabel(item.stage, english)}` }))} /></Form.Item><Form.Item name="runtime_target_id" label={english ? 'Agent Runtime Target' : 'Agent 运行目标'} rules={[{ required: true }]}><Select remote={{ kind: 'targets', project: projectId }} eligibility="readyAgent" disabled={Boolean(editing)} options={(targets.data ?? []).filter((item) => item.connection_mode === 'agent' && item.status === 'ready').map((item) => ({ value: item.id, label: item.name }))} /></Form.Item><Form.Item name="hostname" label={english ? 'Exact hostname' : '精确主机名'} rules={[{ required: true }, { pattern: /^(?=.{1,253}$)(?!-)[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/ }]}><Input placeholder="api.example.com" /></Form.Item><Form.Item name="port_name" label={english ? 'Release port name' : 'Release 端口名'} rules={[{ required: true }, { pattern: /^[a-z][a-z0-9-]{0,31}$/ }]}><Input placeholder="http" /></Form.Item><Form.Item name="tls_mode" label="TLS" rules={[{ required: true }]}><Select disabled={selectedEnvironment?.stage !== 'development'} options={(selectedEnvironment?.stage === 'development' ? ['automatic', 'disabled'] : ['automatic']).map((value) => ({ value, label: enumLabel(value, english) }))} /></Form.Item><Typography.Paragraph type="secondary">{english ? 'Pending means the route is waiting to be configured.' : '待处理表示路由仍在配置中。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={create.isPending || update.isPending}>{editing ? (english ? 'Queue revision' : '提交新版本') : (english ? 'Create pending route' : '创建待处理路由')}</Button></Form></Modal>
  </ResourceLayout>
}
