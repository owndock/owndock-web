import { queryOptions } from '@tanstack/react-query'

import { getOrganizationOverview, listRecentAuditEvents } from './api'
import { metricsQueryFromSearch } from '../monitoring/range'

export const overviewKeys = {
  root: ['organization-overview'] as const,
  audit: ['organization-overview', 'audit-events'] as const,
}

export const organizationOverviewQuery = () => queryOptions({
  queryKey: overviewKeys.root,
  queryFn: getOrganizationOverview,
  refetchInterval: 30_000,
})

export function overviewMetricsParameters(now = new Date(), range: '1h' | '24h' | '7d' = '24h') {
  return metricsQueryFromSearch(new URLSearchParams({ range }), now)
}

export const recentAuditEventsQuery = () => queryOptions({
  queryKey: overviewKeys.audit,
  queryFn: listRecentAuditEvents,
  refetchInterval: 30_000,
})
