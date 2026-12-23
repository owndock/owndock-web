import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type TerminalPolicy = components['schemas']['TerminalPolicy']
export type TerminalPolicyRequest = components['schemas']['TerminalPolicyRequest']
export type OrganizationSettings = components['schemas']['OrganizationSettings']
export type UpdateOrganizationSettingsRequest = components['schemas']['UpdateOrganizationSettingsRequest']

export async function getOrganizationSettings() {
  const { data, error, response } = await apiClient.GET('/api/v1/organization-settings')
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateOrganizationSettings(body: UpdateOrganizationSettingsRequest) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/organization-settings', { body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getOrganizationTerminalPolicy() {
  const { data, error, response } = await apiClient.GET('/api/v1/terminal-policy')
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateOrganizationTerminalPolicy(body: TerminalPolicyRequest) {
  const { data, error, response } = await apiClient.PUT('/api/v1/terminal-policy', { body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getProjectTerminalPolicy(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/terminal-policy', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateProjectTerminalPolicy(projectId: string, body: TerminalPolicyRequest) {
  const { data, error, response } = await apiClient.PUT('/api/v1/projects/{project_id}/terminal-policy', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}
