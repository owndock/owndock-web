import { workspaceBase } from '../../shared/config/workspace'
import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type TerminalCredential = components['schemas']['TerminalCredential']
export type TerminalSession = components['schemas']['TerminalSession']

export async function createContainerTerminal(projectId: string, deploymentId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/terminal-sessions/container', { params: { path: { project_id: projectId } }, body: { deployment_id: deploymentId } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createHostTerminal(managedHostId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/managed-hosts/{managed_host_id}/terminal-sessions', { params: { path: { managed_host_id: managedHostId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function terminateTerminal(id: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/terminal-sessions/{terminal_session_id}:terminate', { params: { path: { terminal_session_id: id } } })
  if (!data) throw createApiError(error, response)
  return data
}

export function terminalSocket(id: string) {
  const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(`${scheme}//${window.location.host}${workspaceBase}/api/v1/terminal-sessions/${encodeURIComponent(id)}:connect`, 'owndock.terminal.v1')
  socket.binaryType = 'arraybuffer'
  return socket
}
