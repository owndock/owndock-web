import { apiClient } from '../../shared/api/client'
import { ApiError, createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type IdentityUser = components['schemas']['IdentityUser']
export type LoginRequest = components['schemas']['LoginRequest']
export type OIDCLoginConfiguration = components['schemas']['OIDCLoginConfiguration']
export type OIDCExchangeRequest = components['schemas']['OIDCExchangeRequest']
export type BootstrapRequest = components['schemas']['BootstrapRequest']
export type AcceptUserInvitationRequest = components['schemas']['AcceptUserInvitationRequest']
export type Credentials = components['schemas']['Credentials']
export type PasswordChangeRequest = components['schemas']['PasswordChangeRequest']
export type PasswordChangeResult = components['schemas']['PasswordChangeResult']
export type UpdateIdentityProfileRequest = components['schemas']['UpdateIdentityProfileRequest']
export type SessionSummary = components['schemas']['SessionSummary']
export type CompletePasswordResetRequest = components['schemas']['CompletePasswordResetRequest']

async function requestLogin(body: LoginRequest): Promise<Credentials> {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/login', { body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function login(body: LoginRequest): Promise<Credentials> {
  try {
    return await requestLogin(body)
  } catch (error) {
    const retryAfter = error instanceof ApiError ? error.retryAfter : undefined
    if (!(error instanceof ApiError) || error.status !== 503 ||
        error.code !== 'ingress_protection_unavailable' ||
        typeof retryAfter !== 'number' || !Number.isInteger(retryAfter) || retryAfter < 0 || retryAfter > 5) {
      throw error
    }
    if (retryAfter > 0) {
      await new Promise((resolve) => globalThis.setTimeout(resolve, retryAfter * 1000))
    }
    return requestLogin(body)
  }
}

export async function getOIDCLoginConfiguration(): Promise<OIDCLoginConfiguration> {
  const { data, error, response } = await apiClient.GET('/api/v1/auth/oidc')
  if (!data) throw createApiError(error, response)
  return data
}

export async function exchangeOIDCLogin(body: OIDCExchangeRequest): Promise<Credentials> {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/oidc/exchange', { body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function bootstrap(body: BootstrapRequest, bootstrapToken: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/bootstrap', {
    body,
    params: { header: { 'X-OwnDock-Bootstrap-Token': bootstrapToken } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function acceptInvitation(body: AcceptUserInvitationRequest): Promise<Credentials> {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/invitations:accept', { body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getCurrentIdentity() {
  const { data, error, response } = await apiClient.GET('/api/v1/auth/me')
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateCurrentIdentity(body: UpdateIdentityProfileRequest): Promise<IdentityUser> {
  const { data, error, response } = await apiClient.PUT('/api/v1/auth/me', { body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function logout() {
  const { error, response } = await apiClient.POST('/api/v1/auth/logout')
  if (!response.ok && response.status !== 401) throw createApiError(error, response)
}

export async function changePassword(body: PasswordChangeRequest): Promise<PasswordChangeResult> {
  const { data, error, response } = await apiClient.PUT('/api/v1/auth/password', { body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listCurrentUserSessions(): Promise<SessionSummary[]> {
  const { data, error, response } = await apiClient.GET('/api/v1/auth/sessions')
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function revokeCurrentUserSession(sessionId: string) {
  const { error, response } = await apiClient.DELETE('/api/v1/auth/sessions/{session_id}', {
    params: { path: { session_id: sessionId } },
  })
  if (!response.ok) throw createApiError(error, response)
}

export async function completePasswordReset(body: CompletePasswordResetRequest): Promise<PasswordChangeResult> {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/password-resets:complete', { body })
  if (!data) throw createApiError(error, response)
  return data
}
