import { TemplateLaunch } from './TemplateLaunch'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Form, Input, Modal, Select, Space, Table, Tag, Typography } from 'antd'
import { ExternalLink, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createApplication, createEnvironment, createRelease, deleteApplication, deleteEnvironment } from './api'
import type { CreateProductApplicationRequest, CreateProjectEnvironmentRequest, ProductApplication, ProjectEnvironment, Release } from './api'
import { applicationsQuery, environmentsQuery, projectKeys, registryCredentialsQuery, releasesQuery } from './queries'
import { templatesQuery } from '../templates/queries'
import { useProjectAccess } from './access'
import { formatReleaseReference, ReleaseReference } from './releaseReference'
import { enumLabel } from '../../shared/ui/enumLabel'
import { ResourceLayout, type ResourceQuery } from './ResourceLayout'
import { code, resourceName, dateTime, emptyLocale, setSearchParam } from './resourceHelpers'

export function Applications({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const query = useQuery(applicationsQuery(projectId))
  const templates = useQuery(templatesQuery())
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useSearchParams()
  const templateId = search.get('template_id')
  const preset = templates.data?.find(item => item.id === templateId)
  const close = () => {
    setOpen(false)
    if (templateId) setSearchParam(search, setSearch, 'template_id', '')
  }
  const [form] = Form.useForm<CreateProductApplicationRequest>()
  const create = useMutation({ mutationFn: (body: CreateProductApplicationRequest) => createApplication(projectId, body), async onSuccess(app, body) { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'applications') }); void message.success(english ? 'Application created' : '应用已创建')
    if (body.template_id) void navigate(`/projects/${projectId}/build-configurations?application_id=${encodeURIComponent(app.id)}`, { replace: Boolean(templateId) })
    else if (templateId) close()
  }, onError(error) { void message.error(error.message) } })
  const retire = useMutation({ mutationFn: (id: string) => deleteApplication(projectId, id), async onSuccess() { await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'applications') }); void message.success(english ? 'Application retirement started' : '应用退役已开始') }, onError(error) { void message.error(error.message) } })
  const actions = access.canDevelop ? <Button type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Create application' : '创建应用'}</Button> : <Tag>{english ? 'Read only' : '只读'}</Tag>
  return <ResourceLayout title="Applications" zhTitle="应用" description="Manage applications and view the template version used to create each one." zhDescription="管理项目应用，查看创建时使用的模板版本。" query={query} actions={actions}>
    <Table<ProductApplication> rowKey="id" pagination={false} dataSource={query.data ?? []} locale={emptyLocale()} columns={[
      { title: english ? 'Name' : '名称', dataIndex: 'name', render: (value: string, item) => <Button type="link" onClick={() => void navigate(`/monitoring/services/${encodeURIComponent(item.id)}?project_id=${encodeURIComponent(projectId)}`)}>{value} <ExternalLink size={12} /></Button> },
      { title: english ? 'Application ID' : '应用 ID', dataIndex: 'id', ellipsis: true, render: code },
      { title: english ? 'Template' : '模板', render: (_, item) => item.template_snapshot ? `${item.template_snapshot.template_id} · v${item.template_snapshot.template_version}` : '—' },
      { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
      { title: '', render: (_, item) => access.canDevelop ? <Button danger size="small" loading={retire.isPending && retire.variables === item.id} onClick={() => modal.confirm({ title: english ? `Retire ${item.name}?` : `退役 ${item.name}？`, content: english ? 'New Release, Build, and Deployment admission closes immediately. Runtime cleanup is durable and immutable history remains.' : '新的 Release、构建与部署准入会立即关闭；运行资源将被持久清理，不可变历史会保留。', okButtonProps: { danger: true }, onOk: () => retire.mutateAsync(item.id) })}>{english ? 'Retire' : '退役'}</Button> : null },
    ]} />
    <Modal open={access.canDevelop && (open || Boolean(preset))} title={english ? 'Create application' : '创建应用'} onCancel={close} footer={null} destroyOnHidden>{preset && access.canMaintain && <TemplateLaunch key={projectId + preset.id} project={projectId} template={preset} english={english} />}<Form clearOnDestroy form={form} layout="vertical" onFinish={(body) => create.mutate(preset ? { ...body, template_id: preset.id } : body)}><Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, min: 2, max: 80 }]}><Input autoFocus /></Form.Item> {preset ? <Form.Item label={english ? 'Template' : '模板'}><Tag>{preset.name[english ? 'en-US' : 'zh-CN']} · v{preset.version}</Tag></Form.Item> : <Form.Item name="template_id"  label={english ? 'Template (optional)' : '模板（可选）'}><Select allowClear loading={templates.isPending} options={(templates.data ?? []).map((item) => ({ value: item.id, label: `${english ? item.name['en-US'] : item.name['zh-CN']} · ${item.source === 'built_in' ? (english ? 'built-in' : '内置') : (english ? 'custom' : '自定义')} · v${item.version}` }))} /></Form.Item>}<Typography.Paragraph type="secondary">{english ? 'Template changes won’t affect this app. Next, configure the Git build.' : '应用会保留当前模板设置。选择模板后，下一步配置 Git 构建。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Create' : '创建'}</Button></Form></Modal>
  </ResourceLayout>
}

