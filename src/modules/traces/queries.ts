import { queryOptions } from '@tanstack/react-query'

import { getTrace, searchTraces } from './api'
import type { TraceDetailQuery, TraceSearchQuery } from './api'

export const traceSearchQuery = (query: TraceSearchQuery, enabled: boolean, refreshQuery?: () => TraceSearchQuery) => queryOptions({
  queryKey: ['traces', 'search', query] as const,
  queryFn: () => searchTraces(refreshQuery?.() ?? query),
  enabled,
})

export const traceDetailQuery = (traceId: string, query: TraceDetailQuery, enabled: boolean) => queryOptions({
  queryKey: ['traces', 'detail', traceId, query] as const,
  queryFn: () => getTrace(traceId, query),
  enabled: enabled && Boolean(traceId),
})
