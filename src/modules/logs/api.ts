import { workspaceBase } from '../../shared/config/workspace'
import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import { getApiLanguage } from '../../shared/config/i18n'
import { clearSession, getSession } from '../identity/session'
import type { components, operations } from '../../shared/api/generated/schema'

export type LogQuery = operations['queryRuntimeLogs']['parameters']['query']
export type LogQueryResult = components['schemas']['LogQueryResult']
export type RuntimeLogEvent = components['schemas']['RuntimeLogEvent']
export type StreamLogQuery = NonNullable<operations['streamRuntimeLogs']['parameters']['query']>
export type LogExportInput = components['schemas']['LogExportInput']
export type LogExport = components['schemas']['LogExport']
export type AdvancedLogAnalysis = components['schemas']['AdvancedLogAnalysis']

export interface LogStreamEvent {
  type: 'log' | 'status' | 'overflow' | 'error' | 'reconnect'
  id?: string | undefined
  data: unknown
}

export async function queryRuntimeLogs(query: LogQuery) {
  const { data, error, response } = await apiClient.GET('/api/v1/logs', { params: { query } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getAdvancedLogAnalysis() {
  const { data, error, response } = await apiClient.GET('/api/v1/logs/advanced-analysis')
  if (!data) throw createApiError(error, response)
  return data
}

export async function listLogExports(limit = 20) {
  const { data, error, response } = await apiClient.GET('/api/v1/log-exports', { params: { query: { limit } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getLogExport(logExportId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/log-exports/{log_export_id}', { params: { path: { log_export_id: logExportId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createLogExport(request: LogExportInput) {
  const { data, error, response } = await apiClient.POST('/api/v1/log-exports', { body: request })
  if (!data) throw createApiError(error, response)
  return data
}

export async function downloadLogExport(item: LogExport) {
  const session = getSession()
  const response = await fetch(`${workspaceBase}/api/v1/log-exports/${encodeURIComponent(item.id)}/content`, {
    headers: {
      Accept: 'application/gzip',
      'Accept-Language': getApiLanguage(),
      'X-Request-ID': crypto.randomUUID(),
      ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    },
    cache: 'no-store',
    credentials: 'same-origin',
  })
  if (!response.ok) {
    if (response.status === 401 && session) clearSession()
    const error: unknown = await response.json().catch(() => undefined)
    throw createApiError(error, response)
  }
  const blob = await response.blob()
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? `owndock-logs-${item.id}.ndjson.gz`
  return { blob, filename }
}

export async function streamRuntimeLogs(
  query: StreamLogQuery,
  signal: AbortSignal,
  onEvent: (event: LogStreamEvent) => void,
) {
  const session = getSession()
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const response = await fetch(`${workspaceBase}/api/v1/logs/stream?${params.toString()}`, {
    method: 'GET',
    headers: {
      Accept: 'text/event-stream',
      'Accept-Language': getApiLanguage(),
      'X-Request-ID': crypto.randomUUID(),
      ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    },
    cache: 'no-store',
    credentials: 'same-origin',
    signal,
  })
  if (!response.ok || !response.body) {
    if (response.status === 401 && session) clearSession()
    const error: unknown = await response.json().catch(() => undefined)
    throw createApiError(error, response)
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    buffer += decoder.decode(value, { stream: !done }).replaceAll('\r\n', '\n')
    let boundary = buffer.indexOf('\n\n')
    while (boundary >= 0) {
      const block = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      const event = parseSSEBlock(block)
      if (event) onEvent(event)
      boundary = buffer.indexOf('\n\n')
    }
    if (done) return
  }
}

function parseSSEBlock(block: string): LogStreamEvent | undefined {
  let type = ''
  let id: string | undefined
  const data: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith(':')) continue
    const separator = line.indexOf(':')
    const field = separator >= 0 ? line.slice(0, separator) : line
    const value = separator >= 0 ? line.slice(separator + 1).replace(/^ /, '') : ''
    if (field === 'event') type = value
    else if (field === 'id') id = value
    else if (field === 'data') data.push(value)
  }
  if (!['log', 'status', 'overflow', 'error', 'reconnect'].includes(type) || data.length === 0) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(data.join('\n'))
  } catch {
    return undefined
  }
  return { type: type as LogStreamEvent['type'], id, data: parsed }
}
