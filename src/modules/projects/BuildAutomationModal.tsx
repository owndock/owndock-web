import { workspaceBase } from '../../shared/config/workspace'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Form, Input, Modal, Select, Space, Table, Tabs, Tag, Typography } from 'antd'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createBuildHook, createBuildTrigger, listBuildHooks, listBuildTriggers, revokeBuildHook, revokeBuildTrigger } from './api'
import type { BuildConfiguration, BuildHook, BuildTrigger, CreateBuildHookRequest } from './api'
import { enumLabel } from '../../shared/ui/enumLabel'

type RefsForm = { name: string; allowed_refs: string }
type HookForm = RefsForm & { provider: CreateBuildHookRequest['provider']; secret_ref: string }

export function BuildAutomationModal({ projectId, applicationId, configuration, open, onClose }: { projectId: string; applicationId: string; configuration: BuildConfiguration | undefined; open: boolean; onClose: () => void }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const configurationId = configuration?.id ?? ''
  const queryKey = ['build-automation', projectId, applicationId, configurationId] as const
  const triggers = useQuery({ queryKey: [...queryKey, 'triggers'], queryFn: () => listBuildTriggers(projectId, applicationId, configurationId), enabled: open && Boolean(configurationId) })
  const hooks = useQuery({ queryKey: [...queryKey, 'hooks'], queryFn: () => listBuildHooks(projectId, applicationId, configurationId), enabled: open && Boolean(configurationId) })
  const [creating, setCreating] = useState<'trigger' | 'hook'>()
  const [oneTimeToken, setOneTimeToken] = useState<{ id: string; token: string }>()
  const [triggerForm] = Form.useForm<RefsForm>()
  const [hookForm] = Form.useForm<HookForm>()
  const parseRefs = (value: string) => value.split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean)
  const created = async () => { await queryClient.invalidateQueries({ queryKey }); setCreating(undefined) }
  const createTrigger = useMutation({ mutationFn: (value: RefsForm) => createBuildTrigger(projectId, applicationId, configurationId, { name: value.name, allowed_refs: parseRefs(value.allowed_refs) }), async onSuccess(result) { setOneTimeToken({ id: result.build_trigger.id, token: result.token }); triggerForm.resetFields(); await created() }, onError(error) { void message.error(error.message) } })
  const createHook = useMutation({ mutationFn: (value: HookForm) => createBuildHook(projectId, applicationId, configurationId, { name: value.name, provider: value.provider, secret_ref: value.secret_ref, allowed_refs: parseRefs(value.allowed_refs) }), async onSuccess() { hookForm.resetFields(); await created(); void message.success(english ? 'Signed Webhook created' : '签名 Webhook 已创建') }, onError(error) { void message.error(error.message) } })
  const revokeTrigger = useMutation({ mutationFn: (id: string) => revokeBuildTrigger(projectId, applicationId, configurationId, id), async onSuccess() { await queryClient.invalidateQueries({ queryKey: [...queryKey, 'triggers'] }) }, onError(error) { void message.error(error.message) } })
  const revokeHook = useMutation({ mutationFn: (id: string) => revokeBuildHook(projectId, applicationId, configurationId, id), async onSuccess() { await queryClient.invalidateQueries({ queryKey: [...queryKey, 'hooks'] }) }, onError(error) { void message.error(error.message) } })
  const confirmRevoke = (kind: 'trigger' | 'hook', id: string) => modal.confirm({ title: english ? `Permanently revoke this ${kind}?` : `永久撤销此${kind === 'trigger' ? '令牌' : ' Webhook'}？`, content: english ? 'This action is idempotent and cannot restore the credential.' : '此操作幂等，但无法恢复凭据。', okButtonProps: { danger: true }, okText: english ? 'Revoke' : '撤销', onOk: () => kind === 'trigger' ? revokeTrigger.mutateAsync(id) : revokeHook.mutateAsync(id) })
  const close = () => { setCreating(undefined); setOneTimeToken(undefined); triggerForm.resetFields(); hookForm.resetFields(); onClose() }
  const refsRules = [{ required: true }, { validator: (_: unknown, value?: string) => validateSubset(value, configuration?.allowed_refs ?? [], english) }]
  const triggerColumns = [
    { title: english ? 'Name' : '名称', dataIndex: 'name' }, { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => <Tag color={value === 'active' ? 'success' : 'default'}>{enumLabel(value, english)}</Tag> }, { title: english ? 'Allowed refs' : '允许的 ref', dataIndex: 'allowed_refs', render: (value: string[]) => value.join(', ') }, { title: english ? 'Endpoint' : '端点', render: (_: unknown, item: BuildTrigger) => <Typography.Text copyable code>{`${location.origin}${workspaceBase}/api/v1/build-triggers/${item.id}`}</Typography.Text> }, { title: '', render: (_: unknown, item: BuildTrigger) => item.status === 'active' ? <Button danger size="small" onClick={() => confirmRevoke('trigger', item.id)}>{english ? 'Revoke' : '撤销'}</Button> : null },
  ]
  const hookColumns = [
    { title: english ? 'Name' : '名称', dataIndex: 'name' }, { title: english ? 'Provider' : '提供方', dataIndex: 'provider', render: (value: string) => <Tag>{value}</Tag> }, { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => <Tag color={value === 'active' ? 'success' : 'default'}>{enumLabel(value, english)}</Tag> }, { title: english ? 'Endpoint' : '端点', render: (_: unknown, item: BuildHook) => <Typography.Text copyable code>{`${location.origin}${workspaceBase}/api/v1/build-hooks/${item.provider}/${item.id}`}</Typography.Text> }, { title: '', render: (_: unknown, item: BuildHook) => item.status === 'active' ? <Button danger size="small" onClick={() => confirmRevoke('hook', item.id)}>{english ? 'Revoke' : '撤销'}</Button> : null },
  ]
  return <Modal width={1000} open={open} onCancel={close} footer={null} destroyOnHidden title={english ? `Build automation · ${configuration?.name ?? ''}` : `构建自动化 · ${configuration?.name ?? ''}`}>
    <Alert type="info" showIcon style={{ marginBottom: 16 }} title={english ? 'Automation is bound to this Build Configuration and a subset of its allowed refs.' : '自动化凭据仅绑定此构建配置以及其允许 refs 的子集。'} />
    <Tabs items={[
      { key: 'token', label: english ? 'Generic trigger tokens' : '通用触发令牌', children: <><Space style={{ marginBottom: 12 }}><Button icon={<Plus size={14} />} onClick={() => setCreating('trigger')}>{english ? 'Create one-time token' : '创建一次性令牌'}</Button></Space><Table<BuildTrigger> rowKey="id" loading={triggers.isPending} dataSource={triggers.data ?? []} pagination={false} columns={triggerColumns} /></> },
      { key: 'hook', label: english ? 'Signed Git Webhooks' : '签名 Git Webhook', children: <><Space style={{ marginBottom: 12 }}><Button icon={<Plus size={14} />} onClick={() => setCreating('hook')}>{english ? 'Create Webhook' : '创建 Webhook'}</Button></Space><Table<BuildHook> rowKey="id" loading={hooks.isPending} dataSource={hooks.data ?? []} pagination={false} columns={hookColumns} /></> },
    ]} />
    <Modal open={creating === 'trigger'} title={english ? 'Create purpose-limited trigger token' : '创建受限触发令牌'} onCancel={() => setCreating(undefined)} footer={null} destroyOnHidden><Form form={triggerForm} layout="vertical" onFinish={(value) => createTrigger.mutate(value)}><Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, min: 2, max: 80 }]}><Input /></Form.Item><Form.Item name="allowed_refs" label="Allowed refs" rules={refsRules}><Input.TextArea rows={4} placeholder={(configuration?.allowed_refs ?? []).join('\n')} /></Form.Item><Button block type="primary" htmlType="submit" loading={createTrigger.isPending}>{english ? 'Create and show token once' : '创建并仅显示一次令牌'}</Button></Form></Modal>
    <Modal open={creating === 'hook'} title={english ? 'Create signed Git Webhook' : '创建签名 Git Webhook'} onCancel={() => setCreating(undefined)} footer={null} destroyOnHidden><Form form={hookForm} layout="vertical" onFinish={(value) => createHook.mutate(value)}><Form.Item name="name" label={english ? 'Name' : '名称'} rules={[{ required: true, min: 2, max: 80 }]}><Input /></Form.Item><Form.Item name="provider" label={english ? 'Provider' : '平台'} rules={[{ required: true }]}><Select options={['github', 'gitlab', 'gitea', 'forgejo'].map((value) => ({ value, label: value }))} /></Form.Item><Form.Item name="allowed_refs" label="Allowed refs" rules={refsRules}><Input.TextArea rows={4} placeholder={(configuration?.allowed_refs ?? []).join('\n')} /></Form.Item><Form.Item name="secret_ref" label={english ? 'Signing secret reference' : '签名密钥引用'} rules={[{ required: true }, { pattern: /^secret:\/\/[a-z0-9][a-z0-9-]{0,62}$/ }]}><Input.Password autoComplete="off" placeholder="secret://git-webhook" /></Form.Item><Button block type="primary" htmlType="submit" loading={createHook.isPending}>{english ? 'Create Webhook' : '创建 Webhook'}</Button></Form></Modal>
    <Modal open={Boolean(oneTimeToken)} closable={false} mask={{ closable: false }} keyboard={false} title={english ? 'Copy this token now' : '请立即复制此令牌'} footer={<Button type="primary" onClick={() => setOneTimeToken(undefined)}>{english ? 'I stored it securely' : '我已安全保存'}</Button>}><Alert type="warning" showIcon title={english ? 'This plaintext token is shown exactly once and cannot be recovered.' : '此明文令牌仅显示一次，之后无法恢复。'} /><Typography.Paragraph style={{ marginTop: 16 }} copyable code>{oneTimeToken?.token}</Typography.Paragraph><Typography.Text type="secondary">ID: {oneTimeToken?.id}</Typography.Text></Modal>
  </Modal>
}

function validateSubset(value: string | undefined, allowed: string[], english: boolean) {
  const refs = (value ?? '').split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean)
  if (refs.length === 0) return Promise.reject(new Error(english ? 'Enter at least one ref' : '至少输入一个 ref'))
  if (refs.some((item) => !allowed.includes(item))) return Promise.reject(new Error(english ? 'Every ref must already be allowed by the Build Configuration' : '每个 ref 都必须已被构建配置允许'))
  return Promise.resolve()
}
