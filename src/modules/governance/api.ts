import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type OrganizationUser = components['schemas']['OrganizationUser']
export type UserInvitation = components['schemas']['UserInvitation']
export type UserInvitationCredential = components['schemas']['UserInvitationCredential']
export type AuditEvent = components['schemas']['AuditEvent']
export type SessionSummary = components['schemas']['SessionSummary']
export type PasswordResetCredential = components['schemas']['PasswordResetCredential']
export type UserLifecycleResult = components['schemas']['UserLifecycleResult']

export type AuditEventFilters = {
  projectId?: string | undefined
  actorId?: string | undefined
  action?: string | undefined
  resourceType?: string | undefined
  resourceId?: string | undefined
  requestId?: string | undefined
  from?: string | undefined
  to?: string | undefined
  cursor?: string | undefined
  limit?: number
}

export async function listOrganizationUsers() {
  const { data, error, response } = await apiClient.GET('/api/v1/auth/users')
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function listInvitations() {
  const { data, error, response } = await apiClient.GET('/api/v1/auth/invitations')
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createInvitation(email: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/invitations', { body: { email } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function revokeInvitation(id: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/invitations/{invitation_id}:revoke', { params: { path: { invitation_id: id } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listAuditEvents(filters: AuditEventFilters) {
  const { data, error, response } = await apiClient.GET('/api/v1/audit-events', { params: { query: {
    limit: filters.limit ?? 50,
    ...(filters.projectId ? { project_id: filters.projectId } : {}),
    ...(filters.actorId ? { actor_id: filters.actorId } : {}),
    ...(filters.action ? { action: filters.action } : {}),
    ...(filters.resourceType ? { resource_type: filters.resourceType } : {}),
    ...(filters.resourceId ? { resource_id: filters.resourceId } : {}),
    ...(filters.requestId ? { request_id: filters.requestId } : {}),
    ...(filters.from ? { from: filters.from } : {}),
    ...(filters.to ? { to: filters.to } : {}),
    ...(filters.cursor ? { cursor: filters.cursor } : {}),
  } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function exportAuditEvents(filters: AuditEventFilters) {
  const { data, error, response } = await apiClient.GET('/api/v1/audit-events/export', {
    params: { query: {
      ...(filters.projectId ? { project_id: filters.projectId } : {}),
      ...(filters.actorId ? { actor_id: filters.actorId } : {}),
      ...(filters.action ? { action: filters.action } : {}),
      ...(filters.resourceType ? { resource_type: filters.resourceType } : {}),
      ...(filters.resourceId ? { resource_id: filters.resourceId } : {}),
      ...(filters.requestId ? { request_id: filters.requestId } : {}),
      ...(filters.from ? { from: filters.from } : {}),
      ...(filters.to ? { to: filters.to } : {}),
    } },
    parseAs: 'blob',
    cache: 'no-store',
  })
  if (!data) throw createApiError(error, response)
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? 'owndock-audit-events.ndjson'
  return { blob: data, filename }
}

export async function listUserSessions(userId: string): Promise<SessionSummary[]> {
  const { data, error, response } = await apiClient.GET('/api/v1/auth/users/{user_id}/sessions', {
    params: { path: { user_id: userId } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function revokeUserSession(userId: string, sessionId: string) {
  const { error, response } = await apiClient.DELETE('/api/v1/auth/users/{user_id}/sessions/{session_id}', {
    params: { path: { user_id: userId, session_id: sessionId } },
  })
  if (!response.ok) throw createApiError(error, response)
}

export async function revokeAllUserSessions(userId: string) {
  const { data, error, response } = await apiClient.DELETE('/api/v1/auth/users/{user_id}/sessions', {
    params: { path: { user_id: userId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createPasswordReset(userId: string): Promise<PasswordResetCredential> {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/users/{user_id}/password-resets', {
    params: { path: { user_id: userId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function disableOrganizationUser(userId: string): Promise<UserLifecycleResult> {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/users/{user_id}:disable', {
    params: { path: { user_id: userId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function enableOrganizationUser(userId: string): Promise<UserLifecycleResult> {
  const { data, error, response } = await apiClient.POST('/api/v1/auth/users/{user_id}:enable', {
    params: { path: { user_id: userId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}
