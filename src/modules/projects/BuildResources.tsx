import { QuickDeploy } from './QuickDeploy'
import { platformOptions } from './platforms'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Checkbox, Descriptions, Drawer, Form, Input, InputNumber, Modal, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { createBuildConfiguration, createSourceRepository, probeSourceRepository, registerExternalArtifact, triggerManualBuild, updateBuildConfiguration } from './api'
import type { Artifact, BuildConfiguration, CreateSourceRepositoryRequest, RegisterExternalArtifactRequest, SourceRepository, TriggerManualBuildRequest } from './api'
import { applicationsQuery, artifactsQuery, buildConfigurationQuery, buildConfigurationsQuery, buildsQuery, projectKeys, registryCredentialsQuery, repositoriesQuery, repositoryCredentialsQuery, repositoryQuery } from './queries'
import { useProjectAccess } from './access'
import { pipelineDefaults, pipelineTemplates } from '../templates/pipelines'
import { PipelineEditor } from './PipelineEditor'
import { DeliveryFields } from './DeliveryFields'
import { buildRequest, deliveryValues, type BuildForm } from './delivery'
import { BuildHistory } from './BuildHistory'
import { BuildAutomationModal } from './BuildAutomationModal'
import { enumLabel } from '../../shared/ui/enumLabel'
import { ResourceLayout, type ResourceQuery } from './ResourceLayout'
import { code, resourceName, dateTime, statusTag, emptyLocale, setSearchParam } from './resourceHelpers'

export function Repositories({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const [search, setSearch] = useSearchParams()
  const selectedRepositoryId = search.get('source_repository_id') ?? ''
  const query = useQuery(repositoriesQuery(projectId))
  const selectedRepository = useQuery(repositoryQuery(projectId, selectedRepositoryId))
  const credentials = useQuery(repositoryCredentialsQuery(projectId))
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<CreateSourceRepositoryRequest>()
  const repositoryUrl = Form.useWatch('repository_url', form) ?? ''
  const create = useMutation({ mutationFn: (body: CreateSourceRepositoryRequest) => createSourceRepository(projectId, body), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'repositories') }); void message.success(english ? 'Repository registered' : '代码仓库已登记') }, onError(error) { void message.error(error.message) } })
  const probe = useMutation({ mutationFn: (id: string) => probeSourceRepository(projectId, id), async onSuccess() { await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'repositories') }); void message.success(english ? 'Repository probe completed' : '代码仓库探测完成') }, onError(error) { void message.error(error.message) } })
  const selectRepository = (id?: string) => setSearchParam(search, setSearch, 'source_repository_id', id ?? '')
  const actions = access.canMaintain ? <Button type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Register repository' : '登记代码仓库'}</Button> : <Tag>{english ? 'Maintainer required' : '需要维护者权限'}</Tag>
  return <ResourceLayout titleKey="nav.repositories" description="Approved credential-free repository metadata and probe state." zhDescription="已批准的不含凭据仓库元数据与探测状态。" query={query} actions={actions}><Table<SourceRepository> rowKey="id" loading={query.isPending} pagination={false} dataSource={query.data ?? []} locale={emptyLocale()} columns={[
    { title: english ? 'Name' : '名称', dataIndex: 'name', render: (value: string, item) => <Button type="link" onClick={() => selectRepository(item.id)}>{value}</Button> }, { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => statusTag(value, english) }, { title: english ? 'Repository' : '仓库', dataIndex: 'repository_url', ellipsis: true }, { title: english ? 'Branch' : '分支', dataIndex: 'default_branch', render: code }, { title: english ? 'Protocol' : '协议', dataIndex: 'protocol', render: (value: string) => <Tag>{value}</Tag> }, { title: english ? 'Last probe' : '最近探测', dataIndex: 'last_probed_at', render: dateTime }, { title: '', render: (_, item) => access.canMaintain ? <Button size="small" loading={probe.isPending && probe.variables === item.id} onClick={() => probe.mutate(item.id)}>{english ? 'Probe' : '探测'}</Button> : null },
  ]} /><Drawer title={english ? 'Source repository details' : '源码仓库详情'} open={Boolean(selectedRepositoryId)} size={560} destroyOnHidden onClose={() => selectRepository()}>{selectedRepository.isError ? <Alert type="error" showIcon title={selectedRepository.error.message} /> : selectedRepository.data ? <Descriptions column={1} items={[
    { key: 'id', label: 'ID', children: <Typography.Text code copyable>{selectedRepository.data.id}</Typography.Text> }, { key: 'name', label: english ? 'Name' : '名称', children: selectedRepository.data.name }, { key: 'url', label: 'Repository URL', children: selectedRepository.data.repository_url }, { key: 'branch', label: english ? 'Default branch' : '默认分支', children: <Typography.Text code>{selectedRepository.data.default_branch}</Typography.Text> }, { key: 'protocol', label: english ? 'Protocol' : '协议', children: <Tag>{selectedRepository.data.protocol}</Tag> }, { key: 'status', label: english ? 'Status' : '状态', children: statusTag(selectedRepository.data.status, english) }, { key: 'fingerprint', label: 'SSH host key', children: selectedRepository.data.ssh_host_key_fingerprint ?? '—' }, { key: 'probe', label: english ? 'Last probe' : '最近探测', children: dateTime(selectedRepository.data.last_probed_at) },
  ]} /> : <Typography.Text type="secondary">{english ? 'Loading repository…' : '正在加载源码仓库…'}</Typography.Text>}</Drawer><Modal open={open} title={english ? 'Register source repository' : '登记源码仓库'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Form form={form} layout="vertical" onFinish={(body) => create.mutate(body)}><Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, max: 100 }]}><Input /></Form.Item><Form.Item name="repository_url" label={english ? 'Repository URL' : '仓库地址'} rules={[{ required: true, max: 2048 }]}><Input placeholder="https://git.example.com/team/service.git" /></Form.Item><Form.Item name="default_branch" label={english ? 'Default branch' : '默认分支'} rules={[{ required: true, max: 255 }]}><Input placeholder="main" /></Form.Item><Form.Item name="credential_id" label={english ? 'Repository credential (optional)' : '仓库凭据（可选）'}><Select remote={{ kind: 'credentials', project: projectId }} allowClear options={(credentials.data ?? []).map((item) => ({ value: item.id, label: `${item.name} · ${item.type}` }))} /></Form.Item>{(repositoryUrl.startsWith('ssh://') || /^[^@]+@[^:]+:/.test(repositoryUrl)) && <Form.Item name="ssh_host_key_fingerprint" label={english ? 'Pinned SSH host key' : '固定 SSH 主机公钥'} rules={[{ required: true }, { pattern: /^SHA256:[A-Za-z0-9+/]{43}$/ }]}><Input placeholder="SHA256:…" /></Form.Item>}<Typography.Paragraph type="secondary">{english ? 'Credentials embedded in URLs, insecure protocols, local paths, query strings and fragments are rejected by the API.' : 'API 会拒绝 URL 内嵌凭据、不安全协议、本地路径、查询参数和片段。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Register' : '登记'}</Button></Form></Modal></ResourceLayout>
}

