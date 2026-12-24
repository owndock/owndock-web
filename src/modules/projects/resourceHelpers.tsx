import { Empty, Tag, Typography } from 'antd'
import { appLocale, formatAppDateTime } from '../../shared/lib/dateTime'
import { enumLabel } from '../../shared/ui/enumLabel'

export function dateTime(value?: string) {
  return value ? <time dateTime={value}>{formatAppDateTime(value)}</time> : '—'
}

export function code(value?: string) { return value ? <Typography.Text code copyable>{value}</Typography.Text> : '—' }

export function resourceName(items: readonly { id: string; name: string }[] | undefined, id: string | undefined, unavailable: string) {
  if (!id) return '—'
  return items?.find((item) => item.id === id)?.name ?? unavailable
}


export function statusTag(value: string, english: boolean) { return <Tag color={['ready', 'succeeded'].includes(value) ? 'success' : ['failed', 'degraded', 'unreachable', 'credential_error'].includes(value) ? 'error' : ['pending', 'queued', 'preparing', 'deploying', 'committing', 'provisioning'].includes(value) ? 'processing' : 'default'}>{enumLabel(value, english)}</Tag> }

export function emptyLocale() {
  const english = appLocale() === 'en-US'
  return { emptyText: <Empty description={english ? 'No authorized resources' : '暂无可查看的资源'} /> }
}

export function setSearchParam(search: URLSearchParams, setSearch: (nextInit: URLSearchParams) => void, key: string, value: string, deleteKeys: string[] = []) {
  const next = new URLSearchParams(search)
  if (value) next.set(key, value)
  else next.delete(key)
  for (const deleteKey of deleteKeys) next.delete(deleteKey)
  setSearch(next)
}
