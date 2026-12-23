import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Alert, Button, Card, Form, Input, Space, Table, Tag, Typography } from 'antd'
import { KeyRound, RefreshCw, ShieldCheck, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { changePassword, revokeCurrentUserSession } from './api'
import type { PasswordChangeRequest, SessionSummary } from './api'
import { currentUserSessionsQuery, identityKeys } from './queries'
import { useAuth } from './AuthContext'
import { formatAppDateTime } from '../../shared/lib/dateTime'

type PasswordForm = PasswordChangeRequest & { confirm_password: string }
type ProfileForm = { display_name: string }

export function AccountPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { user, logout, updateProfile } = useAuth()
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<PasswordForm>()
  const [profileForm] = Form.useForm<ProfileForm>()
  const sessions = useQuery(currentUserSessionsQuery())
  const password = useMutation({
    mutationFn: ({ current_password, new_password }: PasswordForm) => changePassword({ current_password, new_password }),
    async onSuccess(result) {
      form.resetFields()
      await queryClient.invalidateQueries({ queryKey: identityKeys.sessions })
      void message.success(english ? `Password changed. ${result.revoked_sessions} other session(s) revoked.` : `密码已修改，已撤销 ${result.revoked_sessions} 个其他会话。`)
    },
    onError(error) { void message.error(error.message) },
  })
  const revoke = useMutation({
    mutationFn: revokeCurrentUserSession,
    async onSuccess() {
      await queryClient.invalidateQueries({ queryKey: identityKeys.sessions })
      void message.success(english ? 'Session revoked' : '会话已撤销')
    },
    onError(error) { void message.error(error.message) },
  })
  const profile = useMutation({
    mutationFn: ({ display_name }: ProfileForm) => updateProfile(display_name.trim()),
    onSuccess() { void message.success(english ? 'Name updated' : '姓名已更新') },
    onError(error) { void message.error(error.message) },
  })

  return <div className="page-stack account-security-page">
    <header className="page-heading">
      <div><p className="page-kicker">{english ? 'Account security · Live API' : '账号安全 · 实时 API'}</p><Typography.Title>{english ? 'Account & sessions' : '账号与会话'}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Change your password and manage signed-in browsers.' : '修改密码并管理已登录的浏览器。'}</Typography.Paragraph></div>
      <Button icon={<RefreshCw size={15} />} loading={sessions.isFetching} onClick={() => void sessions.refetch()}>{english ? 'Refresh' : '刷新'}</Button>
    </header>

    <Alert showIcon type="info" title={user?.display_name || user?.email} description={<><span>{user?.email}</span><br />{english ? 'Session metadata never contains bearer tokens or token hashes. Password changes revoke every other active session atomically.' : '会话元数据永不包含 Bearer Token 或 Token 哈希；修改密码会原子撤销全部其他活动会话。'}</>} />

    <div className="account-security-grid">
      <Card title={<Space><UserRound size={17} />{english ? 'Profile' : '个人资料'}</Space>}>
        <Form<ProfileForm> form={profileForm} layout="vertical" initialValues={{ display_name: user?.display_name ?? '' }} onFinish={(values) => profile.mutate(values)}>
          <Form.Item name="display_name" label={english ? 'Name' : '姓名'} rules={[{ required: true, min: 2, max: 80 }]}><Input autoComplete="name" /></Form.Item>
          <Typography.Paragraph type="secondary">{english ? 'This name identifies you in audit and operations records.' : '此姓名会显示在审计和运维记录中。'}</Typography.Paragraph>
          <Button block type="primary" htmlType="submit" loading={profile.isPending}>{english ? 'Save name' : '保存姓名'}</Button>
        </Form>
      </Card>
      <Card title={<Space><KeyRound size={17} />{english ? 'Change password' : '修改密码'}</Space>}>
        <Form<PasswordForm> form={form} layout="vertical" onFinish={(values) => password.mutate(values)}>
          <Form.Item name="current_password" label={english ? 'Current password' : '当前密码'} rules={[{ required: true }, { min: 12, max: 128 }]}><Input.Password autoComplete="current-password" /></Form.Item>
          <Form.Item name="new_password" label={english ? 'New password' : '新密码'} rules={[{ required: true }, { min: 12, max: 128 }]}><Input.Password autoComplete="new-password" /></Form.Item>
          <Form.Item name="confirm_password" label={english ? 'Confirm new password' : '确认新密码'} dependencies={['new_password']} rules={[{ required: true }, ({ getFieldValue }) => ({ validator(_, value) { return !value || value === getFieldValue('new_password') ? Promise.resolve() : Promise.reject(new Error(english ? 'The passwords do not match.' : '两次输入的密码不一致。')) } })]}><Input.Password autoComplete="new-password" /></Form.Item>
          <Button block type="primary" htmlType="submit" loading={password.isPending}>{english ? 'Change password' : '修改密码'}</Button>
        </Form>
      </Card>

      <Card title={<Space><ShieldCheck size={17} />{english ? 'Active sessions' : '活动会话'}</Space>}>
        <Table<SessionSummary> rowKey="id" size="small" loading={sessions.isPending} dataSource={sessions.data ?? []} pagination={false} locale={{ emptyText: sessions.isError ? sessions.error.message : (english ? 'No active sessions' : '暂无活动会话') }} columns={[
          { title: english ? 'Session' : '会话', dataIndex: 'id', render: (value: string, item) => <Space><Typography.Text code copyable>{shortID(value)}</Typography.Text>{item.current ? <Tag color="blue">{english ? 'Current' : '当前'}</Tag> : null}</Space> },
          { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: formatAppDateTime },
          { title: english ? 'Expires' : '过期时间', dataIndex: 'expires_at', render: formatAppDateTime },
          { title: '', width: 110, render: (_, item) => item.current ? <Button size="small" onClick={() => void logout()}>{english ? 'Sign out' : '退出'}</Button> : <Button danger size="small" loading={revoke.isPending && revoke.variables === item.id} onClick={() => modal.confirm({ title: english ? 'Revoke this session?' : '撤销该会话？', content: english ? 'That browser will lose access immediately. This action cannot be undone.' : '对应浏览器会立即失去访问权限，此操作不可撤销。', okButtonProps: { danger: true }, onOk: () => revoke.mutateAsync(item.id) })}>{english ? 'Revoke' : '撤销'}</Button> },
        ]} />
      </Card>
    </div>
  </div>
}

function shortID(value: string) {
  return value.length > 20 ? `${value.slice(0, 16)}…` : value
}
