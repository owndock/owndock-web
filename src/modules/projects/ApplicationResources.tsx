import { TemplateLaunch } from './TemplateLaunch'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Form, Input, Modal, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ExternalLink, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createApplication, createEnvironment, createRelease, deleteApplication, deleteEnvironment } from './api'
import type { CreateProductApplicationRequest, CreateProjectEnvironmentRequest, ProductApplication, ProjectEnvironment, Release } from './api'
import { applicationsQuery, environmentsQuery, projectKeys, registryCredentialsQuery, releasesQuery } from './queries'
import { formatBytes } from '../templates/format'
import { templatesQuery } from '../templates/queries'
import { useProjectAccess } from './access'
import { formatReleaseReference, ReleaseReference } from './releaseReference'
import { enumLabel } from '../../shared/ui/enumLabel'
import { ResourceLayout, type ResourceQuery } from './ResourceLayout'
import { code, resourceName, dateTime, emptyLocale, setSearchParam } from './resourceHelpers'

export function Applications({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const locale = english ? 'en-US' : 'zh-CN'
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const query = useQuery(applicationsQuery(projectId))
  const [filter, setFilter] = useState('')
  const term = filter.trim().toLowerCase()
  const matches = (query.data ?? []).filter(app =>
    [app.name, app.id, app.template_snapshot?.template_id].some(value => value?.toLowerCase().includes(term)))
  const templates = useQuery(templatesQuery())
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useSearchParams()
  const templateId = search.get('template_id')
  const [form] = Form.useForm<CreateProductApplicationRequest>()
  const selected = Form.useWatch('template_id', form)
  const preset = templates.data?.find(item => item.id === (templateId || selected))
  const spec = preset?.preset.runtime_spec
  const close = () => {
    setOpen(false)
    if (templateId) setSearchParam(search, setSearch, 'template_id', '')
  }
  const create = useMutation({ mutationFn: (body: CreateProductApplicationRequest) => createApplication(projectId, body), async onSuccess(app, body) { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'applications') }); void message.success(english ? 'Application created' : '应用已创建')
    if (body.template_id) void navigate(`/projects/${projectId}/build-configurations?application_id=${encodeURIComponent(app.id)}`, { replace: Boolean(templateId) })
    else if (templateId) close()
  }, onError(error) { void message.error(error.message) } })
  const retire = useMutation({ mutationFn: (id: string) => deleteApplication(projectId, id), async onSuccess() { await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'applications') }); void message.success(english ? 'Application retirement started' : '应用退役已开始') }, onError(error) { void message.error(error.message) } })
  const actions = access.canDevelop ? <Button type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Create application' : '创建应用'}</Button> : <Tag>{english ? 'Read only' : '只读'}</Tag>
  return <ResourceLayout titleKey="nav.applications" description="Manage applications and view the template version used to create each one." zhDescription="管理项目应用，查看创建时使用的模板版本。" query={query} actions={actions}>
    <div className="application-search control-row">
      <Input allowClear aria-label={english ? 'Search applications' : '搜索应用'}
        placeholder={english ? 'Name, ID or template' : '应用名称、ID 或模板'}
        value={filter} onChange={event => setFilter(event.target.value)} />
      <Typography.Text type="secondary" role="status">{matches.length} / {query.data?.length ?? 0}</Typography.Text>
    </div>
    <Table<ProductApplication> rowKey="id" pagination={false} dataSource={matches}
      locale={term ? { emptyText: english ? 'No matching applications' : '没有匹配的应用' } : emptyLocale()} columns={[
      { title: english ? 'Name' : '名称', dataIndex: 'name', render: (value: string, item) => <Button className="application-link" type="link" onClick={() => void navigate(`/monitoring/services/${encodeURIComponent(item.id)}?project_id=${encodeURIComponent(projectId)}`)}>{value} <ExternalLink size={12} /></Button> },
      { title: english ? 'Environments' : '环境', render: (_, item) => <Button size="small" onClick={() => void navigate(`/projects/${projectId}/environments?application_id=${item.id}`)}>{english ? 'Manage environments' : '管理环境'}</Button> },
      { title: english ? 'Application ID' : '应用 ID', dataIndex: 'id', ellipsis: true, render: code },
      { title: english ? 'Template' : '模板', render: (_, item) => item.template_snapshot ? `${item.template_snapshot.template_id} · v${item.template_snapshot.template_version}` : '—' },
      { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
      { title: '', render: (_, item) => access.canDevelop ? <Button danger size="small" loading={retire.isPending && retire.variables === item.id} onClick={() => modal.confirm({ title: english ? `Retire ${item.name}?` : `退役 ${item.name}？`, content: english ? 'New Release, Build, and Deployment admission closes immediately. Runtime cleanup is durable and immutable history remains.' : '新的 Release、构建与部署准入会立即关闭；运行资源将被持久清理，不可变历史会保留。', okButtonProps: { danger: true }, onOk: () => retire.mutateAsync(item.id) })}>{english ? 'Retire' : '退役'}</Button> : null },
    ]} />
    <Modal open={access.canDevelop && (open || Boolean(templateId))} title={english ? 'Create application' : '创建应用'}
      onCancel={close} footer={null} destroyOnHidden>
      <Form clearOnDestroy form={form} layout="vertical" onFinish={body => {
        if ((templateId || body.template_id) && !preset) return
        create.mutate(preset ? { name: body.name, template_id: preset.id } : { name: body.name })
      }}>
        <Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, min: 2, max: 80 }]}><Input autoFocus /></Form.Item>
        {!templateId && <Form.Item name="template_id" label={english ? 'Template (optional)' : '模板（可选）'}>
          <Select allowClear searchable loading={templates.isPending}
            placeholder={english ? 'Start blank or select a template' : '留空创建空白应用，或选择模板'}
            options={(templates.data ?? []).map(item => ({
              value: item.id, label: item.name[locale] + ' · v' + item.version,
            }))} />
        </Form.Item>}
        {templates.isError && <Alert type="warning" title={english ? 'Cannot load templates' : '模板加载失败'}
          action={<Button onClick={() => void templates.refetch()}>{english ? 'Retry' : '重试'}</Button>} />}
        {templateId && templates.isPending && <Typography.Paragraph>{english ? 'Loading template…' : '正在加载模板…'}</Typography.Paragraph>}
        {(templateId || selected) && !preset && templates.isSuccess && <Alert type="warning" title={english ? 'Template unavailable' : '模板不可用'} />}
        {preset && spec && <section className="template-preview">
          <strong>{preset.name[locale]} · v{preset.version}</strong>
          <span>{preset.description[locale]}</span>
          <span>{preset.preset.dockerfile_path} · {english ? 'Context' : '构建上下文'} {preset.preset.context_path}</span>
          <span>CPU {spec.resources.cpu_milli}m · {formatBytes(spec.resources.memory_bytes)}</span>
          {!!spec.ports.length && <span>{english ? 'Ports' : '端口'} {spec.ports.map(port => port.container_port + '/' + port.protocol).join(', ')}</span>}
          {!!spec.environment_keys.length && <span>{english ? 'Required variables' : '所需变量'} {spec.environment_keys.join(', ')}</span>}
        </section>}
        {preset && <Typography.Paragraph type="secondary">{english ? 'Creating saves this template version and opens Git build settings.' : '创建后保留当前模板版本，并进入 Git 构建配置。'}</Typography.Paragraph>}
        <Button block type="primary" htmlType="submit" loading={create.isPending} disabled={Boolean(templateId || selected) && !preset}>{english ? 'Create' : '创建'}</Button>
      </Form>
      {preset && access.canMaintain && <div className="template-launch">
        <TemplateLaunch key={projectId + preset.id} project={projectId} template={preset} english={english} />
      </div>}
    </Modal>
  </ResourceLayout>
}

