import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Drawer, Input, Space, Table, Tabs, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../identity/AuthContext'
import type { RuntimeInventoryState } from './api'
import { formatHostDate, inventoryDetail, matchesInventory } from './format'
import { hostInventoryQuery, managedHostsQuery } from './queries'

function addresses(item: RuntimeInventoryState) {
  return item.network?.ipam?.map(net => [net.subnet, net.gateway, net.ip_range].filter(Boolean).join(' · ')).join(', ') ?? ''
}

function AttachedContainers({ item, english }: { item: RuntimeInventoryState; english: boolean }) {
  const containers = useInfiniteQuery(hostInventoryQuery(item.managed_host_id, true, 'container'))
  const rows = containers.data?.pages.flatMap(page => page.items).flatMap(container => {
    if (container.presence !== 'present' || container.runtime_target_id !== item.runtime_target_id) return []
    const details = item.kind === 'volume'
      ? (container.mounts ?? []).filter(m => m.type === 'volume' && m.name === item.name)
        .map(m => m.destination + ' · ' + (m.read_only ? (english ? 'Read only' : '只读') : (english ? 'Read/write' : '读写')))
      : (container.networks ?? []).filter(n => n.network_id ? n.network_id === item.runtime_id : n.name === item.name)
        .map(n => [n.ip_address, n.gateway].filter(Boolean).join(' · ') || '—')
    return details.length ? [{ id: container.observation_id, name: container.name, detail: details.join(', ') }] : []
  }) ?? []
  return <Space orientation="vertical" style={{ width: '100%' }}>
    <Typography.Text strong>{item.name}</Typography.Text>
    {containers.isError && <Alert type="error" title={containers.error.message} />}
    <Table loading={containers.isPending} rowKey="id" dataSource={rows} pagination={{ pageSize: 10, hideOnSinglePage: true }}
      locale={{ emptyText: english ? 'No matches in loaded containers' : '已加载的容器中没有匹配项' }}
      columns={[
        { title: english ? 'Container' : '容器', dataIndex: 'name' },
        { title: item.kind === 'volume' ? (english ? 'Mount path / access' : '挂载路径 / 权限') : (english ? 'IP / gateway' : 'IP / 网关'), dataIndex: 'detail' },
      ]} />
    {containers.hasNextPage && <Button loading={containers.isFetchingNextPage} onClick={() => void containers.fetchNextPage()}>{english ? 'Check more containers' : '检查更多容器'}</Button>}
    <Button onClick={() => void containers.refetch()}>{english ? 'Refresh' : '刷新'}</Button>
  </Space>
}

export function InfrastructurePage() {
  const { user } = useAuth()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState<string>()
  const [search, setSearch] = useState('')
  const allowed = user?.role === 'owner' || user?.role === 'maintainer'
  const hosts = useQuery({ ...managedHostsQuery(), enabled: allowed })
  const host = params.get('host') ?? hosts.data?.[0]?.id ?? ''
  const kind = params.get('kind') === 'network' ? 'network' : 'volume'
  const known = hosts.data?.some(item => item.id === host) ?? false
  const inventory = useInfiniteQuery(hostInventoryQuery(host, allowed && known, kind))
  const rows = inventory.data?.pages.flatMap(page => page.items).filter(item =>
    item.presence === 'present' && item.kind === kind && (matchesInventory(item, search, english) ||
      addresses(item).toLowerCase().includes(search.trim().toLowerCase()))) ?? []
  const active = rows.find(row => row.observation_id === selected && row.managed_host_id === host)
  if (!allowed) return <Alert type="warning" title={english ? 'Owner or maintainer access required' : '需要所有者或维护者权限'} />
  const choose = (host: string, kind: string) => {
    setSelected(undefined)
    setSearch('')
    setParams(host ? { host, kind } : { kind })
  }
  return <div className="page-stack">
    <header className="page-heading"><Typography.Title>{english ? 'Storage & networks' : '存储与网络'}</Typography.Title></header>
    <Card>
      <Space wrap className="infrastructure-filters">
        <Select style={{ minWidth: 200 }} remote={{ kind: 'hosts' }} loading={hosts.isPending}
          placeholder={english ? 'Select host' : '选择主机'} value={known ? host : null}
          options={(hosts.data ?? []).map(item => ({ value: item.id, label: item.name }))} onChange={id => choose(id, kind)} />
        {known && <Link to={`/managed-hosts/${encodeURIComponent(host)}`}>{english ? 'Host details' : '主机详情'}</Link>}
        <Input allowClear style={{ width: 'min(260px, 100%)' }} placeholder={english ? 'Search loaded resources' : '搜索已加载的资源'} value={search} onChange={event => setSearch(event.target.value)} />
        <Button loading={inventory.isFetching || hosts.isFetching} onClick={() => void (known ? inventory.refetch() : hosts.refetch())}>{english ? 'Refresh' : '刷新'}</Button>
      </Space>
      <Tabs activeKey={kind} onChange={key => choose(host, key)} items={[
        { key: 'volume', label: english ? 'Volumes' : '存储卷' },
        { key: 'network', label: english ? 'Networks' : '网络' },
      ]} />
      {(hosts.isError || inventory.isError) && <Alert type="error" title={hosts.error?.message ?? inventory.error?.message} />}
      <Table<RuntimeInventoryState> key={host + kind} rowKey="observation_id" scroll={{ x: 780 }} dataSource={rows}
        loading={hosts.isPending || (known && inventory.isPending)} pagination={{ pageSize: 20, hideOnSinglePage: true }}
        columns={[
          { title: english ? 'Name' : '名称', dataIndex: 'name', render: name => <Typography.Text copyable>{name}</Typography.Text> },
          { title: english ? 'Target' : '运行目标', render: (_, item) => item.runtime_target_name ?? '—' },
          { title: english ? 'Details' : '详情', render: (_, item) => inventoryDetail(item, english) },
          kind === 'network'
            ? { title: english ? 'Subnet / gateway / range' : '子网 / 网关 / 地址范围', render: (_, item) => addresses(item) || '—' }
            : { title: english ? 'Scope' : '范围', render: (_, item) => item.volume?.scope ?? '—' },
          { title: english ? 'Last seen' : '最近采集', render: (_, item) => formatHostDate(item.last_seen_at, i18n.language) },
          { title: english ? 'Usage' : '使用情况', render: (_, item) => <Button type="link" onClick={() => setSelected(item.observation_id)}>{english ? 'Attached containers' : '关联容器'}</Button> },
        ]} />
      <Drawer open={!!active} title={english ? 'Attached containers' : '关联容器'} onClose={() => setSelected(undefined)} destroyOnHidden>
        {active && <AttachedContainers item={active} english={english} />}
      </Drawer>
      {inventory.hasNextPage && <Button loading={inventory.isFetchingNextPage} onClick={() => void inventory.fetchNextPage()}>{english ? 'Load more' : '加载更多'}</Button>}
    </Card>
  </div>
}
