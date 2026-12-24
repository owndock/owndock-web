import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, Form, Input, Modal, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { Plus, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createProjectMember, deleteProjectMember, updateProjectMember } from './api'
import type { ProjectMember, ProjectMemberRole } from './api'
import { projectKeys, projectMembersQuery } from './queries'
import { useAuth } from '../identity/AuthContext'
import { enumLabel } from '../../shared/ui/enumLabel'
import { dateTime } from './resourceHelpers'

export function ProjectMembers({ projectId }: { projectId: string }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { user } = useAuth()
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ email: string; role: ProjectMemberRole }>()
  const query = useQuery(projectMembersQuery(projectId))
  const invalidate = () => queryClient.invalidateQueries({ queryKey: projectKeys.overview(projectId, 'members') })
  const create = useMutation({ mutationFn: (value: { email: string; role: ProjectMemberRole }) => createProjectMember(projectId, value.email, value.role), async onSuccess() { setOpen(false); form.resetFields(); await invalidate() }, onError(error) { void message.error(error.message) } })
  const update = useMutation({ mutationFn: ({ item, role }: { item: ProjectMember; role: ProjectMemberRole }) => updateProjectMember(projectId, item, role), async onSuccess() { await invalidate(); void message.success(english ? 'Role updated' : '角色已更新') }, onError(error) { void message.error(error.message) } })
  const remove = useMutation({ mutationFn: (item: ProjectMember) => deleteProjectMember(projectId, item), async onSuccess() { await invalidate(); void message.success(english ? 'Project member removed' : '项目成员已移除') }, onError(error) { void message.error(error.message) } })
  const canManage = user?.role === 'owner' || user?.role === 'maintainer'
  return <div className="page-stack"><header className="page-heading"><div><p className="page-kicker">{english ? 'Project access · Live API' : '项目权限 · 实时 API'}</p><Typography.Title>{english ? 'Project members' : '项目成员'}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Manage who can access this Project and what they can do.' : '管理谁可以访问项目以及拥有的权限。'}</Typography.Paragraph></div><Space><Button icon={<RefreshCw size={15} />} onClick={() => void query.refetch()}>{english ? 'Refresh' : '刷新'}</Button>{canManage && <Button type="primary" icon={<Plus size={15} />} onClick={() => setOpen(true)}>{english ? 'Add member' : '添加成员'}</Button>}</Space></header><Card><Table<ProjectMember> rowKey="user_id" loading={query.isPending} dataSource={query.data ?? []} pagination={false} locale={{ emptyText: query.isError ? query.error.message : (english ? 'No explicit members' : '暂无显式成员') }} columns={[
    { title: english ? 'Email' : '邮箱', dataIndex: 'email' }, { title: english ? 'Role' : '角色', dataIndex: 'role', render: (value: ProjectMemberRole, item) => canManage ? <Select value={value} style={{ width: 130 }} disabled={update.isPending} onChange={(role) => update.mutate({ item, role })} options={['maintainer', 'developer', 'viewer'].map((role) => ({ value: role, label: enumLabel(role, english) }))} /> : <Tag>{enumLabel(value, english)}</Tag> }, { title: english ? 'Version' : '版本', dataIndex: 'version' }, { title: english ? 'Updated' : '更新时间', dataIndex: 'updated_at', render: dateTime }, { title: '', width: 110, render: (_, item) => canManage ? <Button danger size="small" loading={remove.isPending && remove.variables?.user_id === item.user_id} onClick={() => modal.confirm({ title: english ? `Remove ${item.email} from this Project?` : `从项目中移除 ${item.email}？`, content: english ? 'Access is revoked on the next request. Organization membership is unchanged.' : '其项目访问权会在下一次请求时失效，组织成员身份不受影响。', okButtonProps: { danger: true }, onOk: () => remove.mutateAsync(item) })}>{english ? 'Remove' : '移除'}</Button> : null },
  ]} /></Card><Modal open={open} title={english ? 'Add Project member' : '添加项目成员'} onCancel={() => setOpen(false)} footer={null} destroyOnHidden><Form form={form} layout="vertical" initialValues={{ role: 'viewer' }} onFinish={(value) => create.mutate(value)}><Form.Item name="email" label={english ? 'Email' : '邮箱'} rules={[{ required: true, type: 'email' }]}><Input /></Form.Item><Form.Item name="role" label={english ? 'Role' : '角色'} rules={[{ required: true }]}><Select options={['maintainer', 'developer', 'viewer'].map((role) => ({ value: role, label: role }))} /></Form.Item><Button block type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Add existing user' : '添加现有用户'}</Button></Form></Modal></div>
}
