import { queryOptions } from '@tanstack/react-query'

import { getServiceLevelObjectiveStatus, listServiceLevelObjectives } from './api'

export const sloKeys = {
  all: (projectId: string) => ['slos', projectId] as const,
  status: (projectId: string, sloId: string) => ['slos', projectId, sloId, 'status'] as const,
}

export const serviceLevelObjectivesQuery = (projectId: string) => queryOptions({
  queryKey: sloKeys.all(projectId),
  queryFn: () => listServiceLevelObjectives(projectId),
  enabled: Boolean(projectId),
})

export const serviceLevelObjectiveStatusQuery = (projectId: string, sloId: string, enabled = true) => queryOptions({
  queryKey: sloKeys.status(projectId, sloId),
  queryFn: () => getServiceLevelObjectiveStatus(projectId, sloId),
  enabled: Boolean(projectId && sloId && enabled),
  refetchInterval: 60_000,
})
