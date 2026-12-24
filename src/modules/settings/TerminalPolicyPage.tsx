import { Authenticator } from './Authenticator'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Checkbox, Empty, Form, Input, InputNumber, Space, Switch, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { RefreshCw, ShieldCheck } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useParams } from 'react-router-dom'

import { OpsSettings } from './OpsSettings'
import { getOrganizationSettings, getOrganizationTerminalPolicy, getProjectTerminalPolicy, updateOrganizationSettings, updateOrganizationTerminalPolicy, updateProjectTerminalPolicy } from './api'
import type { TerminalPolicy, TerminalPolicyRequest } from './api'
import { managedHostsQuery } from '../hosts/queries'
import { useAuth } from '../identity/AuthContext'
import { useProjectAccess } from '../projects/access'
import { targetsQuery } from '../projects/queries'
import { enumLabel } from '../../shared/ui/enumLabel'

const durationPattern = /^(?:0s|(?=.*[1-9])(?:\d+h)?(?:\d+m)?(?:\d+s)?)$/

export function OrganizationSettingsPage() {
  const { user } = useAuth()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const settings = useQuery({ queryKey: ['organization-settings'], queryFn: getOrganizationSettings })
  const [form] = Form.useForm<{ name: string }>()
  useEffect(() => { if (settings.data) form.setFieldsValue({ name: settings.data.name }) }, [form, settings.data])
  const save = useMutation({
    mutationFn: ({ name }: { name: string }) => updateOrganizationSettings({ name, expected_version: settings.data?.version ?? 0 }),
    async onSuccess(result) {
      form.setFieldsValue({ name: result.name })
      await queryClient.invalidateQueries({ queryKey: ['organization-settings'] })
      void message.success(english ? 'Organization name saved' : '组织名称已保存')
    },
    async onError(error) {
      await queryClient.invalidateQueries({ queryKey: ['organization-settings'] })
      void message.error(error.message)
    },
  })
  return <div className="page-stack">
    <header className="page-heading"><div><p className="page-kicker">{english ? 'Organization · Settings' : '组织 · 设置'}</p><Typography.Title>{english ? 'Organization settings' : '组织设置'}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Manage the organization name and host-terminal access.' : '管理组织名称和主机终端权限。'}</Typography.Paragraph></div><Button icon={<RefreshCw size={15} />} loading={settings.isFetching} onClick={() => void settings.refetch()}>{english ? 'Refresh' : '刷新'}</Button></header>
    <Card title={<Space>{english ? 'Organization profile' : '组织资料'}{settings.data && <Tag>v{settings.data.version}</Tag>}</Space>} loading={settings.isPending}>
      {settings.isError ? <Alert type="error" showIcon title={settings.error.message} /> : <Form className="policy-fields" form={form} layout="vertical" onFinish={(value) => save.mutate(value)}><Form.Item name="name" label={english ? 'Organization name' : '组织名称'} rules={[{ required: true }, { min: 2, max: 80 }]}><Input disabled={user?.role !== 'owner'} maxLength={80} /></Form.Item>{user?.role === 'owner' ? <Button type="primary" htmlType="submit" loading={save.isPending}>{english ? 'Save name' : '保存名称'}</Button> : <Typography.Text type="secondary">{english ? 'Only an Organization Owner can change the name.' : '只有组织 Owner 可以修改名称。'}</Typography.Text>}</Form>}
    </Card>
    {user?.role === 'owner' && <Authenticator key={user.id} english={english} />}
    {user?.role === 'owner' && <OpsSettings english={english}/>}
    {user?.role === 'owner' ? <TerminalPolicyEditor scope="organization" embedded /> : <ReadOnlyBoundary organization />}
  </div>
}

export function ProjectSettingsPage() {
  const { projectId } = useParams()
  if (!projectId) return <Navigate to="/projects" replace />
  return <ProjectSettingsBoundary projectId={projectId} />
}

