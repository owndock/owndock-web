import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type AuditEvent = components['schemas']['AuditEvent']
export type OrganizationOverview = components['schemas']['OrganizationOverview']
export type OrganizationOverviewDeployment = components['schemas']['OrganizationOverviewDeployment']

export async function listRecentAuditEvents() {
  const { data, error, response } = await apiClient.GET('/api/v1/audit-events', {
    params: { query: { limit: 8 } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getOrganizationOverview() {
  const { data, error, response } = await apiClient.GET('/api/v1/overview')
  if (!data) throw createApiError(error, response)
  return data
}
