import { queryOptions } from '@tanstack/react-query'

import { getServiceOverview, queryProductMetrics } from './api'
import type { MetricsQuery, ServiceOverviewQuery } from './api'

export const monitoringQuery = (query: MetricsQuery, live: boolean, refreshQuery?: () => MetricsQuery) => queryOptions({
  queryKey: ['monitoring', query] as const,
  queryFn: () => queryProductMetrics(refreshQuery?.() ?? query),
  refetchOnMount: 'always',
  refetchInterval: live ? 30_000 : false,
})

export const hostMetricsQuery = (managedHostId: string, enabled: boolean) => queryOptions({
  queryKey: ['monitoring', 'host', managedHostId] as const,
  queryFn: () => queryProductMetrics(hostMetricsParameters(managedHostId)),
  enabled: enabled && managedHostId.length > 0,
  refetchInterval: 30_000,
})

export function hostMetricsParameters(managedHostId: string, now = new Date()): MetricsQuery {
  const to = new Date(Math.floor(now.getTime() / 60_000) * 60_000)
  return {
    from: new Date(to.getTime() - 60 * 60 * 1000).toISOString(),
    to: to.toISOString(),
    step: '1m',
    managed_host_id: managedHostId,
  }
}

export const serviceOverviewQuery = (projectId: string, applicationId: string, query: ServiceOverviewQuery, live: boolean, refreshQuery?: () => ServiceOverviewQuery) => queryOptions({
  queryKey: ['monitoring', 'service-overview', projectId, applicationId, query] as const,
  queryFn: () => getServiceOverview(projectId, applicationId, refreshQuery?.() ?? query),
  enabled: projectId.length > 0 && applicationId.length > 0,
  refetchInterval: live ? 30_000 : false,
})
