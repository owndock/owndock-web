import { queryOptions } from '@tanstack/react-query'

import { getAdvancedLogAnalysis, getLogExport, listLogExports, queryRuntimeLogs } from './api'
import type { LogQuery } from './api'

export const logsQuery = (query: LogQuery, refreshQuery?: () => LogQuery) => queryOptions({
  queryKey: ['runtime-logs', query] as const,
  queryFn: () => queryRuntimeLogs(refreshQuery?.() ?? query),
})

export const logExportKeys = {
  all: ['log-exports'] as const,
  detail: (id: string) => ['log-exports', 'detail', id] as const,
}

export const advancedLogAnalysisQuery = () => queryOptions({
  queryKey: ['advanced-log-analysis'] as const,
  queryFn: getAdvancedLogAnalysis,
  staleTime: 5 * 60_000,
})

export const logExportsQuery = () => queryOptions({
  queryKey: logExportKeys.all,
  queryFn: () => listLogExports(20),
  refetchInterval: (query) => query.state.data?.some((item) => item.status === 'queued' || item.status === 'running') ? 2_000 : false,
})

export const logExportQuery = (id: string) => queryOptions({
  queryKey: logExportKeys.detail(id),
  queryFn: () => getLogExport(id),
  enabled: Boolean(id),
  refetchInterval: (query) => query.state.data && ['queued', 'running'].includes(query.state.data.status) ? 2_000 : false,
})