export function Releases({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const applications = useQuery(applicationsQuery(projectId))
  const credentials = useQuery(registryCredentialsQuery(projectId))
  const [search, setSearch] = useSearchParams()
  const applicationId = search.get('application_id') ?? ''
  const selectedReleaseId = search.get('release_id') ?? ''
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ image: string; registry_credential_id?: string }>()
  const query = useQuery(releasesQuery(projectId, applicationId))
  const combined: ResourceQuery = { isPending: applications.isPending || (Boolean(applicationId) && query.isPending), isError: applications.isError || query.isError, error: applications.error ?? query.error, refetch: async () => { await Promise.all([applications.refetch(), applicationId ? query.refetch() : Promise.resolve()]) } }
  const create = useMutation({ mutationFn: (body: { image: string; registry_credential_id?: string }) => createRelease(projectId, applicationId, body), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'applications', applicationId, 'releases'] }); void message.success(english ? 'Immutable Release created' : '不可变 Release 已创建') }, onError(error) { void message.error(error.message) } })
  const releaseRows = selectedReleaseId ? (query.data ?? []).filter((item) => item.id === selectedReleaseId) : (query.data ?? [])
  const selectedRelease = query.data?.find((item) => item.id === selectedReleaseId)
  const actions = <Space wrap><Select showSearch optionFilterProp="label" value={applicationId || null} onChange={(value: string) => setSearchParam(search, setSearch, 'application_id', value, ['release_id'])} placeholder={english ? 'Select Application' : '选择应用'} style={{ minWidth: 240 }} options={(applications.data ?? []).map((item) => ({ value: item.id, label: item.name }))} />{selectedReleaseId ? <Tag closable onClose={() => setSearchParam(search, setSearch, 'release_id', '')}>Release · {formatReleaseReference(selectedRelease?.image_digest, english)}</Tag> : null}{access.canDevelop && <Button type="primary" icon={<Plus size={15} />} disabled={!applicationId} onClick={() => setOpen(true)}>{english ? 'Create Release' : '创建 Release'}</Button>}</Space>
  return <ResourceLayout title="Releases" zhTitle="发布版本" description="Immutable digest-pinned runtime releases for one Application." zhDescription="面向单个应用、绑定镜像摘要的不可变运行版本。" query={combined} actions={actions}><Table<Release> rowKey="id" pagination={{ pageSize: 20, hideOnSinglePage: true }} dataSource={releaseRows} locale={{ emptyText: applicationId ? (selectedReleaseId ? (english ? 'Referenced Release is not present in this Application' : '该应用中不存在引用的 Release') : (english ? 'No Releases' : '暂无 Release')) : (english ? 'Select an Application' : '请选择应用') }} columns={[
    { title: english ? 'Release' : '发布版本', dataIndex: 'id', render: (value: string, item) => <ReleaseReference image={item.image_digest} id={value} english={english} /> }, { title: english ? 'Image digest' : '镜像摘要', dataIndex: 'image_digest', ellipsis: true, render: code }, { title: english ? 'Artifact' : '制品', dataIndex: 'source_artifact_id', render: code }, { title: 'CPU', render: (_, item) => `${item.runtime_spec.resources.cpu_milli}m` }, { title: english ? 'Memory' : '内存', render: (_, item) => formatBytes(item.runtime_spec.resources.memory_bytes) }, { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
  ]} /><Modal open={open} title={english ? 'Create immutable Release' : '创建不可变 Release'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Form form={form} layout="vertical" onFinish={(body) => create.mutate(body)}><Form.Item name="image" label={english ? 'Digest-pinned image' : '绑定摘要的镜像'} rules={[{ required: true }, { pattern: /^.+@sha256:[a-f0-9]{64}$/, message: english ? 'Use registry/repository@sha256:<64 lowercase hex>' : '请输入 registry/repository@sha256:<64 位小写十六进制>' }]}><Input placeholder="registry.example.com/team/api@sha256:…" /></Form.Item><Form.Item name="registry_credential_id" label={english ? 'Registry credential (optional)' : 'Registry 凭据（可选）'}><Select allowClear options={(credentials.data ?? []).map((item) => ({ value: item.id, label: `${item.name} · ${item.server}` }))} /></Form.Item><Typography.Paragraph type="secondary">{english ? 'Default bounded CPU and memory are applied. Use Build/Artifact release creation when a richer immutable runtime specification is required.' : '此流程使用默认受限 CPU 与内存。需要更完整不可变运行规格时，请通过 Build/Artifact 创建 Release。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Create Release' : '创建 Release'}</Button></Form></Modal></ResourceLayout>
}

export function Environments({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const [search, setSearch] = useSearchParams()
  const selectedEnvironmentId = search.get('environment_id') ?? ''
  const query = useQuery(environmentsQuery(projectId))
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ name: string; stage: CreateProjectEnvironmentRequest['stage']; variables?: string }>()
  const create = useMutation({ mutationFn: (value: { name: string; stage: CreateProjectEnvironmentRequest['stage']; variables?: string }) => createEnvironment(projectId, { name: value.name, stage: value.stage, ...(value.variables?.trim() ? { variables: parseVariables(value.variables) } : {}) }), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'environments') }); void message.success(english ? 'Environment created' : '环境已创建') }, onError(error) { void message.error(error.message) } })
  const retire = useMutation({ mutationFn: (id: string) => deleteEnvironment(projectId, id), async onSuccess() { await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'environments') }); void message.success(english ? 'Environment retirement started' : '环境退役已开始') }, onError(error) { void message.error(error.message) } })
  const environmentRows = selectedEnvironmentId ? (query.data ?? []).filter((item) => item.id === selectedEnvironmentId) : (query.data ?? [])
  const actions = <Space wrap>{selectedEnvironmentId ? <Tag closable onClose={() => setSearchParam(search, setSearch, 'environment_id', '')}>{english ? 'Environment' : '环境'} · {resourceName(query.data, selectedEnvironmentId, english ? 'Unavailable' : '信息不可用')}</Tag> : null}{access.canMaintain ? <Button type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Create environment' : '创建环境'}</Button> : <Tag>{english ? 'Maintainer required' : '需要维护者权限'}</Tag>}</Space>
  return <ResourceLayout title="Environments" zhTitle="环境" description="Check which variables are available in each environment." zhDescription="查看各环境已配置的变量名。" query={query} actions={actions}>
    <Table<ProjectEnvironment> rowKey="id" pagination={false} dataSource={environmentRows} locale={emptyLocale()} columns={[
      { title: english ? 'Name' : '名称', dataIndex: 'name' },
      { title: english ? 'Stage' : '阶段', dataIndex: 'stage', render: (value: string) => <Tag color={value === 'production' ? 'red' : value === 'staging' ? 'gold' : 'cyan'}>{enumLabel(value, english)}</Tag> },
      { title: english ? 'Variable names' : '变量名', dataIndex: 'variable_keys', render: (value: string[]) => value.length ? value.join(', ') : '—' },
      { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
      { title: '', render: (_, item) => access.canMaintain ? <Button danger size="small" loading={retire.isPending && retire.variables === item.id} onClick={() => modal.confirm({ title: english ? `Retire ${item.name}?` : `退役 ${item.name}？`, content: english ? 'Deployment admission closes immediately and durable runtime cleanup begins.' : '部署准入会立即关闭，并开始持久运行资源清理。', okButtonProps: { danger: true }, onOk: () => retire.mutateAsync(item.id) })}>{english ? 'Retire' : '退役'}</Button> : null },
    ]} />
    <Modal open={open} title={english ? 'Create environment' : '创建环境'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Form form={form} layout="vertical" initialValues={{ stage: 'development' }} onFinish={(value) => create.mutate(value)}><Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, min: 2, max: 80 }]}><Input /></Form.Item><Form.Item name="stage" label={english ? 'Stage' : '阶段'} rules={[{ required: true }]}><Select options={['development', 'staging', 'production'].map((value) => ({ value, label: enumLabel(value, english) }))} /></Form.Item><Form.Item name="variables" label={english ? 'Environment variables (optional)' : '环境变量（可选）'} rules={[{ validator: (_, value?: string) => validateVariables(value, english) }]}><Input.TextArea autoComplete="off" rows={5} placeholder={'PORT=8080\nFEATURE_FLAG=enabled'} /></Form.Item><Typography.Paragraph type="secondary">{english ? 'Only names are shown after creation. For secrets, use a configured reference such as secret://db-password.' : '创建后只显示变量名。密码等敏感值请使用已配置的引用，例如 secret://db-password。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Create' : '创建'}</Button></Form></Modal>
  </ResourceLayout>
}