function BuildSchedule({ config, english }: { config: BuildConfiguration; english: boolean }) {
  const client = useQueryClient()
  const { message } = App.useApp()
  const [cronMode, setCronMode] = useState(Boolean(config.schedule?.cron))
  const runs = useQuery(buildsQuery(config.project_id))
  const history = runs.data?.filter(b => b.trigger_source === 'schedule' && b.build_configuration_id === config.id).sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 10)
  const save = useMutation({
    mutationFn: (schedule: { ref: string; minutes: number; cron?: string }) => updateBuildConfiguration(config.project_id, config.application_id, config.id, { schedule, expected_version: config.version }),
    onSuccess: async item => {
      await client.invalidateQueries({ queryKey: ['projects', item.project_id, 'applications', item.application_id, 'build-configurations'] })
      void message.success(english ? 'Schedule updated' : '定时构建已更新')
    },
    onError: error => void message.error(error.message),
  })
  return <Form layout="vertical" onFinish={(v: {ref: string; minutes: number; cron: string}) => save.mutate(cronMode ? {ref: v.ref, minutes: 0, cron: v.cron.trim()} : {ref: v.ref, minutes: v.minutes})} initialValues={{ ref: config.schedule?.ref ?? config.allowed_refs[0], minutes: config.schedule?.minutes || 60, cron: config.schedule?.cron ?? '0 1 * * 1-5' }}>
    <Typography.Title level={5}>{english ? 'Scheduled Git build' : '定时构建'}</Typography.Title>
    <Typography.Paragraph>{config.next_build ? (english ? 'Next run · ' : '下次执行 · ') + new Date(config.next_build).toLocaleString(english ? 'en-US' : 'zh-CN') : (english ? 'Disabled' : '未启用')}</Typography.Paragraph>
    <Form.Item name="ref" label={english ? 'Git branch or tag' : 'Git 分支或标签'} rules={[{ required: true }]}><Select searchable options={config.allowed_refs.map(value => ({ value, label: value }))} /></Form.Item>
    <Checkbox checked={cronMode} onChange={e => setCronMode(e.target.checked)}>{english ? 'Use Cron (UTC)' : '使用 Cron 表达式（UTC 时间）'}</Checkbox>
    {cronMode ? <Form.Item name="cron" label="Cron" extra={english ? 'Minute, hour, day, month, weekday. Example 0 1 * * 1-5 runs weekdays at 01:00 UTC.' : '依次填写分、时、日、月、星期。例如 0 1 * * 1-5 表示每周一至周五北京时间 09:00。'} rules={[{required: true, pattern: /^([0-9*,/-]+ +){4}[0-9*,/-]+$/, message: english ? 'Enter five numeric Cron fields.' : '请填写五段数字 Cron 表达式。'}]}><Input maxLength={128} /></Form.Item> :
    <Form.Item name="minutes"  label={english ? 'Interval in minutes' : '间隔分钟数'} rules={[{ required: true }]}><InputNumber min={1} max={43200} precision={0} /></Form.Item>}
    <Typography.Paragraph type="secondary">{english ? 'Builds the latest commit even if unchanged. Existing auto-deployment rules apply.' : '即使代码没有变化，也会构建最新提交，并执行已配置的自动部署。'}</Typography.Paragraph>
    <Space><Button type="primary" loading={save.isPending} htmlType="submit">{config.schedule ? (english ? 'Save schedule' : '保存定时设置') : (english ? 'Enable schedule' : '启用定时构建')}</Button>
      {config.schedule && <Button danger disabled={save.isPending} onClick={() => save.mutate({ ref: '', minutes: 0 })}>{english ? 'Disable schedule' : '关闭定时构建'}</Button>}
    </Space>
    <Typography.Title level={5}>{english ? 'Recent scheduled builds' : '最近的定时构建'}</Typography.Title>
    {runs.isError ? <Alert type="warning" title={runs.error.message} /> : <Table size="small" rowKey="id" loading={runs.isPending} pagination={false} dataSource={history} columns={[
      { title: english ? 'Created' : '创建时间', render: (_, b) => <Link to={'/projects/' + config.project_id + '/builds/' + b.id}>{dateTime(b.created_at)}</Link> },
      { title: english ? 'Status' : '状态', render: (_, b) => statusTag(b.status, english) },
    ]} />}
  </Form>
}

