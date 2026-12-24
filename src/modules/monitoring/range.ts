import { parseDate } from '../../shared/lib/parseDate'
import type { MetricsQuery, ServiceOverviewQuery } from './api'

export type MetricsRange = '1h' | '24h' | '7d' | '30d' | 'custom'

const durations: Record<Exclude<MetricsRange, 'custom'>, number> = {
  '1h': 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
}

export function metricsQueryFromSearch(search: URLSearchParams, now = new Date()): MetricsQuery {
  const selected = search.get('range')
  const range: MetricsRange = selected === '1h' || selected === '7d' || selected === '30d' || selected === 'custom'
    ? selected
    : '24h'
  let to = roundedMinute(now)
  let from = new Date(to.getTime() - durations['24h'])
  if (range === 'custom') {
    const customFrom = parseDate(search.get('from'))
    const customTo = parseDate(search.get('to'))
    if (customFrom && customTo) {
      from = customFrom
      to = customTo
    }
  } else {
    from = new Date(to.getTime() - durations[range])
  }
  const query: MetricsQuery = {
    from: from.toISOString(),
    to: to.toISOString(),
    step: stepFor(to.getTime() - from.getTime()),
  }
  copyFilter(search, query, 'project_id')
  copyFilter(search, query, 'application_id')
  copyFilter(search, query, 'environment_id')
  copyFilter(search, query, 'release_id')
  copyFilter(search, query, 'runtime_target_id')
  copyFilter(search, query, 'managed_host_id')
  copyFilter(search, query, 'instance_id')
  return query
}

export function serviceOverviewQueryFromSearch(search: URLSearchParams, now = new Date()): ServiceOverviewQuery {
  const query = metricsQueryFromSearch(search, now)
  return { from: query.from, to: query.to, step: query.step, ...(query.environment_id && { environment_id: query.environment_id }) }
}

export function localDateTimeValue(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function localDateTimeToISO(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}


function roundedMinute(value: Date) {
  return new Date(Math.floor(value.getTime() / 60_000) * 60_000)
}

function stepFor(duration: number) {
  if (duration <= 6 * 60 * 60 * 1000) return '1m'
  if (duration <= 2 * 24 * 60 * 60 * 1000) return '5m'
  if (duration <= 14 * 24 * 60 * 60 * 1000) return '1h'
  return '6h'
}

function copyFilter(search: URLSearchParams, query: MetricsQuery, key: keyof MetricsQuery) {
  const value = search.get(key)?.trim()
  if (value) query[key] = value
}
