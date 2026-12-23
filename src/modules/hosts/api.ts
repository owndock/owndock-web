import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type ManagedHost = components['schemas']['ManagedHost']
export type CreateManagedHostRequest = components['schemas']['CreateManagedHostRequest']
export type AgentEnrollmentCredential = components['schemas']['AgentEnrollmentCredential']
export type RuntimeInventoryState = components['schemas']['RuntimeInventoryState']

export interface RuntimeInventoryPage {
  items: RuntimeInventoryState[]
  next_cursor?: string
}

export async function listManagedHosts() {
  const { data, error, response } = await apiClient.GET('/api/v1/managed-hosts')
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getManagedHost(managedHostId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/managed-hosts/{managed_host_id}', {
    params: { path: { managed_host_id: managedHostId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createManagedHost(body: CreateManagedHostRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/managed-hosts', { body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function disableManagedHost(managedHostId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/managed-hosts/{managed_host_id}:disable', {
    params: { path: { managed_host_id: managedHostId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createAgentEnrollment(managedHostId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/managed-hosts/{managed_host_id}/enrollments', {
    params: { path: { managed_host_id: managedHostId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listHostRuntimeInventory(managedHostId: string, cursor?: string, kind?: RuntimeInventoryState['kind']): Promise<RuntimeInventoryPage> {
  const query = { limit: 100, include_absent: false, ...(kind ? { kind } : {}), ...(cursor ? { cursor } : {}) }
  const { data, error, response } = await apiClient.GET('/api/v1/managed-hosts/{managed_host_id}/runtime-inventory', {
    params: { path: { managed_host_id: managedHostId }, query },
  })
  if (!data) throw createApiError(error, response)
  return data
}
