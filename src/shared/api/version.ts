import { queryOptions } from '@tanstack/react-query'

import { apiClient } from './client'
import { createApiError } from './errors'

export const SUPPORTED_API_CONTRACT_MAJOR = 1

export async function getBackendVersion() {
  const { data, error, response } = await apiClient.GET('/api/v1/meta/version')
  if (!data) throw createApiError(error, response)
  return data
}

export const backendVersionQuery = () => queryOptions({
  queryKey: ['meta', 'version'],
  queryFn: getBackendVersion,
  staleTime: 5 * 60_000,
  retry: 2,
})

export function supportsApiContract(version: unknown) {
  if (typeof version !== 'string') return false
  const major = Number.parseInt(version.split('.')[0] ?? '', 10)
  return Number.isInteger(major) && major === SUPPORTED_API_CONTRACT_MAJOR
}

export function displayApiContractVersion(version: unknown, fallback: string) {
  return typeof version === 'string' && version.trim() ? version : fallback
}
