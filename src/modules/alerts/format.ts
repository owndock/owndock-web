import type { AlertIncident } from './api'
import { formatReleaseReference } from '../projects/releaseReference'

export function formatAlertValue(metric: string, value: number): string {
  if (!Number.isFinite(value)) return '—'
  if (metric === 'cpu_usage') return `${value.toFixed(1)}%`
  if (metric === 'error_rate') return `${(value * 100).toFixed(2)}%`
  if (metric === 'latency_p95') return `${value.toFixed(0)} ms`
  if (metric === 'slo_burn_rate') return `${value.toFixed(2)}×`
  if (metric.includes('bytes') || metric === 'memory_usage') {
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
    let amount = value
    let unit = 0
    while (Math.abs(amount) >= 1024 && unit < units.length - 1) { amount /= 1024; unit += 1 }
    return `${amount.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
  }
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value)
}

type AlertScope = Pick<AlertIncident, 'application_id' | 'application_name' | 'environment_id' | 'environment_name' | 'release_id' | 'release_image_digest' | 'runtime_target_id' | 'runtime_target_name' | 'instance_id'>

export function alertScope(item: AlertScope, english: boolean): string {
  const values = [
    item.application_id ? (item.application_name || (english ? 'Unavailable application' : '应用不可用')) : '',
    item.environment_id ? (item.environment_name || (english ? 'Unavailable environment' : '环境不可用')) : '',
    item.release_id ? (item.release_image_digest ? formatReleaseReference(item.release_image_digest, english) : (english ? 'Unavailable release' : '发布版本不可用')) : '',
    item.runtime_target_id ? (item.runtime_target_name || (english ? 'Unavailable Runtime Target' : '运行目标不可用')) : '',
    item.instance_id || '',
  ].filter(Boolean)
  return values.join(' / ') || (english ? 'Entire Project' : '整个项目')
}
