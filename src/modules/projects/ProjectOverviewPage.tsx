import { useQueries, useQuery } from '@tanstack/react-query'
import { Card, Empty, Skeleton, Space, Table, Tag, Typography } from 'antd'
import { AppWindow, Boxes, Rocket, Server } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router-dom'

import type { ProjectDeployment } from './api'
import { applicationsQuery, deploymentsQuery, environmentsQuery, projectsQuery, routesQuery, targetsQuery } from './queries'
import { ReleaseReference } from './releaseReference'
import { enumLabel } from '../../shared/ui/enumLabel'

const statusColors: Record<ProjectDeployment['status'], string> = {
  pending_approval: 'warning', queued: 'default', preparing: 'processing', deploying: 'processing', canceling: 'warning',
  committing: 'processing', succeeded: 'success', failed: 'error', canceled: 'default',
}

export function ProjectOverviewPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const locale = english ? 'en-US' : 'zh-CN'
  const { projectId } = useParams()
  const resolvedProjectId = projectId ?? ''

  const projects = useQuery(projectsQuery())
  const [applications, environments, targets, deployments] = useQueries({
    queries: [applicationsQuery(resolvedProjectId), environmentsQuery(resolvedProjectId), targetsQuery(resolvedProjectId), deploymentsQuery(resolvedProjectId)],
  })
  const routes = useQuery({ ...routesQuery(resolvedProjectId), enabled: !!deployments.data?.length })
  const recent = [...(deployments.data ?? [])].sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  const topology = new Map<string, ProjectDeployment>()
  for (const d of recent) {
    const key = [d.application_id,d.environment_id,d.runtime_target_id].join('/')
    if (d.status === 'succeeded' && !topology.has(key)) topology.set(key,d)
  }
  const project = projects.data?.find((item) => item.id === resolvedProjectId)
  const loading = applications.isPending || environments.isPending || targets.isPending || deployments.isPending

  if (!projectId) return <Navigate to="/projects" replace />

  return (
    <div className="page-stack project-overview">
      <header className="page-heading overview-heading">
        <div>
          <p className="page-kicker">{english ? 'Project overview' : '项目概览'}</p>
          <Typography.Title>{project?.name ?? (english ? 'Project overview' : '项目概览')}</Typography.Title>
          <Typography.Paragraph type="secondary">{english ? 'View project resources and recent deployments.' : '查看项目资源和最近部署。'}</Typography.Paragraph>
        </div>
        <Tag color="cyan">{english ? 'Live project data' : '项目实时数据'}</Tag>
      </header>

      <div className="metric-grid">
        <MetricCard icon={<AppWindow />} label={english ? 'Applications' : '应用'} value={applications.data?.length} loading={applications.isPending} />
        <MetricCard icon={<Boxes />} label={english ? 'Environments' : '环境'} value={environments.data?.length} loading={environments.isPending} />
        <MetricCard icon={<Server />} label={english ? 'Runtime targets' : '运行目标'} value={targets.data?.length} loading={targets.isPending} />
        <MetricCard icon={<Rocket />} label={english ? 'Deployment records' : '部署记录'} value={deployments.data?.length} loading={deployments.isPending} />
      </div>

      {!!topology.size && <Card title={english ? 'Deployment topology' : '部署拓扑'} extra={<Link to={`/projects/${projectId}/containers`}>{english ? 'Container health' : '查看容器健康'}</Link>}>
        <Typography.Paragraph type="secondary">{english ? 'Latest successful deployment per target. Select an application to inspect live metrics.' : '按运行目标展示最近一次成功部署。点击应用查看实时指标。'}</Typography.Paragraph>
        {Array.from(topology.entries()).map(([key,d]) => {
          const routesForApp = routes.data?.filter(r => r.application_id===d.application_id && r.environment_id===d.environment_id && r.runtime_target_id===d.runtime_target_id)
          return <div className="deployment-map" key={key}>
            <div><small>{english ? 'Routes' : '访问域名'}</small>{routesForApp?.map(r=><Link key={r.id} to={`/projects/${projectId}/application-routes?route_id=${r.id}`}>{r.hostname}</Link>)}{!routesForApp?.length && '—'}</div>
            <div><small>{english ? 'Application' : '应用'}</small><Link to={`/monitoring/services/${d.application_id}?project_id=${projectId}`}>{applications.data?.find(a=>a.id===d.application_id)?.name ?? '—'}</Link></div>
            <div><small>{english ? 'Environment / target' : '环境 / 运行目标'}</small><Link to={`/projects/${projectId}/containers?runtime_target_id=${d.runtime_target_id}`}>{environments.data?.find(e=>e.id===d.environment_id)?.name} / {targets.data?.find(t=>t.id===d.runtime_target_id)?.name}</Link></div>
            <div><small>{english ? 'Networks / volumes' : '网络 / 存储卷'}</small><Link to={`/projects/${projectId}/deployments?deployment_id=${d.id}`}>{[...(d.bindings?.networks ?? []),...(d.bindings?.volumes ?? []).map(v=>v.volume),d.bindings?.network,d.bindings?.volume].filter(Boolean).join(' · ') || (english ? 'View deployment' : '查看部署')}</Link></div>
          </div>
        })}
      </Card>}

      <Card className="overview-card" title={english ? 'Recent deployments' : '最近部署'} extra={<Typography.Text type="secondary">{english ? 'Refreshes every 15 seconds' : '每 15 秒刷新'}</Typography.Text>}>
        {loading ? <Skeleton active /> : (
          <Table<ProjectDeployment>
            rowKey="id"
            pagination={false}
            locale={{ emptyText: <Empty description={english ? 'No deployment records yet' : '还没有部署记录'} /> }}
            dataSource={recent.slice(0, 8)}
            columns={[
              { title: english ? 'Operation' : '操作', dataIndex: 'operation', render: (value: string) => <Typography.Text strong>{enumLabel(value, english)}</Typography.Text> },
              { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: ProjectDeployment['status']) => <Tag color={statusColors[value]}>{enumLabel(value, english)}</Tag> },
              { title: english ? 'Release' : '发布版本', dataIndex: 'release_id', ellipsis: true, render: (value: string, item) => <ReleaseReference image={item.release_image_digest} id={value} english={english} /> },
              { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) },
            ]}
          />
        )}
      </Card>

      {!loading && !recent.length && <Card className="journey-card">
        <Space orientation="vertical" size={4}>
          <Typography.Text type="secondary">{english ? 'Next steps' : '下一步'}</Typography.Text>
          <Typography.Title level={4}>{english ? 'Prepare the first deployment' : '准备首次部署'}</Typography.Title>
          <Typography.Paragraph>{english ? 'Connect a Registry, add a runtime target, then create an environment and Release.' : '连接镜像仓库并添加运行目标，然后创建环境和发布版本。'}</Typography.Paragraph>
        </Space>
        <div className="journey-track"><span className="done">{english ? 'Project' : '项目'}</span><span>{english ? 'Application' : '应用'}</span><span>{english ? 'Release' : '发布版本'}</span><span>{english ? 'Deployment' : '部署'}</span></div>
      </Card>}
    </div>
  )
}

function MetricCard({ icon, label, value, loading }: { icon: ReactNode; label: string; value: number | undefined; loading: boolean }) {
  return (
    <Card className="metric-card">
      <div className="metric-icon">{icon}</div>
      <div><Typography.Text type="secondary">{label}</Typography.Text>{loading ? <Skeleton.Input active size="small" /> : <strong>{value ?? 0}</strong>}</div>
    </Card>
  )
}