function parseVariables(value: string) {
  return Object.fromEntries(value.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
    const separator = line.indexOf('=')
    return [line.slice(0, separator).trim(), line.slice(separator + 1)]
  }))
}

function validateVariables(value: string | undefined, english: boolean) {
  if (!value?.trim()) return Promise.resolve()
  const lines = value.split(/\r?\n/).filter((line) => line.trim())
  if (lines.length > 100) return Promise.reject(new Error(english ? 'At most 100 variables' : '最多 100 个变量'))
  const names = new Set<string>()
  for (const line of lines) {
    const separator = line.indexOf('=')
    const name = separator < 0 ? '' : line.slice(0, separator).trim()
    const variableValue = separator < 0 ? '' : line.slice(separator + 1)
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || variableValue.length > 4096 || names.has(name)) return Promise.reject(new Error(english ? 'Use unique KEY=value lines with valid variable names' : '请使用变量名有效且不重复的 KEY=value 行'))
    if (variableValue.startsWith('secret://') && !/^secret:\/\/[a-z0-9][a-z0-9-]{0,62}$/.test(variableValue)) {
      return Promise.reject(new Error(english ? 'Invalid secret reference. Example: secret://db-password' : '密钥引用格式有误，请使用 secret://db-password 这样的格式'))
    }
    names.add(name)
  }
  return Promise.resolve()
}

function formatBytes(value: number) { return value >= 1024 ** 3 ? `${(value / 1024 ** 3).toFixed(1)} GiB` : `${Math.round(value / 1024 ** 2)} MiB` }
