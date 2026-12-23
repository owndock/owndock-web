import { queryOptions } from '@tanstack/react-query'

import { getDiagnosticJob, listDiagnosticJobs } from './api'

export const diagnosticKeys = {
  all: (projectId: string) => ['diagnostics', projectId] as const,
  list: (projectId: string, routeId?: string) => ['diagnostics', projectId, routeId ?? 'all'] as const,
  detail: (projectId: string, jobId: string) => ['diagnostics', projectId, 'detail', jobId] as const,
}

export const diagnosticJobsQuery = (projectId: string, routeId?: string) => queryOptions({
  queryKey: diagnosticKeys.list(projectId, routeId),
  queryFn: () => listDiagnosticJobs(projectId, routeId),
})

export const diagnosticJobQuery = (projectId: string, jobId: string) => queryOptions({
  queryKey: diagnosticKeys.detail(projectId, jobId),
  queryFn: () => getDiagnosticJob(projectId, jobId),
  enabled: projectId.length > 0 && jobId.length > 0,
})
