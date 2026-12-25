import { useInfiniteQuery, type UseInfiniteQueryResult } from '@tanstack/react-query'
import { Alert, Button, Card, Empty, Input, Skeleton, Space, Table, Tabs, Tag, Typography } from 'antd'
import type { TableColumnsType } from 'antd'
import { Box, Container, HardDrive, Network, RefreshCw } from 'lucide-react'
import { useState } from 'react'

import { booleanLabel, enumLabel } from '../../shared/ui/enumLabel'
import { formatBytes } from '../monitoring/format'
import type { RuntimeInventoryState as Resource } from './api'
import { countInventory, formatHostDate, inventoryConnections, matchesInventory } from './format'
import { hostInventoryQuery } from './queries'

type Kind = Resource['kind']
const categories = [
  ['container', Container, '容器', 'Containers'],
  ['image', Box, '镜像', 'Images'],
  ['network', Network, '网络', 'Networks'],
  ['volume', HardDrive, '存储卷', 'Volumes'],
] as const

function columns(kind: Kind, english: boolean): TableColumnsType<Resource> {
  const locale = english ? 'en-US' : 'zh-CN'
  const driver = { title: english ? 'Driver' : '驱动', width: 120,
    render: (_: unknown, item: Resource) => item.network?.driver ?? item.volume?.driver ?? '—' }
  const details: Record<Kind, TableColumnsType<Resource>> = {
    container: [
      { title: english ? 'Status' : '状态', width: 145, render: (_, { container }) => container?.state ?
        <Space wrap size={4}><Tag color={container.state === 'running' ? 'success' : 'default'}>{enumLabel(container.state, english)}</Tag>
          {container.health && <Tag color={container.health === 'unhealthy' ? 'error' : 'default'}>{enumLabel(container.health, english)}</Tag>}
        </Space> : '—' },
      { title: english ? 'Image' : '镜像', render: (_, item) => item.container?.image_reference ?? item.container?.image_digest ?? '—' },
    ],
    image: [
      { title: english ? 'Tags / digests' : '标签 / 摘要', render: (_, item) =>
        item.image?.repo_tags?.join(', ') || item.image?.repo_digests?.join(', ') || item.name || '—' },
      { title: english ? 'Platform' : '平台', width: 135, render: (_, { image }) => [image?.os, image?.architecture].filter(Boolean).join('/') || '—' },
      { title: english ? 'Size' : '大小', width: 110, render: (_, { image }) => image ? formatBytes(image.size_bytes, locale) : '—' },
    ],
    network: [
      driver,
      { title: english ? 'Subnet' : '子网', render: (_, item) => item.network?.ipam?.map(ip => ip.subnet).filter(Boolean).join(', ') || '—' },
      { title: english ? 'Gateway' : '网关', width: 165, render: (_, item) => item.network?.ipam?.map(ip => ip.gateway).filter(Boolean).join(', ') || '—' },
    ],
    volume: [
      driver,
      { title: english ? 'Scope' : '范围', width: 120, render: (_, item) => item.volume?.scope ?? '—' },
      { title: english ? 'Usage' : '使用情况', width: 130, render: (_, { volume }) => !volume?.usage_known
        ? (english ? 'Unknown' : '未知') : volume.in_use ? (english ? 'In use' : '使用中') : (english ? 'Unused' : '未使用') },
    ],
  }
  return [
    kind === 'image'
      ? { title: english ? 'Image ID' : '镜像 ID', width: 170, render: (_, item) =>
          <Typography.Text code copyable={{ text: item.runtime_id }}>{item.runtime_id.replace(/^sha256:/, '').slice(0, 12)}</Typography.Text> }
      : { title: english ? 'Name' : '名称', render: (_, item) => item.name || item.runtime_id },
    ...details[kind],
    { title: english ? 'Managed' : '受管', width: 96, render: (_, item) => booleanLabel(item.managed, english) },
    { title: english ? 'Runtime target' : '运行目标', width: 160, render: (_, item) => item.runtime_target_name ?? '—' },
    { title: english ? 'Observed' : '采集时间', width: 225, render: (_, item) => formatHostDate(item.observed_at, locale) },
  ]
}

