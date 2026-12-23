import { queryOptions } from '@tanstack/react-query'

import { getAlertIncident, listAlertIncidents, listAlertMaintenanceWindows, listAlertNotificationChannels, listAlertNotificationDeliveries, listAlertRules } from './api'
import type { AlertListQuery } from './api'

export const alertKeys = {
  all: ['alerts'] as const,
  incidents: (query: AlertListQuery) => ['alerts', 'incidents', query] as const,
  detail: (alertId: string) => ['alerts', 'incidents', alertId] as const,
  rules: (projectId: string) => ['alerts', 'rules', projectId] as const,
  maintenanceWindows: (projectId: string) => ['alerts', 'maintenance-windows', projectId] as const,
  channels: (projectId: string) => ['alerts', 'channels', projectId] as const,
  deliveries: (alertId: string) => ['alerts', 'incidents', alertId, 'deliveries'] as const,
}

export const alertIncidentsQuery = (query: AlertListQuery) => queryOptions({
  queryKey: alertKeys.incidents(query),
  queryFn: () => listAlertIncidents(query),
  refetchInterval: 30_000,
})

export const alertIncidentQuery = (alertId: string) => queryOptions({
  queryKey: alertKeys.detail(alertId),
  queryFn: () => getAlertIncident(alertId),
  refetchInterval: 30_000,
})

export const alertRulesQuery = (projectId: string) => queryOptions({
  queryKey: alertKeys.rules(projectId),
  queryFn: () => listAlertRules(projectId),
  enabled: projectId.length > 0,
})

export const alertChannelsQuery = (projectId: string) => queryOptions({
  queryKey: alertKeys.channels(projectId),
  queryFn: () => listAlertNotificationChannels(projectId),
  enabled: projectId.length > 0,
})

export const alertMaintenanceWindowsQuery = (projectId: string) => queryOptions({
  queryKey: alertKeys.maintenanceWindows(projectId),
  queryFn: () => listAlertMaintenanceWindows(projectId),
  enabled: projectId.length > 0,
})

export const alertDeliveriesQuery = (alertId: string) => queryOptions({
  queryKey: alertKeys.deliveries(alertId),
  queryFn: () => listAlertNotificationDeliveries(alertId),
  enabled: alertId.length > 0,
  refetchInterval: 30_000,
})
