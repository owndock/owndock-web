import { useQuery } from '@tanstack/react-query'
import { Card, Space, Tag } from 'antd'
import { Link } from 'react-router-dom'
import { apiClient } from '../../shared/api/client'
import { PairNames } from '../hosts/PairRoutes'

export function FleetSummary({ userId, english }: { userId: string; english: boolean }) {
  const query = useQuery({
    queryKey: ['ops-center', userId],
    refetchInterval: 30000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/api/v1/ops-center')
      if (!data || error) throw new Error()
      return data
    },
  })
  const info = query.data
  if (!info?.pairs) return null
  const routes = info.pairs.items.filter(row => row.rule?.enabled)
  if (!routes.length) return null
  const now = query.dataUpdatedAt / 1000
  const stale = query.isError || Math.abs(now - info.updated) > 90 || Math.abs(now - info.pairs.updated) > 45
  const ready = routes.filter(row => row.local && row.peer && row.applied === row.rule?.version)
  const degraded = routes.filter(row => !row.local || !row.peer || row.applied !== row.rule?.version)
  return <Card title={english ? 'Two-node traffic' : '双节点流量'} extra={<Link to="/ops-center">{english ? 'View recovery' : '查看灾备'}</Link>}>
    {stale ? (english ? 'Status expired' : '状态已过期') : <Space orientation="vertical" size="middle">
      <Space wrap>
        <Tag color={degraded.length ? 'orange' : 'green'}>{english ? 'Ready' : '双节点就绪'} · {ready.length} / {routes.length}</Tag>
        <Tag>{english ? 'Primary only' : '仅本机'} · {routes.filter(row => row.local && !row.peer).length}</Tag>
        <Tag>{english ? 'Peer only' : '仅对端'} · {routes.filter(row => !row.local && row.peer).length}</Tag>
        <Tag>{english ? 'Unavailable' : '均不可用'} · {routes.filter(row => !row.local && !row.peer).length}</Tag>
      </Space>
      {degraded.slice(0, 3).map(row => <Space wrap key={row.key}>
        <PairNames row={row} />
        <Tag color={row.local ? 'green' : 'red'}>{english ? 'Local' : '本机'} · {row.local ? (english ? 'Up' : '正常') : (english ? 'Down' : '不可用')}</Tag>
        <Tag color={row.peer ? 'green' : 'red'}>{english ? 'Peer' : '对端'} · {row.peer ? (english ? 'Up' : '正常') : (english ? 'Down' : '不可用')}</Tag>
        {row.applied !== row.rule?.version && <Tag color="orange">{english ? 'Applying rule' : '规则待生效'}</Tag>}
      </Space>)}
    </Space>}
  </Card>
}