export function BuildConfigurations({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const applications = useQuery(applicationsQuery(projectId))
  const repositories = useQuery(repositoriesQuery(projectId))
  const registries = useQuery(registryCredentialsQuery(projectId))
  const [search, setSearch] = useSearchParams()
  const applicationId = search.get('application_id') ?? (applications.data?.length === 1 ? applications.data[0]?.id ?? '' : '')
  const pipelineTemplate = pipelineTemplates(english).find(item => item.id === search.get('pipeline_template'))
  const selectedConfigurationId = search.get('build_configuration_id') ?? ''
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<BuildConfiguration>()
  const { modal } = App.useApp()
  const restore = useMutation({
    mutationFn: ({ current, version }: { current: BuildConfiguration; version: number }) =>
      updateBuildConfiguration(projectId, current.application_id, current.id, { expected_version: current.version, restore_version: version }),
    onSuccess: async item => {
      await queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'applications', item.application_id, 'build-configurations'] })
      void message.success((english ? 'Restored as v' : '已恢复为新版本 v') + item.version)
    },
    onError: error => void message.error(error.message),
  })
  const [automationConfiguration, setAutomationConfiguration] = useState<BuildConfiguration>()
  const [form] = Form.useForm<BuildForm>()
  const query = useQuery(buildConfigurationsQuery(projectId, applicationId))
  const selectedConfiguration = useQuery(buildConfigurationQuery(projectId, applicationId, selectedConfigurationId))
  const combined: ResourceQuery = { isPending: applications.isPending || (Boolean(applicationId) && query.isPending), isError: applications.isError || query.isError, error: applications.error ?? query.error, refetch: async () => { await Promise.all([applications.refetch(), applicationId ? query.refetch() : Promise.resolve()]) } }
  const create = useMutation({ mutationFn: (value: BuildForm) => createBuildConfiguration(projectId, applicationId, buildRequest(value, access.canMaintain)), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'applications', applicationId, 'build-configurations'] }); void message.success(english ? 'Build Configuration created' : '构建配置已创建') }, onError(error) { void message.error(error.message) } })
  const update = useMutation({ mutationFn: (value: BuildForm) => updateBuildConfiguration(projectId, applicationId, editing?.id ?? '', { expected_version: editing?.version ?? 0, ...buildRequest(value, access.canMaintain) }), async onSuccess() { setOpen(false); setEditing(undefined); form.resetFields(); await queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'applications', applicationId, 'build-configurations'] }); void message.success(english ? 'Build Configuration version updated' : '构建配置版本已更新') }, onError(error) { void message.error(error.message) } })
  const application = applications.data?.find(item => item.id === applicationId)
  const beginCreate = () => {
    const preset = application?.template_snapshot
    setEditing(undefined)
    form.resetFields()
    form.setFieldsValue({
      ...deliveryValues(preset ? { release_runtime_spec: preset.runtime_spec, automatic_deployments: [] } : undefined),
      ...(pipelineTemplate ? pipelineDefaults(pipelineTemplate) : {}),
      dockerfile_path: preset?.dockerfile_path ?? 'Dockerfile',
      context_path: preset?.context_path ?? '.',
      target_platform: 'linux/amd64', timeout_seconds: 1800, max_concurrency: 1, auto_create_release: true,
    })
    setOpen(true)
  }
  const beginEdit = (item: BuildConfiguration) => { setEditing(item); form.resetFields(); form.setFieldsValue({ ...deliveryValues(item), name: item.name, source_repository_id: item.source_repository_id, dockerfile_path: item.dockerfile_path, context_path: item.context_path, allowed_refs: item.allowed_refs.join('\n'), registry_credential_id: item.registry_credential_id, image_repository: item.image_repository, target_platform: item.target_platform, timeout_seconds: item.timeout_seconds, max_concurrency: item.max_concurrency, auto_create_release: item.auto_create_release }); setOpen(true) }
  const selectApplication = (id: string) => { setSearchParam(search, setSearch, 'application_id', id, ['build_configuration_id']); setEditing(undefined); setAutomationConfiguration(undefined); setOpen(false); form.resetFields() }
  const selectConfiguration = (id?: string) => setSearchParam(search, setSearch, 'build_configuration_id', id ?? '')
  const actions = <Space wrap><Select remote={{ kind: 'applications', project: projectId }} value={applicationId || null} onChange={selectApplication} placeholder={english ? 'Select Application' : '选择应用'} style={{ minWidth: 240 }} options={(applications.data ?? []).map((item) => ({ value: item.id, label: item.name }))} />{access.canDevelop && <Button type="primary" icon={<Plus size={15} />} disabled={!application} onClick={beginCreate}>{english ? 'Create configuration' : '创建配置'}</Button>}{access.canMaintain && <QuickDeploy configurations={query.data ?? []} key={applicationId} project={projectId} application={applicationId} title={application?.name ?? applicationId} english={english} />}<BuildAutomationModal projectId={projectId} applicationId={applicationId} configuration={automationConfiguration} open={Boolean(automationConfiguration)} onClose={() => setAutomationConfiguration(undefined)} /></Space>
  return <ResourceLayout titleKey="nav.pipelines" description="Choose Git branches, the image repository and how to deploy successful builds." zhDescription="编排 Git 检查、构建、镜像推送和部署。" query={combined} actions={actions}>
    {pipelineTemplate && <Alert type="info" showIcon className="pipeline-selection"
      title={(english ? 'Pipeline template · ' : '流水线模板 · ') + pipelineTemplate.name}
      description={english ? 'Select an application and create a configuration to use these stages.' : '选择应用后点击「创建配置」，即可带入模板阶段。'}
      action={<Button onClick={() => setSearchParam(search, setSearch, 'pipeline_template', '')}>{english ? 'Clear' : '取消选择'}</Button>} />}
    <Table<BuildConfiguration> className="delivery-table od-pipelines" scroll={{ x: 740 }} rowKey="id" pagination={false} dataSource={query.data ?? []} locale={{ emptyText: applicationId ? (english ? 'No Build Configurations' : '暂无构建配置') : (english ? 'Select an Application' : '请选择应用') }} columns={[
    { title: english ? 'Pipeline' : '流水线', dataIndex: 'name', width: 162, render: (value: string, item) => <>
      <Button type="link" onClick={() => selectConfiguration(item.id)}>{value}</Button>
      <div><Typography.Text type="secondary">v{item.version} · {dateTime(item.updated_at)}</Typography.Text></div>
    </> },
    { title: english ? 'Repository' : '仓库', dataIndex: 'source_repository_id', width: 136,
      render: (value: string) => resourceName(repositories.data, value, english ? 'Repository unavailable' : '仓库信息不可用') },
    { title: english ? 'Delivery path' : '交付流程', render: (_, item) => <>
      <div className="od-path">
        <span>Git</span>
        {item.pipeline?.approval && <span>{english ? 'Approval' : '审批'}</span>}
        {item.pipeline?.checks.map(name => <span key={name}>{item.pipeline?.rules?.[name]?.parallel && '∥ '}{name}</span>)}
        <span>{english ? 'Build' : '构建'}</span>
        <span>{english ? 'Push' : '推送'}</span>
        {item.automatic_deployments.length > 0 && <span>{english ? 'Deploy' : '部署'} × {item.automatic_deployments.length}</span>}
      </div>
      <div>{item.allowed_refs.join(', ')} · {item.target_platform}</div>
      <Typography.Text type="secondary">{item.image_repository}</Typography.Text>
    </> },
    { title: '', width: 196, render: (_, item) => <Space wrap>{access.canDevelop && (access.canMaintain || (!item.schedule && !item.automatic_deployments.some(rule => rule.bindings))) && <Button size="small" onClick={() => beginEdit(item)}>{english ? 'Edit' : '编辑'}</Button>}{access.canMaintain && <Button size="small" onClick={() => setAutomationConfiguration(item)}>{english ? 'Automation' : '自动化'}</Button>}</Space> },
  ]} /><Drawer title={english ? 'Build Configuration details' : '构建配置详情'} open={Boolean(selectedConfigurationId)} size={600} destroyOnHidden onClose={() => selectConfiguration()}>{selectedConfiguration.isError ? <Alert type="error" showIcon title={selectedConfiguration.error.message} /> : selectedConfiguration.data ? <><Descriptions column={1} items={[
    { key: 'id', label: 'ID', children: <Typography.Text code copyable>{selectedConfiguration.data.id}</Typography.Text> }, { key: 'name', label: english ? 'Name' : '名称', children: selectedConfiguration.data.name }, { key: 'version', label: english ? 'Version' : '版本', children: selectedConfiguration.data.version }, { key: 'repository', label: english ? 'Source Repository' : '源码仓库', children: resourceName(repositories.data, selectedConfiguration.data.source_repository_id, english ? 'Repository unavailable' : '仓库信息不可用') }, { key: 'dockerfile', label: 'Dockerfile', children: selectedConfiguration.data.dockerfile_path }, { key: 'context', label: english ? 'Build context' : '构建上下文', children: selectedConfiguration.data.context_path }, { key: 'refs', label: english ? 'Allowed refs' : '允许构建的分支或标签', children: selectedConfiguration.data.allowed_refs.join(', ') }, { key: 'image', label: english ? 'Image repository' : '镜像仓库', children: selectedConfiguration.data.image_repository }, { key: 'platform', label: english ? 'Platform' : '平台', children: <Tag>{selectedConfiguration.data.target_platform}</Tag> }, { key: 'limits', label: english ? 'Limits' : '限制', children: `${selectedConfiguration.data.timeout_seconds}s · ${selectedConfiguration.data.max_concurrency}×` }, { key: 'updated', label: english ? 'Updated' : '更新时间', children: dateTime(selectedConfiguration.data.updated_at) },
  ]} />
    {access.canMaintain && <BuildSchedule key={selectedConfiguration.data.id + selectedConfiguration.data.version} config={selectedConfiguration.data} english={english} />}
    <Typography.Title level={5}>{english ? 'Configuration history' : '配置历史'}</Typography.Title>
    <Typography.Paragraph type="secondary">{english ? 'Up to 20 previous versions. Restoring saves a new version without starting a build.' : '最多保留 20 个历史版本。恢复会生成新版本，不会触发构建。'}</Typography.Paragraph>
    <Table<BuildConfiguration> className="configuration-history" rowKey="version" size="small" pagination={{ pageSize: 5, hideOnSinglePage: true }} dataSource={selectedConfiguration.data.history ?? []}
      columns={[
        { title: english ? 'Version / Updated' : '版本 / 修改时间', render: (_, v) => <>
          <strong>v{v.version}</strong>
          <time dateTime={v.updated_at}>{new Date(v.updated_at).toLocaleString(english ? 'en-US' : 'zh-CN')}</time>
        </> },
        { title: english ? 'Configuration' : '配置', render: (_, v) => <details><summary>{v.name}</summary>
          <div>{v.image_repository}</div>{v.schedule && <div>{v.schedule.ref} · {v.schedule.cron ? v.schedule.cron + ' UTC' : String(v.schedule.minutes) + ' min'}</div>}<div>{v.allowed_refs.join(', ')}</div>
          <div>{v.dockerfile_path} · {v.target_platform} · {v.timeout_seconds}s</div>
          <div>{english ? 'Auto deploy targets' : '自动部署目标'} · {v.automatic_deployments.length}</div>
        </details> },
        { title: '', render: (_, v) => access.canMaintain && <Button size="small" loading={restore.isPending} onClick={() => {
          const current = selectedConfiguration.data
          if (current) modal.confirm({
            title: english ? 'Restore v' + v.version + '?' : '恢复到 v' + v.version + '？',
            content: english ? 'This also restores Git references, registry, schedule and deployment settings.' : '将同时恢复 Git 分支、镜像仓库、定时构建和自动部署设置。',
            onOk: () => restore.mutateAsync({ current, version: v.version }),
          })
        }}>{english ? 'Restore' : '恢复'}</Button> },
      ]} /></> : <Typography.Text type="secondary">{english ? 'Loading configuration…'  : '正在加载构建配置…'}</Typography.Text>}</Drawer><Modal width={800} open={open} title={editing ? (english ? `Update ${editing.name} from v${editing.version}` : `从 v${editing.version} 更新 ${editing.name}`) : (english ? 'Create Build Configuration' : '创建构建配置')} onCancel={() => { setOpen(false); setEditing(undefined); form.resetFields() }} footer={null} forceRender><Form form={form} layout="vertical" onFinish={(value) => editing ? update.mutate(value) : create.mutate(value)}><Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, max: 100 }]}><Input /></Form.Item><Form.Item name="source_repository_id" label={english ? 'Source Repository' : '源码仓库'} rules={[{ required: true }]}><Select remote={{ kind: 'sources', project: projectId }} eligibility="readySource" options={(repositories.data ?? []).filter((item) => item.status === 'ready' || item.id === editing?.source_repository_id).map((item) => ({ value: item.id, label: item.name }))} /></Form.Item><Form.Item name="registry_credential_id" label={english ? 'Registry credential' : 'Registry 凭据'} rules={[{ required: true }]}><Select remote={{ kind: 'registries', project: projectId }} options={(registries.data ?? []).map((item) => ({ value: item.id, label: `${item.name} · ${item.server}` }))} /></Form.Item><Form.Item name="image_repository" label={english ? 'OCI image repository' : 'OCI 镜像仓库'} rules={[{ required: true, max: 255 }]}><Input placeholder="registry.example.com/team/service" /></Form.Item><Space align="start" wrap><Form.Item name="dockerfile_path" label="Dockerfile" rules={[{ required: true }]}><Input style={{ width: 220 }} /></Form.Item><Form.Item name="context_path" label={english ? 'Build context' : '构建上下文'} rules={[{ required: true }]}><Input style={{ width: 160 }} /></Form.Item><Form.Item name="target_platform" label={english ? 'Platform' : '平台'} rules={[{ required: true }]}><Select style={{ width: 150 }} options={platformOptions} /></Form.Item></Space><Form.Item name="allowed_refs" label={english ? 'Allowed refs' : '允许构建的分支或标签'} rules={[{ required: true }, { validator: (_, value?: string) => validateRefs(value, english) }]}><Input.TextArea rows={3} placeholder={'refs/heads/main\nrefs/tags/v1.0.0'} /></Form.Item><Space align="start" wrap><Form.Item name="timeout_seconds" label={english ? 'Timeout seconds' : '超时秒数'} rules={[{ required: true }]}><InputNumber min={60} max={7200} /></Form.Item><Form.Item name="max_concurrency" label={english ? 'Max concurrency' : '最大并发'} rules={[{ required: true }]}><InputNumber min={1} max={4} /></Form.Item><Form.Item name="auto_create_release" valuePropName="checked"><Checkbox disabled={!access.canMaintain && !!editing?.automatic_deployments?.length}>{english ? 'Auto-create Release' : '自动创建版本'}</Checkbox></Form.Item></Space><PipelineEditor english={english} /><DeliveryFields applicationId={applicationId} open={open} projectId={projectId} canMaintain={access.canMaintain} /><Typography.Paragraph type="secondary">{editing ? (english ? 'Optimistic locking creates a new version. Existing Builds keep their immutable snapshot.' : '保存后仅对新构建生效。') : null}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={create.isPending || update.isPending}>{editing ? (english ? 'Create next version' : '创建下一版本') : (english ? 'Create version 1' : '创建版本 1')}</Button></Form></Modal></ResourceLayout>
}

