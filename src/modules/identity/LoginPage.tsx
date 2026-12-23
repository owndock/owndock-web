import { multiWorkspace, workspaceBase } from '../../shared/config/workspace'
import { Alert, Button, Divider, Form, Input, Segmented, Typography } from 'antd'
import { ArrowRight, Boxes, ShieldCheck, Waypoints } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'

import { ApiError } from '../../shared/api/errors'
import { AuthFrame } from './AuthFrame'
import { useAuth } from './AuthContext'
import { getOIDCLoginConfiguration, type LoginRequest, type OIDCLoginConfiguration } from './api'

const oidcReturnPathKey = 'owndock.oidc.return-path' + workspaceBase

function safeReturnPath(value: string | null | undefined) {
  return value && value.startsWith('/') && !value.startsWith('//') && value.length <= 2048 ? value : '/overview'
}

function consumeOIDCFragment(): { token?: string; error?: string } {
  const fragment = new URLSearchParams(window.location.hash.slice(1))
  const token = fragment.get('oidc')
  const error = fragment.get('oidc_error')
  if (!token && !error) return {}
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`)
  if (error) {
    sessionStorage.removeItem(oidcReturnPathKey)
    return { error }
  }
  if (!token || !/^[A-Za-z0-9_-]{32,256}$/.test(token)) {
    sessionStorage.removeItem(oidcReturnPathKey)
    return { error: 'invalid_flow' }
  }
  return { token }
}

export function LoginPage() {
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { login, loginWithOIDCExchange, status } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [oidcResult] = useState(consumeOIDCFragment)
  const [error, setError] = useState<ApiError | null>(() => {
    if (!oidcResult.error) return null
    const message = oidcResult.error === 'account_not_provisioned'
      ? t('auth.ssoAccountNotProvisioned')
      : oidcResult.error === 'provider_rejected'
        ? t('auth.ssoCancelled')
        : oidcResult.error === 'unavailable'
          ? t('auth.ssoUnavailable')
          : t('auth.ssoFailed')
    return new ApiError({ status: 0, code: `oidc_${oidcResult.error}`, message })
  })
  const [submitting, setSubmitting] = useState(false)
  const [oidcConfiguration, setOIDCConfiguration] = useState<OIDCLoginConfiguration>()
  const [oidcSubmitting, setOIDCSubmitting] = useState(Boolean(oidcResult.token))
  const oidcExchangeStarted = useRef(false)

  useEffect(() => {
    let active = true
    void getOIDCLoginConfiguration()
      .then((configuration) => {
        if (active) setOIDCConfiguration(configuration)
      })
      .catch(() => {
        if (active) setOIDCConfiguration({ enabled: false })
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!oidcResult.token || oidcExchangeStarted.current) return
    oidcExchangeStarted.current = true
    void loginWithOIDCExchange(oidcResult.token)
      .then(() => {
        const returnPath = safeReturnPath(sessionStorage.getItem(oidcReturnPathKey))
        sessionStorage.removeItem(oidcReturnPathKey)
        void navigate(returnPath, { replace: true })
      })
      .catch((caught) => {
        sessionStorage.removeItem(oidcReturnPathKey)
        setError(caught instanceof ApiError
          ? caught
          : new ApiError({ status: 0, code: 'network_error', message: t('auth.connectionFailed') }))
      })
      .finally(() => setOIDCSubmitting(false))
  }, [loginWithOIDCExchange, navigate, oidcResult.token, t])

  const errorDescription = error
    ? [
        error.code === 'ingress_protection_unavailable'
          ? t('auth.protectionUnavailableHint', { seconds: error.retryAfter ?? 1 })
          : error.code === 'rate_limited' && error.retryAfter !== undefined
            ? t('auth.rateLimitedHint', { seconds: error.retryAfter })
            : null,
        error.requestId ? `${t('common.requestId')}: ${error.requestId}` : null,
      ].filter(Boolean).join(' · ')
    : undefined

  if (status === 'authenticated') return <Navigate to="/overview" replace />

  async function submit(values: LoginRequest) {
    setSubmitting(true)
    setError(null)
    try {
      await login(values)
      const state = location.state as { from?: string } | null
      void navigate(state?.from ?? '/overview', { replace: true })
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught
          : new ApiError({ status: 0, code: 'network_error', message: t('auth.connectionFailed') }),
      )
    } finally {
      setSubmitting(false)
    }
  }

  function startOIDCLogin() {
    if (!oidcConfiguration?.enabled || !oidcConfiguration.start_url) return
    const state = location.state as { from?: string } | null
    sessionStorage.setItem(oidcReturnPathKey, safeReturnPath(state?.from))
    window.location.assign(oidcConfiguration.start_url)
  }

  return (
    <AuthFrame
      aside={
        <>
          <p className="auth-kicker">{english ? 'Self-hosted delivery' : '自托管交付'}</p>
          <h1>{t('auth.storyTitle')}</h1>
          <p className="auth-lead">{t('auth.storyLead')}</p>
          <div className="auth-features">
            <span><Boxes />{t('auth.immutableRelease')}</span>
            <span><Waypoints />{t('auth.deployRecover')}</span>
            <span><ShieldCheck />{t('auth.accessAudit')}</span>
          </div>
        </>
      }
    >
      <div className="auth-form-card">
        {multiWorkspace && <Segmented block style={{ marginBottom: 20 }}
          aria-label={english ? 'Workspace' : '工作区'}
          options={[{ value: '/', label: english ? 'Development' : '开发' }, { value: '/demo/', label: english ? 'CI/CD demo' : 'CI/CD 演示' }]}
          value={workspaceBase + '/'} onChange={(base) => window.location.assign(base + 'login')} />}
        <p className="auth-kicker">{english ? 'Welcome back' : '欢迎回来'}</p>
        <Typography.Title level={2}>{t('auth.login')}</Typography.Title>
        <Typography.Paragraph type="secondary">{t('auth.loginHint')}</Typography.Paragraph>
        {error ? (
          <Alert
            className="form-alert"
            type="error"
            showIcon
            title={error.message}
            description={errorDescription || undefined}
          />
        ) : null}
        {oidcConfiguration?.enabled && oidcConfiguration.provider_name ? (
          <>
            <Button block size="large" icon={<ShieldCheck size={16} />} loading={oidcSubmitting} onClick={startOIDCLogin}>
              {t('auth.ssoSubmit', { provider: oidcConfiguration.provider_name })}
            </Button>
            <Divider plain>{t('auth.orLocalAccount')}</Divider>
          </>
        ) : null}
        <Form<LoginRequest> layout="vertical" size="large" onFinish={(values) => void submit(values)}>
          <Form.Item name="email" label={t('auth.email')} rules={[{ required: true }, { type: 'email' }]}>
            <Input autoComplete="email" placeholder="owner@example.com" />
          </Form.Item>
          <Form.Item name="password" label={t('auth.password')} rules={[{ required: true }]}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Button block type="primary" htmlType="submit" loading={submitting}>
            {t('auth.submit')} <ArrowRight size={16} />
          </Button>
        </Form>
        <div className="auth-secondary-link">{t('auth.forgotPassword')} <Link to="/reset-password">{t('auth.useResetLink')}</Link></div>
        <div className="auth-secondary-link">{t('auth.firstInstall')} <Link to="/setup">{t('auth.initializeOwner')}</Link></div>
      </div>
    </AuthFrame>
  )
}
