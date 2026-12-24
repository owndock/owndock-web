import { platformOptions } from './platforms'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Form, Input, Modal, Segmented, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { createRegistryCredential, createRepositoryCredential, importInternalRegistryImage, issueInternalRegistryCredential } from './api'
import type { Artifact, CreateRegistryCredentialRequest, CreateRepositoryCredentialRequest, ImportInternalRegistryImageRequest, InternalRegistryCredential, InternalRegistryImage, IssueInternalRegistryCredentialRequest, RegistryCredential, RepositoryCredential } from './api'
import { applicationsQuery, artifactsQuery, internalRegistryImagesQuery, internalRegistryQuery, projectKeys, registryCredentialsQuery, repositoryCredentialsQuery } from './queries'
import { useProjectAccess } from './access'
import { RegistryCleanup } from './RegistryCleanup'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import { enumLabel } from '../../shared/ui/enumLabel'
import { ResourceLayout, type ResourceQuery } from './ResourceLayout'
import { resourceName, dateTime, emptyLocale } from './resourceHelpers'

export function InternalRegistry({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const query = useQuery(internalRegistryQuery(projectId))
  const artifacts = useQuery(artifactsQuery(projectId))
  const [filter, setFilter] = useState('')
  const images = useQuery(internalRegistryImagesQuery(projectId))
  const applications = useQuery(applicationsQuery(projectId))
  const matches = artifacts.data?.filter(item => [item.image_digest, item.target_platform, item.image_repository,
    applications.data?.find(a => a.id === item.application_id)?.name].some(value => value?.toLowerCase().includes(filter.trim().toLowerCase())))
  const [open, setOpen] = useState(false)
  const [credential, setCredential] = useState<InternalRegistryCredential>()
  const [importCandidate, setImportCandidate] = useState<InternalRegistryImage>()
  const [form] = Form.useForm<Pick<IssueInternalRegistryCredentialRequest, 'repository'>>()
  const [importForm] = Form.useForm<ImportInternalRegistryImageRequest>()
  const issue = useMutation({
    mutationFn: (body: IssueInternalRegistryCredentialRequest) => issueInternalRegistryCredential(projectId, body),
    onSuccess(value) {
      setOpen(false)
      form.resetFields()
      setCredential(value)
      void message.success(english ? 'Short-lived Registry credential issued' : '短期镜像仓库凭据已签发')
    },
    onError(error) { void message.error(error.message) },
  })
  const importImage = useMutation({
    mutationFn: (body: ImportInternalRegistryImageRequest) => importInternalRegistryImage(projectId, importCandidate?.event_id ?? '', body),
    async onSuccess(item) {
      setImportCandidate(undefined)
      importForm.resetFields()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'internal-registry', 'images'] }),
        queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'artifacts') }),
      ])
      void message.success(english ? 'Image imported and evidence jobs queued' : '镜像已导入，证据任务已排队')
      if (item.artifact_id) void navigate(`/projects/${projectId}/artifacts/${item.artifact_id}`)
    },
    onError(error) { void message.error(error.message) },
  })
  const enabled = query.data?.enabled === true
  const actions = enabled && access.canDevelop
    ? <Button type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Upload an image' : '上传镜像'}</Button>
    : enabled ? <Tag>{english ? 'Viewer is read only' : '查看者只读'}</Tag> : null
  const imageReference = credential ? `${credential.server}/${credential.repository}:TAG` : ''
  return <ResourceLayout titleKey="nav.registry" description="Find images recorded by this project and trace them back to a build." zhDescription="查看项目记录的镜像，追溯对应的构建和制品。" query={query} actions={actions} refreshing={query.isFetching || images.isFetching || artifacts.isFetching} onRefresh={() => Promise.all([query.refetch(), images.refetch(), artifacts.refetch()])}>
    <Card className="registry-images" title={english ? 'Project images' : '项目镜像'} extra={<Input.Search allowClear placeholder={english ? 'Application, image or digest' : '搜索应用、镜像或摘要'} onChange={e => setFilter(e.target.value)} />}>
      {artifacts.isError ? <Alert type="error" title={artifacts.error.message} /> :
        <Table<Artifact> rowKey="id" dataSource={matches ?? []} loading={artifacts.isPending} scroll={{ x: 900 }} pagination={{ pageSize: 10 }} columns={[
          { title: english ? 'Application' : '应用', render: (_, item) => resourceName(applications.data, item.application_id, '—') },
          { title: english ? 'Image' : '镜像', render: (_, item) => <Space orientation="vertical" size={0}><strong>{item.image_repository}</strong><Typography.Text code copyable={{ text: item.image_digest }}>{item.image_digest.split('@').pop()?.slice(0, 20)}…</Typography.Text></Space> },
          { title: english ? 'Platform' : '平台', dataIndex: 'target_platform' },
          { title: english ? 'Recorded' : '登记时间', dataIndex: 'created_at', render: dateTime, defaultSortOrder: 'descend', sorter: (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) },
          { title: english ? 'Details' : '详情', render: (_, item) => <Space>
            {item.build_id && <Button size="small" onClick={() => void navigate(`/projects/${projectId}/builds/${item.build_id}`)}>{english ? 'Build' : '构建'}</Button>}
            <Button size="small" onClick={() => void navigate(`/projects/${projectId}/artifacts/${item.id}`)}>{english ? 'Artifact' : '制品'}</Button>
          </Space> },
        ]} />}
    </Card>
    {!enabled ? <Alert type="info" showIcon title={english ? 'Built-in registry disabled' : '内置镜像仓库未启用'} description={english ? 'Manage external registries under Integrations & credentials.' : '可在“集成与凭据”中管理外部镜像仓库。'} /> : <div className="registry-overview-grid">
      <Card title={english ? 'Project namespace' : '项目命名空间'}><Space orientation="vertical" size={10}><Typography.Text type="secondary">{english ? 'Registry endpoint' : '仓库地址'}</Typography.Text><Typography.Text code copyable>{query.data?.server}</Typography.Text><Typography.Text type="secondary">{english ? 'Reserved namespace' : '保留命名空间'}</Typography.Text><Typography.Text code copyable>{query.data?.namespace}</Typography.Text></Space></Card>
      <Card title={english ? 'Security model' : '安全模型'}><Space orientation="vertical" size={8}><Typography.Text>{english ? 'Credentials are limited to one exact repository and expire automatically.' : '凭据只允许访问一个精确仓库，并会自动过期。'}</Typography.Text><Typography.Text type="secondary">{english ? `Credential lifetime: ${query.data?.credential_ttl_seconds ?? 0}s · Bearer token: ${query.data?.token_ttl_seconds ?? 0}s` : `凭据有效期：${query.data?.credential_ttl_seconds ?? 0} 秒 · Bearer Token：${query.data?.token_ttl_seconds ?? 0} 秒`}</Typography.Text><Typography.Text type="secondary">{english ? 'Delete and catalog permissions are never issued.' : '系统永不签发删除与全局目录权限。'}</Typography.Text></Space></Card>
    </div>}
    {enabled && access.canMaintain && <RegistryCleanup key={projectId} projectId={projectId} english={english} />}
    {enabled && <Card title={english ? 'Pushed images and Application assignment' : '已推送镜像与应用绑定'} extra={<Tag>{images.data?.length ?? 0}</Tag>}>
      {images.isError ? <Alert type="error" showIcon title={images.error.message} /> : <Table<InternalRegistryImage> rowKey="event_id" loading={images.isPending} pagination={{ pageSize: 10, hideOnSinglePage: true }} dataSource={images.data ?? []} locale={emptyLocale()} scroll={{ x: 1080 }} columns={[
        { title: english ? 'Repository / tag' : '仓库 / 标签', width: 260, render: (_, item) => <span className="registry-image-name"><strong title={item.repository}>{item.repository}</strong><small>{item.tag || (english ? 'digest push' : '摘要推送')}{item.tag_removed && <Tag>{english ? 'Tag removed' : '标签已删除'}</Tag>}</small></span> },
        { title: 'Digest', dataIndex: 'digest', width: 190, render: (value: string) => <Typography.Text code copyable>{value.slice(0, 24)}…</Typography.Text> },
        { title: english ? 'Media type' : '清单类型', dataIndex: 'media_type', width: 180, ellipsis: true },
        { title: english ? 'Size' : '大小', dataIndex: 'size', width: 90, render: (value: number) => `${new Intl.NumberFormat(i18n.resolvedLanguage).format(value)} B` },
        { title: english ? 'Pushed' : '推送时间', dataIndex: 'pushed_at', width: 170, render: dateTime },
        { title: english ? 'Assignment' : '应用归属', width: 190, render: (_, item) => item.artifact_id ? <Button type="link" onClick={() => void navigate(`/projects/${projectId}/artifacts/${item.artifact_id}`)}>{english ? 'Open imported Artifact' : '打开已导入制品'}</Button> : access.canDevelop ? <Button size="small" disabled={!applications.data?.length} onClick={() => { setImportCandidate(item); importForm.setFieldsValue({ target_platform: 'linux/amd64' }) }}>{english ? 'Assign Application' : '绑定应用'}</Button> : <Tag>{english ? 'Unassigned' : '未绑定'}</Tag> },
      ]} />}
      <Typography.Paragraph type="secondary" style={{ margin: '12px 0 0' }}>{english ? 'A Registry event proves the immutable manifest was stored. Assignment re-fetches that exact digest with a fresh Project-scoped pull credential and queues SBOM, vulnerability and signature evidence.' : 'Registry 事件证明不可变清单已写入；绑定时会使用新签发的项目级拉取凭据重新读取精确摘要，并排队 SBOM、漏洞与签名证据任务。'}</Typography.Paragraph>
    </Card>}
    <Modal open={open} title={english ? 'Issue upload credential' : '签发上传凭据'} footer={null} destroyOnHidden onCancel={() => setOpen(false)}><Form form={form} layout="vertical" onFinish={(body) => issue.mutate({ ...body, actions: ['pull', 'push'] })}><Form.Item name="repository" label={english ? 'Repository path' : '仓库路径'} rules={[{ required: true }, { pattern: /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*){0,7}$/, message: english ? 'Use lowercase OCI path components only' : '仅可使用小写 OCI 路径分段' }]}><Input addonBefore={`${query.data?.namespace ?? ''}/`} placeholder="team/api" autoComplete="off" /></Form.Item><Alert type="warning" showIcon title={english ? 'The password is shown once after creation.' : '密码只会在创建后显示一次。'} /><Button block type="primary" htmlType="submit" loading={issue.isPending} style={{ marginTop: 18 }}>{english ? 'Issue credential' : '签发凭据'}</Button></Form></Modal>
    <Modal open={Boolean(credential)} width={720} title={english ? 'Upload credential — copy it now' : '上传凭据——请立即复制'} onCancel={() => setCredential(undefined)} footer={<Button type="primary" onClick={() => setCredential(undefined)}>{english ? 'I saved it' : '我已保存'}</Button>} mask={{ closable: false }} closable={false}>
      {credential && <Space orientation="vertical" size={14} style={{ width: '100%' }}><Alert type="warning" showIcon title={english ? `Expires ${formatAppDateTime(credential.expires_at)}` : `有效期至 ${formatAppDateTime(credential.expires_at)}`} description={english ? 'OwnDock cannot recover this password. Do not put it directly in shell history.' : 'OwnDock 无法恢复此密码；请勿把密码直接写入 Shell 历史。'} /><div className="registry-command"><small>1 · docker login</small><Typography.Text code copyable={{ text: `docker login ${credential.server} --username ${credential.username} --password-stdin` }}>{`docker login ${credential.server} --username ${credential.username} --password-stdin`}</Typography.Text></div><div className="registry-command"><small>{english ? 'PASSWORD · paste into stdin' : '密码 · 粘贴至标准输入'}</small><Typography.Text code copyable={{ text: credential.password }}>{credential.password}</Typography.Text></div><div className="registry-command"><small>2 · docker tag</small><Typography.Text code copyable={{ text: `docker tag SOURCE_IMAGE:TAG ${imageReference}` }}>{`docker tag SOURCE_IMAGE:TAG ${imageReference}`}</Typography.Text></div><div className="registry-command"><small>3 · docker push</small><Typography.Text code copyable={{ text: `docker push ${imageReference}` }}>{`docker push ${imageReference}`}</Typography.Text></div></Space>}
    </Modal>
    <Modal open={Boolean(importCandidate)} title={english ? 'Assign image to an Application' : '将镜像绑定到应用'} footer={null} destroyOnHidden onCancel={() => { setImportCandidate(undefined); importForm.resetFields() }}>
      <Form form={importForm} layout="vertical" onFinish={(body) => importImage.mutate(body)}>
        <Alert type="info" showIcon title={importCandidate?.repository} description={importCandidate ? `${importCandidate.digest.slice(0, 28)}…${importCandidate.tag ? ` · ${importCandidate.tag}` : ''}` : undefined} />
        <Form.Item name="application_id" label={english ? 'Application' : '应用'} rules={[{ required: true }]} style={{ marginTop: 18 }}><Select remote={{ kind: 'applications', project: projectId }} loading={applications.isPending} options={(applications.data ?? []).map((item) => ({ value: item.id, label: item.name }))} /></Form.Item>
        <Form.Item name="target_platform" label={english ? 'Target platform' : '目标平台'} rules={[{ required: true }]}><Select options={platformOptions} /></Form.Item>
        <Typography.Paragraph type="secondary">{english ? 'This event can be assigned only once. The immutable digest, not its tag, becomes the deployable Artifact.' : '每个事件只能绑定一次；可部署制品使用不可变摘要，而不是 Tag。'}</Typography.Paragraph>
        <Button block type="primary" htmlType="submit" loading={importImage.isPending}>{english ? 'Verify digest and import' : '验证摘要并导入'}</Button>
      </Form>
    </Modal>
  </ResourceLayout>
}

