import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components, operations } from '../../shared/api/generated/schema'

export type MetricsQuery = operations['queryProductMetrics']['parameters']['query']
export type MetricsQueryResult = components['schemas']['MetricsQueryResult']
export type MetricSeries = components['schemas']['MetricSeries']
export type ServiceMetricsSummary = components['schemas']['ServiceMetricsSummary']
export type ServiceOverview = components['schemas']['ServiceOverview']
export type ServiceOverviewQuery = NonNullable<operations['getServiceOverview']['parameters']['query']>
export type ServiceOverviewMetricSeries = components['schemas']['ServiceOverviewMetricSeries']

export async function queryProductMetrics(query: MetricsQuery) {
  const { data, error, response } = await apiClient.GET('/api/v1/monitoring/query', {
    params: { query },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getServiceOverview(projectId: string, applicationId: string, query: ServiceOverviewQuery) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/services/{application_id}', {
    params: { path: { project_id: projectId, application_id: applicationId }, query },
  })
  if (!data) throw createApiError(error, response)
  return data
}
