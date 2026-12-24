import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type OrganizationSearchItem = components['schemas']['OrganizationSearchItem']
export type OrganizationSearchResult = components['schemas']['OrganizationSearchResult']

export async function searchOrganizationResources(query: string, limit = 20, types?: OrganizationSearchItem['type'], signal?: AbortSignal): Promise<OrganizationSearchResult> {
  const { data, error, response } = await apiClient.GET('/api/v1/search', {
    params: { query: { q: query, limit, ...(types ? { types } : {}) } }, ...(signal ? {signal} : {}),
  })
  if (!data) throw createApiError(error, response)
  return data
}
