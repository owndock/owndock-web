import { queryOptions } from '@tanstack/react-query'

import { listAuditEvents, listInvitations, listOrganizationUsers, listUserSessions, type AuditEventFilters } from './api'

export const governanceKeys = {
  users: ['governance', 'users'] as const,
  invitations: ['governance', 'invitations'] as const,
  audit: (filters: AuditEventFilters) => ['governance', 'audit', filters] as const,
  userSessions: (userId: string) => ['governance', 'users', userId, 'sessions'] as const,
}

export const usersQuery = () => queryOptions({ queryKey: governanceKeys.users, queryFn: listOrganizationUsers })
export const invitationsQuery = () => queryOptions({ queryKey: governanceKeys.invitations, queryFn: listInvitations })
export const auditEventsQuery = (filters: AuditEventFilters) => queryOptions({ queryKey: governanceKeys.audit(filters), queryFn: () => listAuditEvents(filters) })
export const userSessionsQuery = (userId: string) => queryOptions({ queryKey: governanceKeys.userSessions(userId), queryFn: () => listUserSessions(userId) })
