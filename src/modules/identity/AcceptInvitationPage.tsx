import { Alert, Button, Form, Input, Typography } from 'antd'
import { KeyRound, ShieldCheck, UserCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router-dom'

import { ApiError } from '../../shared/api/errors'
import { AuthFrame } from './AuthFrame'
import { useAuth } from './AuthContext'

type InvitationForm = { token: string; display_name: string; password: string; confirm_password: string }

export function AcceptInvitationPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { acceptInvitation, status } = useAuth()
  const navigate = useNavigate()
  const [form] = Form.useForm<InvitationForm>()
  const [error, setError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const token = fragment.get('token')
    if (!token) return
    form.setFieldValue('token', token)
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [form])

  if (status === 'authenticated') return <Navigate to="/overview" replace />

  async function submit(values: InvitationForm) {
    setSubmitting(true)
    setError(null)
    try {
      await acceptInvitation({ token: values.token.trim(), display_name: values.display_name.trim(), password: values.password })
      void navigate('/overview', { replace: true })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError({ status: 0, code: 'network_error', message: english ? 'Could not accept the invitation.' : '无法接受邀请。' }))
    } finally {
      setSubmitting(false)
    }
  }

  return <AuthFrame aside={<><p className="auth-kicker">{english ? 'Controlled access' : '受控访问'}</p><h1>{english ? 'Join the operating workspace.' : '加入运维工作空间。'}</h1><p className="auth-lead">{english ? 'One-time invitations create a local Viewer identity. Project access is still granted explicitly.' : '一次性邀请仅创建本地 Viewer 身份，项目权限仍需单独授予。'}</p><div className="auth-features"><span><UserCheck />{english ? 'Single-use credential' : '一次性凭据'}</span><span><ShieldCheck />{english ? 'No public sign-up' : '不开放公开注册'}</span><span><KeyRound />{english ? 'Choose a strong local password' : '设置高强度本地密码'}</span></div></>}>
    <div className="auth-form-card">
      <p className="auth-kicker">{english ? 'Invitation' : '接受邀请'}</p>
      <Typography.Title level={2}>{english ? 'Accept invitation' : '接受邀请'}</Typography.Title>
      <Typography.Paragraph type="secondary">{english ? 'Paste the one-time invitation token and set your password.' : '粘贴一次性邀请令牌并设置密码。'}</Typography.Paragraph>
      {error ? <Alert className="form-alert" type="error" showIcon title={error.message} /> : null}
      <Form<InvitationForm> form={form} layout="vertical" size="large" onFinish={(values) => void submit(values)}>
        <Form.Item name="token" label={english ? 'Invitation token' : '邀请 Token'} rules={[{ required: true, min: 32, max: 256 }]}><Input.Password autoComplete="off" /></Form.Item>
        <Form.Item name="display_name" label={english ? 'Name' : '姓名'} rules={[{ required: true, min: 2, max: 80 }]}><Input autoComplete="name" placeholder={english ? 'Your name' : '请输入姓名'} /></Form.Item>
        <Form.Item name="password" label={english ? 'Password' : '密码'} rules={[{ required: true, min: 12, max: 128 }]}><Input.Password autoComplete="new-password" /></Form.Item>
        <Form.Item name="confirm_password" label={english ? 'Confirm password' : '确认密码'} dependencies={['password']} rules={[{ required: true }, ({ getFieldValue }) => ({ validator(_, value) { return !value || value === getFieldValue('password') ? Promise.resolve() : Promise.reject(new Error(english ? 'The passwords do not match.' : '两次输入的密码不一致。')) } })]}><Input.Password autoComplete="new-password" /></Form.Item>
        <Button block type="primary" htmlType="submit" loading={submitting}>{english ? 'Accept and sign in' : '接受并登录'}</Button>
      </Form>
      <div className="auth-secondary-link">{english ? 'Already have an account?' : '已有账号？'} <Link to="/login">{english ? 'Sign in' : '登录'}</Link></div>
    </div>
  </AuthFrame>
}
