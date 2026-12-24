import type { RuntimeInventoryState } from './api'
import { enumLabel } from '../../shared/ui/enumLabel'

export function formatHostDate(value: string | undefined, locale: string) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export function inventoryDetail(item: RuntimeInventoryState, english = true) {
  if (item.container) {
    const image = item.container.image_reference ?? item.container.image_digest
    return [enumLabel(item.container.state, english), item.container.health ? enumLabel(item.container.health, english) : undefined, image].filter(Boolean).join(' · ') || '—'
  }
  if (item.image) {
    return item.image.repo_tags[0] ?? item.image.repo_digests[0] ?? `${item.image.size_bytes} B`
  }
  if (item.network) return [item.network.driver, item.network.scope].filter(Boolean).join(' · ') || '—'
  if (item.volume) return [item.volume.driver,  !item.volume.usage_known ? (english ? 'Usage unknown' : '使用情况未知') : item.volume.in_use ? (english ? 'In use' : '使用中') : (english ? 'Not in use' : '未使用')].filter(Boolean).join(' · ')
  return '—'
}

export function countInventory(items: RuntimeInventoryState[]) {
  return items.reduce<Record<RuntimeInventoryState['kind'], number>>((counts, item) => {
    if (item.presence === 'present') counts[item.kind] += 1
    return counts
  }, { container: 0, image: 0, network: 0, volume: 0 })
}

export function inventoryConnections(item: RuntimeInventoryState, english: boolean) {
  const mounts = (item.mounts ?? []).map(mount => {
    const mode = mount.read_only ? (english ? 'read-only' : '只读') : (english ? 'read/write' : '读写')
    return `${mount.name || mount.type} → ${mount.destination} (${mode})`
  })
  const networks = (item.networks ?? []).map(net => [net.name || net.network_id, net.ip_address].filter(Boolean).join(' · '))
  return [...mounts, ...networks].filter(Boolean)
}

export function matchesInventory(item: RuntimeInventoryState, query: string, english: boolean) {
  const term = query.trim().toLowerCase()
  return !term || [item.name, item.runtime_id, item.container?.image_digest, item.image?.architecture, item.image?.os, item.volume?.scope, item.runtime_target_name, inventoryDetail(item, english),
    ...inventoryConnections(item, english), ...item.image?.repo_tags ?? [], ...item.image?.repo_digests ?? [],
    ...item.network?.ipam?.flatMap(ip => [ip.subnet, ip.gateway]) ?? [],
  ].some(value => value?.toLowerCase().includes(term))
}
