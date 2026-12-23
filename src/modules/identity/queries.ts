import { queryOptions } from '@tanstack/react-query'

import { listCurrentUserSessions } from './api'

export const identityKeys = {
  sessions: ['identity', 'sessions'] as const,
}

export const currentUserSessionsQuery = () => queryOptions({
  queryKey: identityKeys.sessions,
  queryFn: listCurrentUserSessions,
})