export function Builds({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const query = useQuery(buildsQuery(projectId))
  const applications = useQuery(applicationsQuery(projectId))
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<Omit<TriggerManualBuildRequest, 'idempotency_key'>>()
  const applicationId = Form.useWatch('application_id', form) ?? ''
  const configurations = useQuery(buildConfigurationsQuery(projectId, applicationId))
  const trigger = useMutation({ mutationFn: (value: Omit<TriggerManualBuildRequest, 'idempotency_key'>) => triggerManualBuild(projectId, { ...value, idempotency_key: crypto.randomUUID() }), async onSuccess(build) { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'builds') }); void navigate(`/projects/${projectId}/builds/${build.id}`) }, onError(error) { void message.error(error.message) } })
  const actions = access.canDevelop ? <Button type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Run Build' : '发起构建'}</Button> : <Tag>{english ? 'Read only' : '只读'}</Tag>
  return <ResourceLayout titleKey="nav.builds" description="Track builds from Git checkout to deployment." zhDescription="查看 Git 提交、构建日志和部署结果。" query={query} actions={actions}><BuildHistory projectId={projectId} builds={query.data ?? []} applications={applications.data ?? []} english={english} /><Modal open={open} title={english ? 'Run immutable Build' : '从 Git 发起构建'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Form form={form} layout="vertical" onFinish={(value) => trigger.mutate(value)}><Form.Item name="application_id" label={english ? 'Application' : '应用'} rules={[{ required: true }]}><Select remote={{ kind: 'applications', project: projectId }} onChange={() => form.setFieldValue('build_configuration_id', undefined)} options={(applications.data ?? []).map((item) => ({ value: item.id, label: item.name }))} /></Form.Item><Form.Item name="build_configuration_id" label={english ? 'Build Configuration' : '构建配置'} rules={[{ required: true }]}><Select remote={{ kind: 'configurations', project: projectId, application: applicationId }} disabled={!applicationId} loading={configurations.isPending} options={(configurations.data ?? []).map((item) => ({ value: item.id, label: `${item.name} · v${item.version}` }))} /></Form.Item><Form.Item name="ref" label={english ? 'Git ref' : 'Git 分支或标签'} rules={[{ required: true }, { pattern: /^refs\/(heads|tags)\/\S+$/ }]}><Input placeholder="refs/heads/main" /></Form.Item><Form.Item name="expected_commit_sha" label={english ? 'Expected commit SHA (optional)' : '预期 Commit SHA（可选）'} rules={[{ pattern: /^[0-9a-fA-F]{40}$/ }]}><Input placeholder="40-character SHA" /></Form.Item><Typography.Paragraph type="secondary">{english ? 'The API resolves the exact allowed ref and snapshots the current Build Configuration before enqueueing.' : '仅支持构建配置中允许的分支和标签。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={trigger.isPending}>{english ? 'Resolve and enqueue' : '开始构建'}</Button></Form></Modal></ResourceLayout>
}

export function Artifacts({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const query = useQuery(artifactsQuery(projectId))
  const applications = useQuery(applicationsQuery(projectId))
  const credentials = useQuery(registryCredentialsQuery(projectId))
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<RegisterExternalArtifactRequest>()
  const register = useMutation({ mutationFn: (body: RegisterExternalArtifactRequest) => registerExternalArtifact(projectId, body), async onSuccess(item) { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'artifacts') }); void message.success(english ? 'External Artifact registered and evidence jobs queued' : '外部制品已登记，证据任务已排队'); void navigate(`/projects/${projectId}/artifacts/${item.id}`) }, onError(error) { void message.error(error.message) } })
  const actions = access.canDevelop ? <Button type="primary" icon={<Plus size={15} />} disabled={!applications.data?.length || !credentials.data?.length} onClick={() => setOpen(true)}>{english ? 'Register external Artifact' : '登记外部制品'}</Button> : <Tag>{english ? 'Read only' : '只读'}</Tag>
  return <ResourceLayout titleKey="nav.artifacts" description="Immutable digest-bound OCI artifacts and release state." zhDescription="绑定不可变摘要的 OCI 制品与发布状态。" query={query} actions={actions}><Table<Artifact> rowKey="id" loading={query.isPending} pagination={{ pageSize: 20, hideOnSinglePage: true }} dataSource={query.data ?? []} locale={emptyLocale()} columns={[
    { title: english ? 'Artifact' : '制品', dataIndex: 'id', render: (value: string) => <Button type="link" onClick={() => void navigate(`/projects/${projectId}/artifacts/${value}`)}>{value.slice(0, 12)}</Button> }, { title: english ? 'Repository' : '镜像仓库', dataIndex: 'image_repository', width: 200 }, { title: english ? 'Digest' : '摘要', dataIndex: 'image_digest', ellipsis: true, render: code }, { title: english ? 'Origin' : '来源', dataIndex: 'origin', render: (value: string) => <Tag>{enumLabel(value, english)}</Tag> }, { title: english ? 'Producer' : '生产者', dataIndex: 'producer' }, { title: english ? 'Release' : '发布版本', dataIndex: 'release_status', render: (value: string) => statusTag(value, english) }, { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
  ]} /><Modal open={open} title={english ? 'Register immutable external Artifact' : '登记不可变外部制品'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Form form={form} layout="vertical" initialValues={{ target_platform: 'linux/amd64' }} onFinish={(body) => register.mutate(body)}><Form.Item name="application_id" label={english ? 'Application' : '应用'} rules={[{ required: true }]}><Select remote={{ kind: 'applications', project: projectId }} options={(applications.data ?? []).map((item) => ({ value: item.id, label: item.name }))} /></Form.Item><Form.Item name="registry_credential_id" label={english ? 'Registry credential' : 'Registry 凭据'} rules={[{ required: true }]}><Select remote={{ kind: 'registries', project: projectId }} options={(credentials.data ?? []).map((item) => ({ value: item.id, label: `${item.name} · ${item.server}` }))} /></Form.Item><Form.Item name="image_digest" label={english ? 'Immutable image reference' : '不可变镜像引用'} rules={[{ required: true }, { pattern: /^.+@sha256:[a-f0-9]{64}$/, message: english ? 'Use repository@sha256:<64 lowercase hex characters>' : '请使用 repository@sha256:<64 位小写十六进制摘要>' }]}><Input placeholder="registry.example.com/team/api@sha256:…" /></Form.Item><Form.Item name="target_platform" label={english ? 'Target platform' : '目标平台'} rules={[{ required: true }]}><Select options={platformOptions} /></Form.Item><Form.Item name="producer" label={english ? 'Declared producer' : '申报的生产者'} rules={[{ required: true, max: 200 }]}><Input placeholder="github-actions/team/service" /></Form.Item><Typography.Paragraph type="secondary">{english ? 'OwnDock verifies the exact Registry manifest before persisting it, marks the producer as declared, and queues SBOM, vulnerability and applicable signature evidence jobs. Mutable tags are rejected.' : 'OwnDock 会在持久化前验证精确的 Registry Manifest，将生产者标记为申报值，并排队 SBOM、漏洞及适用的签名证据任务；可变 Tag 会被拒绝。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={register.isPending}>{english ? 'Verify and register' : '验证并登记'}</Button></Form></Modal></ResourceLayout>
}

function validateRefs(value: string | undefined, english: boolean) {
  const refs = value?.split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean) ?? []
  if (refs.length === 0 || refs.length > 32 || new Set(refs).size !== refs.length || refs.some((ref) => !/^refs\/(heads|tags)\/\S+$/.test(ref))) return Promise.reject(new Error(english ? 'Use 1–32 unique full refs/heads/* or refs/tags/* values' : '请输入 1–32 个不重复的完整 refs/heads/* 或 refs/tags/*'))
  return Promise.resolve()
}
