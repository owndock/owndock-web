import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type ServiceLevelObjective = components['schemas']['ServiceLevelObjective']
export type ServiceLevelObjectiveInput = components['schemas']['ServiceLevelObjectiveInput']
export type ServiceLevelObjectiveUpdateInput = components['schemas']['ServiceLevelObjectiveUpdateInput']
export type ServiceLevelObjectiveStatus = components['schemas']['ServiceLevelObjectiveStatus']

export async function listServiceLevelObjectives(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/slos', {
    params: { path: { project_id: projectId } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getServiceLevelObjective(projectId: string, sloId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/slos/{slo_id}', {
    params: { path: { project_id: projectId, slo_id: sloId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createServiceLevelObjective(projectId: string, body: ServiceLevelObjectiveInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/slos', {
    params: { path: { project_id: projectId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateServiceLevelObjective(projectId: string, sloId: string, body: ServiceLevelObjectiveUpdateInput) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/slos/{slo_id}', {
    params: { path: { project_id: projectId, slo_id: sloId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getServiceLevelObjectiveStatus(projectId: string, sloId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/slos/{slo_id}/status', {
    params: { path: { project_id: projectId, slo_id: sloId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}
