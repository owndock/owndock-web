import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { type RuntimeInventoryState, getManagedHost, listHostRuntimeInventory, listManagedHosts } from './api'

export const hostKeys = {
  all: ['managed-hosts'] as const,
  detail: (managedHostId: string) => ['managed-hosts', managedHostId] as const,
  inventory: (managedHostId: string) => ['managed-hosts', managedHostId, 'runtime-inventory'] as const,
}

export const managedHostsQuery = () => queryOptions({
  queryKey: hostKeys.all,
  queryFn: listManagedHosts,
  refetchInterval: 30_000,
})

export const managedHostQuery = (managedHostId: string) => queryOptions({
  queryKey: hostKeys.detail(managedHostId),
  queryFn: () => getManagedHost(managedHostId),
  enabled: Boolean(managedHostId),
  refetchInterval: 30_000,
})

export const hostInventoryQuery = (managedHostId: string, enabled: boolean, kind?: RuntimeInventoryState['kind']) => infiniteQueryOptions({
  queryKey: kind ? [...hostKeys.inventory(managedHostId), kind] : hostKeys.inventory(managedHostId),
  queryFn: ({ pageParam }) => listHostRuntimeInventory(managedHostId, pageParam, kind),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.next_cursor,
  enabled: Boolean(managedHostId) && enabled,
})