export function Releases({ projectId }: { projectId: string }) {
  const navigate = useNavigate()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const applications = useQuery(applicationsQuery(projectId))
  const credentials = useQuery(registryCredentialsQuery(projectId))
  const [search, setSearch] = useSearchParams()
  const applicationId = search.get('application_id') ?? (applications.data?.length === 1 ? applications.data[0]?.id ?? '' : '')
  const selectedReleaseId = search.get('release_id') ?? ''
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ image: string; registry_credential_id?: string }>()
  const query = useQuery(releasesQuery(projectId, applicationId))
  const combined: ResourceQuery = { isPending: applications.isPending || (Boolean(applicationId) && query.isPending), isError: applications.isError || query.isError, error: applications.error ?? query.error, refetch: async () => { await Promise.all([applications.refetch(), applicationId ? query.refetch() : Promise.resolve()]) } }
  const create = useMutation({ mutationFn: (body: { image: string; registry_credential_id?: string }) => createRelease(projectId, applicationId, body), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'applications', applicationId, 'releases'] }); void message.success(english ? 'Immutable Release created' : '不可变 Release 已创建') }, onError(error) { void message.error(error.message) } })
  const releaseRows = selectedReleaseId ? (query.data ?? []).filter((item) => item.id === selectedReleaseId) : (query.data ?? [])
  const selectedRelease = query.data?.find((item) => item.id === selectedReleaseId)
  const actions = <Space wrap><Select remote={{ kind: 'applications', project: projectId }} value={applicationId || null} onChange={(value: string) => setSearchParam(search, setSearch, 'application_id', value, ['release_id'])} placeholder={english ? 'Select Application' : '选择应用'} style={{ minWidth: 240 }} options={(applications.data ?? []).map((item) => ({ value: item.id, label: item.name }))} />{selectedReleaseId ? <Tag closable onClose={() => setSearchParam(search, setSearch, 'release_id', '')}>Release · {formatReleaseReference(selectedRelease?.image_digest, english)}</Tag> : null}{access.canDevelop && <Button type="primary" icon={<Plus size={15} />} disabled={!applicationId} onClick={() => setOpen(true)}>{english ? 'Create Release' : '创建发布版本'}</Button>}</Space>
  return <ResourceLayout titleKey="nav.releases" description="A release fixes the image and runtime settings. You can deploy it to multiple environments." zhDescription="发布版本固定了应用的镜像和运行配置。同一版本可以部署到多个环境。" query={combined} actions={actions}><Table<Release> scroll={{ x: 940 }} rowKey="id" pagination={{ pageSize: 20, hideOnSinglePage: true }} dataSource={releaseRows} locale={{ emptyText: applicationId ? (selectedReleaseId ? (english ? 'Referenced Release is not present in this Application' : '该应用中不存在引用的 Release') : (english ? 'No Releases' : '暂无 Release')) : (english ? 'Select an Application' : '请选择应用') }} columns={[
    { title: english ? 'Release' : '发布版本', dataIndex: 'id', render: (value: string, item) => <ReleaseReference image={item.image_digest} id={value} english={english} /> }, { title: english ? 'Image digest' : '镜像摘要', dataIndex: 'image_digest', ellipsis: true, render: code }, { title: english ? 'Artifact' : '制品', dataIndex: 'source_artifact_id', render: code }, { title: 'CPU', render: (_, item) => item.runtime_spec?.resources?.cpu_milli != null ? `${item.runtime_spec.resources.cpu_milli}m` : '—' }, { title: english ? 'Memory' : '内存', render: (_, item) => item.runtime_spec?.resources?.memory_bytes != null ? formatBytes(item.runtime_spec.resources.memory_bytes) : '—' }, { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
    { title: english ? 'Deployments' : '部署记录', width: 128, render: (_, item) => <Button type="link" onClick={() => void navigate('/projects/' + encodeURIComponent(projectId) + '/deployments?' + new URLSearchParams({ application_id: applicationId, release_id: item.id }).toString())}>{english ? 'View deployments' : '查看部署'}</Button> },
  ]} /><Modal open={open} title={english ? 'Create immutable Release' : '创建发布版本'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Form form={form} layout="vertical" onFinish={(body) => create.mutate(body)}><Form.Item name="image" label={english ? 'Digest-pinned image' : '绑定摘要的镜像'} rules={[{ required: true }, { pattern: /^.+@sha256:[a-f0-9]{64}$/, message: english ? 'Use registry/repository@sha256:<64 lowercase hex>' : '请输入 registry/repository@sha256:<64 位小写十六进制>' }]}><Input placeholder="registry.example.com/team/api@sha256:…" /></Form.Item><Form.Item name="registry_credential_id" label={english ? 'Registry credential (optional)' : 'Registry 凭据（可选）'}><Select remote={{ kind: 'registries', project: projectId }} allowClear options={(credentials.data ?? []).map((item) => ({ value: item.id, label: `${item.name} · ${item.server}` }))} /></Form.Item><Typography.Paragraph type="secondary">{english ? 'Default bounded CPU and memory are applied. Use Build/Artifact release creation when a richer immutable runtime specification is required.' : '此流程使用默认受限 CPU 与内存。需要更完整不可变运行规格时，请通过 Build/Artifact 创建 Release。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Create Release' : '创建 Release'}</Button></Form></Modal></ResourceLayout>
}

export function Environments({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const [search, setSearch] = useSearchParams()
  const applications = useQuery(applicationsQuery(projectId))
  const applicationId = search.get('application_id') ?? (applications.data?.length === 1 ? applications.data[0]?.id ?? '' : '')
  const selectedEnvironmentId = search.get('environment_id') ?? ''
  const query = useQuery(environmentsQuery(projectId, applicationId))
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ name: string; stage: CreateProjectEnvironmentRequest['stage']; variables?: string }>()
  const create = useMutation({ mutationFn: (value: { name: string; stage: CreateProjectEnvironmentRequest['stage']; variables?: string }) => createEnvironment(projectId, { application_id: applicationId, name: value.name, stage: value.stage, ...(value.variables?.trim() ? { variables: parseVariables(value.variables) } : {}) }), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'environments') }); void message.success(english ? 'Environment created' : '环境已创建') }, onError(error) { void message.error(error.message) } })
  const retire = useMutation({ mutationFn: (id: string) => deleteEnvironment(projectId, id), async onSuccess() { await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'environments') }); void message.success(english ? 'Environment retirement started' : '环境退役已开始') }, onError(error) { void message.error(error.message) } })
  const rows = (query.data ?? []).filter(item => (!applicationId || item.application_id === applicationId) && (!selectedEnvironmentId || item.id === selectedEnvironmentId))
  const actions = <Space wrap>
    <Select remote={{ kind: 'applications', project: projectId }} style={{ width: 220 }} value={applicationId || null}
      placeholder={english ? 'Choose application' : '选择应用'} options={(applications.data ?? []).map(a => ({ value: a.id, label: a.name }))}
      onChange={id => setSearchParam(search, setSearch, 'application_id', id, ['environment_id'])} />
    {selectedEnvironmentId && <Button onClick={() => setSearchParam(search, setSearch, 'environment_id', '')}>{english ? 'All environments' : '所有环境'}</Button>}
    {access.canMaintain && <Button disabled={!applications.data?.some(a => a.id === applicationId)} type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Create environment' : '创建环境'}</Button>}
  </Space>
  return <ResourceLayout titleKey="nav.environments" description="Each application has its own environments and variables." zhDescription="每个应用独立管理环境和变量。点击环境名称查看运行情况。" query={query} actions={actions}>
    <Table<ProjectEnvironment> rowKey={item => item.application_id + '/' + item.id} pagination={false} dataSource={rows} scroll={{ x: 780 }} locale={emptyLocale()} columns={[
      { title: english ? 'Application' : '应用', render: (_, item) => resourceName(applications.data, item.application_id, '—') },
      { title: english ? 'Name' : '名称', render: (_, item) => <Button type="link" href={`/monitoring/services/${item.application_id}?project_id=${projectId}&environment_id=${item.id}`}>{item.name}</Button> },
      { title: english ? 'Stage' : '阶段', dataIndex: 'stage', render: (value: string) => <Tag color={value === 'production' ? 'blue' : value === 'staging' ? 'purple' : 'cyan'}>{enumLabel(value, english)}</Tag> },
      { title: english ? 'Variable names' : '变量名', dataIndex: 'variable_keys', render: (value: string[]) => value.length ? <Space size={[4,4]} wrap>{value.map(key => <Tag key={key}>{key}</Tag>)}</Space> : '—'  },
      { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
      { title: '', render: (_, item) => item.legacy_shared ? <Tag>{english ? 'Legacy ID · protected' : '历史共用 ID · 已保护'}</Tag> : access.canMaintain ? <Button danger size="small" loading={retire.isPending && retire.variables === item.id} onClick={() => modal.confirm({ title: english ? `Retire ${item.name}?` : `退役 ${item.name}？`, content: english ? 'Deployment admission closes immediately and durable runtime cleanup begins.' : '部署准入会立即关闭，并开始持久运行资源清理。', okButtonProps: { danger: true }, onOk: () => retire.mutateAsync(item.id) })}>{english ? 'Retire' : '退役'}</Button> : null },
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