function ProjectSettingsBoundary({ projectId }: { projectId: string }) {
  const access = useProjectAccess(projectId)
  if (access.isPending) return <Card loading />
  if (!access.canMaintain) return <ReadOnlyBoundary />
  return <TerminalPolicyEditor scope="project" projectId={projectId} />
}

function ReadOnlyBoundary({ organization = false }: { organization?: boolean }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  return <Card><Empty image={<ShieldCheck size={44} />} description={organization ? (english ? 'Only an Organization Owner can view or change host-terminal policy.' : '只有组织 Owner 可以查看或修改主机终端策略。') : (english ? 'Maintainer or Owner permission is required to manage Project terminal policy.' : '管理项目终端策略需要 Maintainer 或 Owner 权限。')} /></Card>
}

function TerminalPolicyEditor({ scope, projectId, embedded = false }: { scope: 'organization' | 'project'; projectId?: string; embedded?: boolean }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const queryKey = ['terminal-policy', scope, projectId ?? 'organization'] as const
  const policy = useQuery({ queryKey, queryFn: () => scope === 'organization' ? getOrganizationTerminalPolicy() : getProjectTerminalPolicy(projectId ?? '') })
  const hosts = useQuery({ ...managedHostsQuery(), enabled: scope === 'organization' })
  const targets = useQuery({ ...targetsQuery(projectId ?? ''), enabled: scope === 'project' && Boolean(projectId) })
  const [form] = Form.useForm<TerminalPolicyRequest>()
  useEffect(() => { if (policy.data) form.setFieldsValue(toRequest(policy.data)) }, [form, policy.data])
  const save = useMutation({ mutationFn: (value: TerminalPolicyRequest) => scope === 'organization' ? updateOrganizationTerminalPolicy(value) : updateProjectTerminalPolicy(projectId ?? '', value), async onSuccess(result) { form.setFieldsValue(toRequest(result)); await queryClient.invalidateQueries({ queryKey }); void message.success(english ? 'Terminal policy version saved' : '终端策略版本已保存') }, onError(error) { void message.error(error.message) } })
  const title = scope === 'organization' ? (english ? 'Host terminal policy' : '主机终端策略') : (english ? 'Container terminal policy' : '容器终端策略')
  const allowedRoles = scope === 'organization' ? ['owner', 'maintainer'] : ['owner', 'maintainer', 'developer']
  if (policy.isError) return <Card><Alert type="error" showIcon title={policy.error.message} action={<Button onClick={() => void policy.refetch()}>{english ? 'Retry' : '重试'}</Button>} /></Card>
  const editor = <>
    <Alert type="warning" showIcon title={english ? 'Policy changes are enforced against active sessions within the backend review interval.' : '策略变更会在后端复核周期内对活动会话生效。'} description={english ? 'Terminal input and output are never persisted. Empty target allowlists mean all otherwise authorized targets in this scope.' : '终端输入输出永不持久化；目标白名单为空表示此范围内所有其他条件已授权的目标。'} />
    <Card loading={policy.isPending} title={<Space><Typography.Title level={2} style={{ margin: 0, fontSize: 16 }}>{title}</Typography.Title>{policy.data && <Tag>v{policy.data.version}</Tag>}</Space>}>
      <Form className="policy-fields" form={form} layout="vertical" onFinish={(value) => save.mutate({ ...value, expected_version: policy.data?.version ?? 0 })}>
        <Form.Item name="enabled" label={english ? 'Policy enabled' : '策略启用'} valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name="allowed_roles" label={english ? 'Allowed roles' : '允许角色'} rules={[{ required: true }]}><Select mode="multiple" options={allowedRoles.map((value) => ({ value, label: enumLabel(value, english) }))} /></Form.Item>
        {scope === 'project' && <><Form.Item name="environment_stages" label={english ? 'Allowed environment stages' : '允许环境阶段'}><Checkbox.Group options={['development', 'staging', 'production'].map((value) => ({ value, label: enumLabel(value, english) }))} /></Form.Item><Form.Item name="runtime_target_ids" label={english ? 'Runtime Target allowlist (empty = all)' : '运行目标白名单（空表示全部）'}><Select mode="multiple" remote={{ kind: 'targets', project: projectId }} options={(targets.data ?? []).map((item) => ({ value: item.id, label: `${item.name} · ${enumLabel(item.status, english)}` }))} /></Form.Item></>}
        {scope === 'organization' && <Form.Item name="managed_host_ids" label={english ? 'Managed Host allowlist (empty = all)' : '受管主机白名单（空表示全部）'}><Select mode="multiple" remote={{ kind: 'hosts' }} options={(hosts.data ?? []).map((item) => ({ value: item.id, label: `${item.name} · ${enumLabel(item.status, english)}` }))} /></Form.Item>}
        <Space align="start" wrap><DurationField name="idle_timeout" label={english ? 'Idle timeout' : '空闲超时'} /><DurationField name="maximum_duration" label={english ? 'Maximum duration' : '最长时长'} /><DurationField name="revocation_grace_period" label={english ? 'Revocation grace' : '撤权宽限'} allowZero /></Space>
        <Space align="start" wrap><Form.Item name="maximum_per_user" label={english ? 'Max per user' : '每用户上限'} rules={[{ required: true }]}><InputNumber min={1} max={10} /></Form.Item><Form.Item name="maximum_per_target" label={english ? 'Max per target' : '每目标上限'} rules={[{ required: true }]}><InputNumber min={1} max={50} /></Form.Item></Space>
        {scope === 'organization' && <><Form.Item name="environment_stages" hidden><Input /></Form.Item><Form.Item name="runtime_target_ids" hidden><Input /></Form.Item></>}{scope === 'project' && <Form.Item name="managed_host_ids" hidden><Input /></Form.Item>}<Form.Item name="expected_version" hidden><InputNumber /></Form.Item>
        <Button type="primary" htmlType="submit" loading={save.isPending}>{english ? `Save from version ${policy.data?.version ?? 0}` : `从版本 ${policy.data?.version ?? 0} 保存`}</Button>
      </Form>
    </Card>
  </>
  if (embedded) return editor
  return <div className="page-stack"><header className="page-heading"><div><p className="page-kicker">{english ? 'Zero-trust terminal · Live API' : '零信任终端 · 实时 API'}</p><Typography.Title>{i18n.t('nav.projectSettings')}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Control who can open terminals, where, and for how long.' : '控制谁能打开终端、可连接哪些目标以及使用时长。'}</Typography.Paragraph></div><Button icon={<RefreshCw size={15} />} onClick={() => void policy.refetch()}>{english ? 'Refresh' : '刷新'}</Button></header>{editor}</div>
}

function DurationField({ name, label, allowZero = false }: { name: 'idle_timeout' | 'maximum_duration' | 'revocation_grace_period'; label: string; allowZero?: boolean }) {
  return <Form.Item name={name} label={label} rules={[{ required: true }, { pattern: durationPattern, message: allowZero ? 'Use 0s or a duration such as 30s, 10m, 1h30m' : 'Use a duration such as 30s, 10m, 1h30m' }]}><Input /></Form.Item>
}

function toRequest(policy: TerminalPolicy): TerminalPolicyRequest {
  return { enabled: policy.enabled, allowed_roles: policy.allowed_roles, environment_stages: policy.environment_stages, runtime_target_ids: policy.runtime_target_ids, managed_host_ids: policy.managed_host_ids, idle_timeout: policy.idle_timeout, maximum_duration: policy.maximum_duration, maximum_per_user: policy.maximum_per_user, maximum_per_target: policy.maximum_per_target, revocation_grace_period: policy.revocation_grace_period, expected_version: policy.version }
}
