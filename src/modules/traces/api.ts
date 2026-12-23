import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components, operations } from '../../shared/api/generated/schema'

export type TraceSearchQuery = NonNullable<operations['searchTraces']['parameters']['query']>
export type TraceDetailQuery = NonNullable<operations['getTrace']['parameters']['query']>
export type TraceSearchResult = components['schemas']['TraceSearchResult']
export type TraceSummary = components['schemas']['TraceSummary']
export type TraceDetailResult = components['schemas']['TraceDetailResult']
export type TraceSpan = components['schemas']['TraceSpan']

export async function searchTraces(query: TraceSearchQuery) {
  const { data, error, response } = await apiClient.GET('/api/v1/traces', { params: { query } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getTrace(traceId: string, query: TraceDetailQuery) {
  const { data, error, response } = await apiClient.GET('/api/v1/traces/{trace_id}', {
    params: { path: { trace_id: traceId }, query },
  })
  if (!data) throw createApiError(error, response)
  return data
}
