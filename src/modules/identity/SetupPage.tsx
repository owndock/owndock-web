import { Alert, Button, Form, Input, Typography } from 'antd'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router-dom'

import { ApiError } from '../../shared/api/errors'
import { AuthFrame } from './AuthFrame'
import { useAuth } from './AuthContext'
import type { BootstrapRequest } from './api'

interface SetupValues extends BootstrapRequest {
  display_name: string
  bootstrap_token: string
  confirm_password: string
}

export function SetupPage() {
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { bootstrap, status } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (status === 'authenticated') return <Navigate to="/overview" replace />

  async function submit(values: SetupValues) {
    setSubmitting(true)
    setError(null)
    try {
      await bootstrap(
        {
          organization_name: values.organization_name,
          display_name: values.display_name,
          email: values.email,
          password: values.password,
        },
        values.bootstrap_token,
      )
      void navigate('/overview', { replace: true })
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught
          : new ApiError({ status: 0, code: 'network_error', message: t('auth.setupFailed') }),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthFrame
      aside={
        <>
          <p className="auth-kicker">{english ? 'First run' : '首次运行'}</p>
          <h1>{t('auth.setupStoryTitle')}</h1>
          <p className="auth-lead">{t('auth.setupStoryLead')}</p>
          <div className="auth-security-note">
            <ShieldCheck /> {t('auth.tokenSafety')}
          </div>
        </>
      }
    >
      <div className="auth-form-card setup-card">
        <p className="auth-kicker">{english ? 'Initial setup' : '初始化'}</p>
        <Typography.Title level={2}>{t('auth.setupTitle')}</Typography.Title>
        <Typography.Paragraph type="secondary">
          {t('auth.setupHint')}
        </Typography.Paragraph>
        {error ? <Alert className="form-alert" type="error" showIcon title={error.message} /> : null}
        <Form<SetupValues> layout="vertical" size="large" onFinish={(values) => void submit(values)}>
          <Form.Item name="organization_name" label={t('auth.organizationName')} rules={[{ required: true, min: 2, max: 80 }]}>
            <Input placeholder="Acme Studio" />
          </Form.Item>
          <Form.Item name="display_name" label={t('auth.ownerName')} rules={[{ required: true, min: 2, max: 80 }]}>
            <Input autoComplete="name" placeholder={t('auth.ownerNamePlaceholder')} />
          </Form.Item>
          <Form.Item name="email" label={t('auth.ownerEmail')} rules={[{ required: true }, { type: 'email' }]}>
            <Input autoComplete="email" />
          </Form.Item>
          <Form.Item name="password" label={t('auth.ownerPassword')} rules={[{ required: true, min: 12, max: 128 }]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirm_password"
            label={t('auth.confirmPassword')}
            dependencies={['password']}
            rules={[
              { required: true },
              ({ getFieldValue }) => ({
                validator(_, value: string) {
                  return !value || value === getFieldValue('password')
                    ? Promise.resolve()
                    : Promise.reject(new Error(t('auth.passwordMismatch')))
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item name="bootstrap_token" label="Bootstrap Token" rules={[{ required: true }]}>
            <Input.Password prefix={<KeyRound size={15} />} autoComplete="off" />
          </Form.Item>
          <Button block type="primary" htmlType="submit" loading={submitting}>{t('auth.createOwner')}</Button>
        </Form>
        <div className="auth-secondary-link">{t('auth.alreadyInitialized')} <Link to="/login">{t('auth.backToLogin')}</Link></div>
      </div>
    </AuthFrame>
  )
}
