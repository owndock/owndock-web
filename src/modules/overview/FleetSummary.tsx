import { useQuery } from '@tanstack/react-query'
import { Card, Space, Tag } from 'antd'
import { Link } from 'react-router-dom'
import { apiClient } from '../../shared/api/client'
import { PairNames } from '../hosts/PairRoutes'

export function FleetSummary({ userId, english }: { userId: string; english: boolean }) {
  const query = useQuery({
    queryKey: ['ops-center', userId],
    refetchInterval: query => query.state.data === null ? false : 30000,
    retry: false,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/ops-center')
      // A fresh installation has no organization bound to the operations worker.
      if (response.status === 403) return null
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
  const ordered = [...degraded, ...ready]
  return <Card title={english ? 'Service topology' : '服务拓扑'} extra={<Link to="/ops-center">{english ? 'View recovery' : '查看灾备'}</Link>}>
    {stale ? (english ? 'Status expired' : '状态已过期') : <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Space wrap>
        <Tag color={degraded.length ? 'orange' : 'green'}>{english ? 'Ready' : '双节点就绪'} · {ready.length} / {routes.length}</Tag>
        <Tag>{english ? 'Primary only' : '仅本机'} · {routes.filter(row => row.local && !row.peer).length}</Tag>
        <Tag>{english ? 'Peer only' : '仅对端'} · {routes.filter(row => !row.local && row.peer).length}</Tag>
        <Tag>{english ? 'Unavailable' : '均不可用'} · {routes.filter(row => !row.local && !row.peer).length}</Tag>
      </Space>
      <div className="od-topology">
      {ordered.slice(0, 4).map(row => <div className="od-route" key={row.key}>
        <Link to={'/monitoring/services/' + encodeURIComponent(row.application) + '?' +
          new URLSearchParams({project_id:row.project, environment_id:row.environment}).toString()}>
          <PairNames row={row} />
        </Link>
        <span className="od-listener">{english ? 'Private port' : '私网端口'} · {row.rule?.listen ?? '—'}</span>
        <div className="od-nodes">
        <Tag color={row.local ? 'green' : 'red'}>{english ? 'Local' : '本机'} · {row.local ? (english ? 'Up' : '正常') : (english ? 'Down' : '不可用')}</Tag>
        <Tag color={row.peer ? 'green' : 'red'}>{english ? 'Peer' : '对端'} · {row.peer ? (english ? 'Up' : '正常') : (english ? 'Down' : '不可用')}</Tag>
        </div>
        {row.temporary && <Tag color="blue">{english ? 'Spare active' : '临时副本运行中'}</Tag>}
        {row.applied !== row.rule?.version && <Tag color="orange">{english ? 'Applying rule' : '规则待生效'}</Tag>}
      </div>)}
      </div>
      <Link to="/traffic">{english ? 'Manage all routes' : '管理全部入口'} · {routes.length}</Link>
    </Space>}
  </Card>
}