export function HostInventory({ hostId, english }: { hostId: string; english: boolean }) {
  const [active, setActive] = useState('container')
  const queries = {
    container: useInfiniteQuery(hostInventoryQuery(hostId, active === 'container', 'container')),
    image: useInfiniteQuery(hostInventoryQuery(hostId, active === 'image', 'image')),
    network: useInfiniteQuery(hostInventoryQuery(hostId, active === 'network', 'network')),
    volume: useInfiniteQuery(hostInventoryQuery(hostId, active === 'volume', 'volume')),
  }
  return <Card className="control-card host-inventory" title={english ? 'Runtime resources' : '运行资源'}
    extra={<Button icon={<RefreshCw size={14} />} loading={queries[active as Kind].isFetching}
      onClick={() => void queries[active as Kind].refetch()}>{english ? 'Refresh' : '刷新'}</Button>}>
    <Tabs activeKey={active} onChange={setActive} items={categories.map(([kind, Icon, zh, en]) => {
      const query = queries[kind]
      const rows = query.data?.pages.flatMap(page => page.items).filter(item => item.kind === kind && item.presence === 'present') ?? []
      const count = query.data ? String(countInventory(rows)[kind]) + (query.hasNextPage ? '+' : '') : '—'
      return {
        key: kind,
        label: <span className="inventory-tab"><Icon size={16} />{english ? en : zh}<b>{count}</b></span>,
        children: query.isPending ? <Skeleton active /> : !query.data ?
          <Empty description={query.error?.message}><Button onClick={() => void query.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty> :
          <ResourceList kind={kind} rows={rows} english={english} query={query} />,
      }
    })} />
  </Card>
}

function ResourceList({ kind, rows, english, query }: {
  kind: Kind; rows: Resource[]; english: boolean
  query: Pick<UseInfiniteQueryResult, 'isError' | 'error' | 'hasNextPage' | 'isFetching' | 'fetchNextPage'>
}) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const filtered = rows.filter(item => matchesInventory(item, search, english))
  const placeholder = english ? 'Search loaded resources' : '搜索已加载的资源'
  return <>
    <Input allowClear aria-label={placeholder} placeholder={placeholder} style={{ maxWidth: 420, marginBottom: 14 }}
      value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} />
    {query.isError && <Alert type="warning" showIcon title={query.error?.message} />}
    <Table<Resource> rowKey="observation_id" dataSource={filtered} columns={columns(kind, english)}
      size="middle" tableLayout="fixed" scroll={{ x: 1080 }}
      pagination={{ current: Math.min(page, Math.ceil(filtered.length / 20) || 1), onChange: setPage, pageSize: 20, showSizeChanger: false, hideOnSinglePage: true }}
      locale={{ emptyText: search.trim() ? (english ? 'No matches in loaded resources' : '已加载的资源中没有匹配项') : (english ? 'No resources in this category' : '暂无此类资源') }}
      expandable={kind === 'container' ? {
        columnWidth: 46,
        rowExpandable: item => inventoryConnections(item, english).length > 0,
        expandedRowRender: item => <Space orientation="vertical">
          <Typography.Text strong>{english ? 'Mounts and networks' : '挂载与网络'}</Typography.Text>
          {inventoryConnections(item, english).map((line, index) => <Typography.Text key={index} code>{line}</Typography.Text>)}
        </Space>,
      } : { showExpandColumn: false }} />
    {query.hasNextPage && <Button className="inventory-load-more" loading={query.isFetching}
      onClick={() => void query.fetchNextPage()}>{english ? 'Load more' : '加载更多'}</Button>}
  </>
}
