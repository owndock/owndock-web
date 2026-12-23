import { Empty, Tag, Typography } from 'antd'
export { formatOptionalDateTime as dateTime } from '../../shared/lib/dateTime'
import { enumLabel } from '../../shared/ui/enumLabel'

export function code(value?: string) { return value ? <Typography.Text code copyable>{value}</Typography.Text> : '—' }

export function resourceName(items: readonly { id: string; name: string }[] | undefined, id: string | undefined, unavailable: string) {
  if (!id) return '—'
  return items?.find((item) => item.id === id)?.name ?? unavailable
}


export function statusTag(value: string, english: boolean) { return <Tag color={['ready', 'succeeded'].includes(value) ? 'success' : ['failed', 'degraded', 'unreachable', 'credential_error'].includes(value) ? 'error' : ['pending', 'queued', 'preparing', 'deploying', 'committing', 'provisioning'].includes(value) ? 'processing' : 'default'}>{enumLabel(value, english)}</Tag> }

export function emptyLocale() { return { emptyText: <Empty description="No authorized resources" /> } }

export function setSearchParam(search: URLSearchParams, setSearch: (nextInit: URLSearchParams) => void, key: string, value: string, deleteKeys: string[] = []) {
  const next = new URLSearchParams(search)
  if (value) next.set(key, value)
  else next.delete(key)
  for (const deleteKey of deleteKeys) next.delete(deleteKey)
  setSearch(next)
}
