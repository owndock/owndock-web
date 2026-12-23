import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type DiagnosticJob = components['schemas']['DiagnosticJob']

export async function listDiagnosticJobs(projectId: string, routeId?: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/diagnostic-jobs', {
    params: {
      path: { project_id: projectId },
      query: { limit: 50, ...(routeId ? { route_id: routeId } : {}) },
    },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getDiagnosticJob(projectId: string, diagnosticJobId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/diagnostic-jobs/{diagnostic_job_id}', {
    params: { path: { project_id: projectId, diagnostic_job_id: diagnosticJobId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function runRouteDiagnostic(projectId: string, routeId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/diagnostic-jobs', {
    params: { path: { project_id: projectId } },
    body: { route_id: routeId },
  })
  if (!data) throw createApiError(error, response)
  return data
}