export function Credentials({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const access = useProjectAccess(projectId)
  const registries = useQuery(registryCredentialsQuery(projectId))
  const repositories = useQuery(repositoryCredentialsQuery(projectId))
  const [kind, setKind] = useState<'registry' | 'repository'>('registry')
  const [open, setOpen] = useState(false)
  type CredentialForm = { name: string; server?: string; authentication_mode?: 'anonymous' | 'basic'; username?: string; password_ref?: string; type?: 'ssh_deploy_key' | 'https_access_token'; secret_ref?: string; public_key_fingerprint?: string }
  const [form] = Form.useForm<CredentialForm>()
  const authenticationMode = Form.useWatch('authentication_mode', form)
  const repositoryType = Form.useWatch('type', form)
  const createRegistry = useMutation({ mutationFn: (body: CreateRegistryCredentialRequest) => createRegistryCredential(projectId, body), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'registry-credentials') }); void message.success(english ? 'Registry credential registered' : 'Registry 凭据已登记') }, onError(error) { void message.error(error.message) } })
  const createRepository = useMutation({ mutationFn: (body: CreateRepositoryCredentialRequest) => createRepositoryCredential(projectId, body), async onSuccess() { setOpen(false); form.resetFields(); await queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'repository-credentials') }); void message.success(english ? 'Repository credential registered' : '仓库凭据已登记') }, onError(error) { void message.error(error.message) } })
  const submitCredential = (value: CredentialForm) => {
    if (kind === 'registry') createRegistry.mutate({ name: value.name, server: value.server ?? '', authentication_mode: value.authentication_mode ?? 'anonymous', ...(value.authentication_mode === 'basic' ? { username: value.username ?? '', password_ref: value.password_ref ?? '' } : {}) })
    else createRepository.mutate({ name: value.name, type: value.type ?? 'https_access_token', secret_ref: value.secret_ref ?? '', ...(value.username ? { username: value.username } : {}), ...(value.public_key_fingerprint ? { public_key_fingerprint: value.public_key_fingerprint } : {}) })
  }
  const combined: ResourceQuery = { isPending: registries.isPending || repositories.isPending, isError: registries.isError || repositories.isError, error: registries.error ?? repositories.error, refetch: async () => { await Promise.all([registries.refetch(), repositories.refetch()]) } }
  const actions = access.canMaintain ? <Button type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Register credential' : '登记凭据'}</Button> : <Tag>{english ? 'Maintainer required' : '需要维护者权限'}</Tag>
  return <ResourceLayout titleKey="nav.credentials" description="Secret-safe credential metadata; secret values are never returned." zhDescription="仅显示安全凭据元数据，绝不返回 Secret 值。" query={combined} actions={actions}><Space orientation="vertical" size="large" style={{ width: '100%' }}><Typography.Title level={4}>Registry</Typography.Title><Table<RegistryCredential> rowKey="id" loading={registries.isPending} pagination={false} dataSource={registries.data ?? []} locale={emptyLocale()} columns={[
    { title: english ? 'Name' : '名称', dataIndex: 'name' }, { title: english ? 'Server' : '服务器', dataIndex: 'server' }, { title: english ? 'Mode' : '模式', dataIndex: 'authentication_mode', render: (value: string) => <Tag>{enumLabel(value, english)}</Tag> }, { title: english ? 'Configured' : '已配置', dataIndex: 'password_configured', render: (value: boolean) => value ? (english ? 'Yes' : '是') : (english ? 'No' : '否') }, { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
  ]} /><Typography.Title level={4}>Repository</Typography.Title><Table<RepositoryCredential> rowKey="id" loading={repositories.isPending} pagination={false} dataSource={repositories.data ?? []} locale={emptyLocale()} columns={[
    { title: english ? 'Name' : '名称', dataIndex: 'name' }, { title: english ? 'Type' : '类型', dataIndex: 'type', render: (value: string) => <Tag>{enumLabel(value, english)}</Tag> }, { title: english ? 'Configured' : '已配置', dataIndex: 'secret_configured', render: (value: boolean) => value ? (english ? 'Yes' : '是') : (english ? 'No' : '否') }, { title: english ? 'Fingerprint' : '指纹', dataIndex: 'public_key_fingerprint', ellipsis: true }, { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
  ]} /></Space><Modal open={open} title={english ? 'Register secret-backed credential' : '登记 Secret 引用凭据'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Segmented block value={kind} onChange={(value) => { const next = value === 'repository' ? 'repository' : 'registry'; setKind(next); form.resetFields(); form.setFieldsValue(next === 'registry' ? { authentication_mode: 'anonymous' } : { type: 'https_access_token' }) }} options={[{ value: 'registry', label: 'Registry' }, { value: 'repository', label: 'Git Repository' }]} /><Form form={form} layout="vertical" style={{ marginTop: 20 }} initialValues={{ authentication_mode: 'anonymous' }} onFinish={submitCredential}><Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, max: 100 }]}><Input /></Form.Item>{kind === 'registry' ? <><Form.Item name="server" label={english ? 'Registry server' : 'Registry 服务器'} rules={[{ required: true }]}><Input placeholder="registry.example.com" /></Form.Item><Form.Item name="authentication_mode" label={english ? 'Authentication' : '认证方式'} rules={[{ required: true }]}><Select options={['anonymous', 'basic'].map((value) => ({ value, label: enumLabel(value, english) }))} /></Form.Item>{authenticationMode === 'basic' && <><Form.Item name="username" label={english ? 'Username' : '用户名'} rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="password_ref" label={english ? 'Password secret reference' : '密码 Secret 引用'} rules={[{ required: true }, { pattern: /^secret:\/\/[a-z0-9][a-z0-9-]{0,62}$/ }]}><Input.Password autoComplete="off" placeholder="secret://registry-password" /></Form.Item></>}</> : <><Form.Item name="type" label={english ? 'Credential type' : '凭据类型'} rules={[{ required: true }]}><Select options={['https_access_token', 'ssh_deploy_key'].map((value) => ({ value, label: enumLabel(value, english) }))} /></Form.Item><Form.Item name="username" label={english ? 'Username (optional)' : '用户名（可选）'}><Input /></Form.Item><Form.Item name="secret_ref" label={english ? 'Secret reference' : 'Secret 引用'} rules={[{ required: true }, { pattern: /^secret:\/\/[a-z0-9][a-z0-9-]{0,62}$/ }]}><Input.Password autoComplete="off" placeholder="secret://git-read-token" /></Form.Item>{repositoryType === 'ssh_deploy_key' && <Form.Item name="public_key_fingerprint" label={english ? 'Public key fingerprint' : '公钥指纹'} rules={[{ pattern: /^SHA256:[A-Za-z0-9+/]{43}$/ }]}><Input placeholder="SHA256:…" /></Form.Item>}</>}<Typography.Paragraph type="secondary">{english ? 'Only external secret references are accepted. Secret material is never returned by the API.' : '仅接受外部 Secret 引用，API 永不返回 Secret 内容。'}</Typography.Paragraph><Button block type="primary" htmlType="submit" loading={createRegistry.isPending || createRepository.isPending}>{english ? 'Register' : '登记'}</Button></Form></Modal></ResourceLayout>
}
