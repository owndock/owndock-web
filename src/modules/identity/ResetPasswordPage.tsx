import { Alert, Button, Form, Input, Result, Typography } from 'antd'
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { ApiError } from '../../shared/api/errors'
import { AuthFrame } from './AuthFrame'
import { completePasswordReset } from './api'

type ResetForm = { token: string; password: string; confirm_password: string }

export function ResetPasswordPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const [form] = Form.useForm<ResetForm>()
  const [error, setError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [completed, setCompleted] = useState(false)

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const token = fragment.get('token')
    if (!token) return
    form.setFieldValue('token', token)
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [form])

  async function submit(values: ResetForm) {
    setSubmitting(true)
    setError(null)
    try {
      await completePasswordReset({ token: values.token.trim(), new_password: values.password })
      setCompleted(true)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError({ status: 0, code: 'network_error', message: english ? 'Could not reset the password.' : '无法重置密码。' }))
    } finally {
      setSubmitting(false)
    }
  }

  return <AuthFrame aside={<><p className="auth-kicker">{english ? 'Account recovery' : '账号恢复'}</p><h1>{english ? 'Restore access safely.' : '安全恢复账号访问。'}</h1><p className="auth-lead">{english ? 'A one-time reset link expires quickly and is invalid after use.' : '一次性重置链接会很快过期，使用后立即失效。'}</p><div className="auth-features"><span><KeyRound />{english ? 'Single-use link' : '一次性链接'}</span><span><LogOut />{english ? 'All old sessions revoked' : '撤销全部旧会话'}</span><span><ShieldCheck />{english ? 'No password is ever exposed' : '密码不会被暴露'}</span></div></>}>
    <div className="auth-form-card">
      {completed ? <Result status="success" title={english ? 'Password reset' : '密码已重置'} subTitle={english ? 'All previous sessions have been signed out. Sign in with your new password.' : '所有旧会话均已退出，请使用新密码登录。'} extra={<Link to="/login"><Button type="primary">{english ? 'Sign in' : '前往登录'}</Button></Link>} /> : <>
        <p className="auth-kicker">{english ? 'Password reset' : '重置密码'}</p>
        <Typography.Title level={2}>{english ? 'Set a new password' : '设置新密码'}</Typography.Title>
        <Typography.Paragraph type="secondary">{english ? 'Open the link issued by your Owner or installation operator, or paste its one-time token.' : '打开 Owner 或系统运维人员提供的链接，或粘贴一次性 Token。'}</Typography.Paragraph>
        {error ? <Alert className="form-alert" type="error" showIcon title={error.message} /> : null}
        <Form<ResetForm> form={form} layout="vertical" size="large" onFinish={(values) => void submit(values)}>
          <Form.Item name="token" label={english ? 'Reset token' : '重置 Token'} rules={[{ required: true, min: 32, max: 256 }]}><Input.Password autoComplete="off" /></Form.Item>
          <Form.Item name="password" label={english ? 'New password' : '新密码'} rules={[{ required: true, min: 12, max: 128 }]}><Input.Password autoComplete="new-password" /></Form.Item>
          <Form.Item name="confirm_password" label={english ? 'Confirm password' : '确认密码'} dependencies={['password']} rules={[{ required: true }, ({ getFieldValue }) => ({ validator(_, value) { return !value || value === getFieldValue('password') ? Promise.resolve() : Promise.reject(new Error(english ? 'The passwords do not match.' : '两次输入的密码不一致。')) } })]}><Input.Password autoComplete="new-password" /></Form.Item>
          <Button block type="primary" htmlType="submit" loading={submitting}>{english ? 'Reset password' : '重置密码'}</Button>
        </Form>
        <div className="auth-secondary-link"><Link to="/login">{english ? 'Back to sign in' : '返回登录'}</Link></div>
      </>}
    </div>
  </AuthFrame>
}
