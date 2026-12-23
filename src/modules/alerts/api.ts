import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components, operations } from '../../shared/api/generated/schema'

export type AlertIncident = components['schemas']['AlertIncident']
export type AlertIncidentPage = components['schemas']['AlertIncidentPage']
export type AlertRule = components['schemas']['AlertRule']
export type AlertRuleInput = components['schemas']['AlertRuleInput']
export type AlertRuleUpdateInput = components['schemas']['AlertRuleUpdateInput']
export type AlertMaintenanceWindow = components['schemas']['AlertMaintenanceWindow']
export type AlertMaintenanceWindowInput = components['schemas']['AlertMaintenanceWindowInput']
export type AlertMaintenanceWindowUpdateInput = components['schemas']['AlertMaintenanceWindowUpdateInput']
export type AlertActionInput = components['schemas']['AlertActionInput']
export type AlertAssignInput = components['schemas']['AlertAssignInput']
export type AlertSilenceInput = components['schemas']['AlertSilenceInput']
export type AlertNotificationChannel = components['schemas']['AlertNotificationChannel']
export type AlertNotificationChannelInput = components['schemas']['AlertNotificationChannelInput']
export type AlertNotificationChannelUpdateInput = components['schemas']['AlertNotificationChannelUpdateInput']
export type AlertNotificationChannelVerificationInput = components['schemas']['AlertNotificationChannelVerificationInput']
export type AlertNotificationDelivery = components['schemas']['AlertNotificationDelivery']
export type AlertListQuery = NonNullable<operations['listAlertIncidents']['parameters']['query']>

export async function listAlertIncidents(query: AlertListQuery = {}) {
  const { data, error, response } = await apiClient.GET('/api/v1/alerts', { params: { query } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getAlertIncident(alertId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/alerts/{alert_id}', {
    params: { path: { alert_id: alertId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listAlertRules(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/alert-rules', {
    params: { path: { project_id: projectId } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createAlertRule(projectId: string, body: AlertRuleInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/alert-rules', {
    params: { path: { project_id: projectId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getAlertRule(projectId: string, ruleId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/alert-rules/{alert_rule_id}', {
    params: { path: { project_id: projectId, alert_rule_id: ruleId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateAlertRule(projectId: string, ruleId: string, body: AlertRuleUpdateInput) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/alert-rules/{alert_rule_id}', {
    params: { path: { project_id: projectId, alert_rule_id: ruleId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listAlertMaintenanceWindows(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/alert-maintenance-windows', {
    params: { path: { project_id: projectId } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createAlertMaintenanceWindow(projectId: string, body: AlertMaintenanceWindowInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/alert-maintenance-windows', {
    params: { path: { project_id: projectId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getAlertMaintenanceWindow(projectId: string, windowId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/alert-maintenance-windows/{alert_maintenance_window_id}', {
    params: { path: { project_id: projectId, alert_maintenance_window_id: windowId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateAlertMaintenanceWindow(projectId: string, windowId: string, body: AlertMaintenanceWindowUpdateInput) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/alert-maintenance-windows/{alert_maintenance_window_id}', {
    params: { path: { project_id: projectId, alert_maintenance_window_id: windowId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listAlertNotificationChannels(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/alert-channels', {
    params: { path: { project_id: projectId } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createAlertNotificationChannel(projectId: string, body: AlertNotificationChannelInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/alert-channels', {
    params: { path: { project_id: projectId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateAlertNotificationChannel(projectId: string, channelId: string, body: AlertNotificationChannelUpdateInput) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/alert-channels/{alert_channel_id}', {
    params: { path: { project_id: projectId, alert_channel_id: channelId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function verifyAlertNotificationChannel(projectId: string, channelId: string, body: AlertNotificationChannelVerificationInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/alert-channels/{alert_channel_id}:verify', {
    params: { path: { project_id: projectId, alert_channel_id: channelId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listAlertNotificationDeliveries(alertId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/alerts/{alert_id}/deliveries', {
    params: { path: { alert_id: alertId } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function acknowledgeAlert(alertId: string, body: AlertActionInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/alerts/{alert_id}:acknowledge', {
    params: { path: { alert_id: alertId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function assignAlert(alertId: string, body: AlertAssignInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/alerts/{alert_id}:assign', {
    params: { path: { alert_id: alertId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function silenceAlert(alertId: string, body: AlertSilenceInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/alerts/{alert_id}:silence', {
    params: { path: { alert_id: alertId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function resolveAlert(alertId: string, body: AlertActionInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/alerts/{alert_id}:resolve', {
    params: { path: { alert_id: alertId } }, body,
  })
  if (!data) throw createApiError(error, response)
  return data
}
