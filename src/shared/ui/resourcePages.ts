import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { apiClient } from '../api/client'
import { createApiError } from '../api/errors'
import { matchOption } from './optionSearch'

type Kind = 'projects' | 'hosts' | 'applications' | 'environments' | 'targets' | 'releases' | 'registries' | 'credentials' | 'sources' | 'configurations' | 'artifacts' | 'routes' | 'deployments' | 'objectives' | 'trust'
export type ResourceSource = {
  kind: Kind
  eligibility?: 'ready' | 'readyAgent' | 'online' | 'activeHost' | 'readySource' | 'enabled' | 'development' | 'succeeded' | undefined
  project?: string | undefined
  application?: string | undefined
  environment?: string | undefined
}

export async function fetchOptions(source: ResourceSource, signal: AbortSignal, q = '', cursor = '', id = '') {
  const query = { limit: 30, ...(q && { q }), ...(cursor && { cursor }), ...(id && { id }) }
  const path = { project_id: source.project ?? '', application_id: source.application ?? '' }
  const eligible = id ? undefined : source.eligibility
  const request = { signal, params: { path, query } }
  const load = () => {
    switch (source.kind) {
      case 'projects': return apiClient.GET('/api/v1/projects', { signal, params: { query } })
      case 'hosts': return apiClient.GET('/api/v1/managed-hosts', { signal, params: { query: { ...query, ...((eligible === 'online' || eligible === 'activeHost') && { eligibility: eligible }) } } })
      case 'applications': return apiClient.GET('/api/v1/projects/{project_id}/applications', request)
      case 'environments': return apiClient.GET('/api/v1/projects/{project_id}/environments', { signal, params: { path, query: { ...query, ...((eligible === 'development') && { eligibility: eligible }), ...(source.application && { application_id: source.application }) } } })
      case 'targets': return apiClient.GET('/api/v1/projects/{project_id}/runtime-targets', { signal, params: { path, query: { ...query, ...((eligible === 'ready' || eligible === 'readyAgent') && { eligibility: eligible }) } } })
      case 'releases': return apiClient.GET('/api/v1/projects/{project_id}/applications/{application_id}/releases', request)
      case 'registries': return apiClient.GET('/api/v1/projects/{project_id}/registry-credentials', request)
      case 'credentials': return apiClient.GET('/api/v1/projects/{project_id}/repository-credentials', request)
      case 'sources': return apiClient.GET('/api/v1/projects/{project_id}/source-repositories', { signal, params: { path, query: { ...query, ...((eligible === 'readySource') && { eligibility: eligible }) } } })
      case 'configurations': return apiClient.GET('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations', request)
      case 'artifacts': return apiClient.GET('/api/v1/projects/{project_id}/artifacts', request)
      case 'routes': return apiClient.GET('/api/v1/projects/{project_id}/application-routes', request)
      case 'deployments': return apiClient.GET('/api/v1/projects/{project_id}/deployments', { signal, params: { path, query: { ...query, ...((eligible === 'succeeded') && { eligibility: eligible }), ...(source.application && { application_id: source.application }), ...(source.environment && { environment_id: source.environment }) } } })
      case 'objectives': return apiClient.GET('/api/v1/projects/{project_id}/slos', request)
      case 'trust': return apiClient.GET('/api/v1/projects/{project_id}/signature-trust-policies', { signal, params: { path, query: { ...query, ...((eligible === 'enabled') && { eligibility: eligible }) } } })
    }
  }
  const { data, error, response } = await load()
  if (!data) throw createApiError(error, response)
  return data
}

export type ResourceRow = Awaited<ReturnType<typeof fetchOptions>>['items'][number]

function ready(source: ResourceSource) {
  if (source.kind === 'projects' || source.kind === 'hosts') return true
  return !!source.project && (!!source.application || !['releases', 'configurations'].includes(source.kind))
}

export function useResourcePages(source: ResourceSource, search: string, open: boolean) {
  const term = search.trim()
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(term), term ? 220 : 0)
    return () => window.clearTimeout(timer)
  }, [term])
  const waiting = term !== query
  const result = useInfiniteQuery({
    queryKey: ['picker', source, query],
    initialPageParam: '',
    enabled: open && ready(source) && !waiting,
    queryFn: ({ signal, pageParam }) => fetchOptions(source, signal, query, pageParam),
    getNextPageParam: page => page.next_cursor || undefined,
    retry: false,
    staleTime: 0,
    gcTime: 60_000,
  })
  const rows = new Map<string, ResourceRow>()
  if (!waiting && open) for (const page of result.data?.pages ?? []) {
    for (const row of page.items) {
      if (source.kind === 'environments' && source.application && 'application_id' in row && row.application_id !== source.application) continue
      // Older installations return the complete collection without a cursor.
      if (page.next_cursor === undefined && !matchOption(term, { value: row.id, label: 'name' in row ? row.name : row.id })) continue
      rows.set(row.id, row)
    }
  }
  const more = !waiting && !!result.hasNextPage
  function loadMore() {
    if (more && !result.isFetching) void result.fetchNextPage({ cancelRefetch: false })
  }
  return { rows: [...rows.values()], loading: waiting || result.isFetching, more, loadMore,
    failed: !waiting && result.isError, retry: () => result.isFetchNextPageError ? loadMore() : void result.refetch() }
}

export function useSelectedResource(source: ResourceSource, id: string) {
  return useQuery({
    queryKey: ['picker-id', source, id],
    enabled: !!id && ready(source),
    queryFn: async ({ signal }) => {
      const page = await fetchOptions(source, signal, '', '', id)
      return page.items.find(row => row.id === id) ?? null
    },
    retry: false,
  })
}
