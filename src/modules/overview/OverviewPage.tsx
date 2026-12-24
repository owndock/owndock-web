import './overview.css'
import { FleetSummary } from './FleetSummary'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, Empty, Progress, Segmented, Skeleton, Tag, Typography } from 'antd'
import { Activity, AlertTriangle, AppWindow, ArrowRight, BellRing, Boxes, CircleCheck, Clock3, Cpu, RefreshCw, Workflow, FolderKanban, HardDrive, MemoryStick, Network, Rocket, Server } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { RequestChart } from './RequestChart'
import { collectAggregateOverviewIssues } from './model'
import type { OverviewIssue } from './model'
import { organizationOverviewQuery, overviewMetricsParameters, recentAuditEventsQuery } from './queries'
import type { AuditEvent, OrganizationOverviewDeployment } from './api'
import { useAuth } from '../identity/AuthContext'
import { alertIncidentsQuery } from '../alerts/queries'
import type { AlertIncident } from '../alerts/api'
import { monitoringQuery } from '../monitoring/queries'
import { aggregateMetricSeries, combinedLatestMetricValue, latestMetricValue } from '../monitoring/series'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'

const deploymentLabels: Record<OrganizationOverviewDeployment['status'], [string, string]> = {
  pending_approval: ['Pending approval', '待审批'], queued: ['Queued', '排队中'], preparing: ['Preparing', '准备中'], deploying: ['Deploying', '部署中'], committing: ['Committing', '提交中'], canceling: ['Canceling', '取消中'],
  succeeded: ['Succeeded', '成功'], failed: ['Failed', '失败'], canceled: ['Canceled', '已取消'],
}

const deploymentColors: Record<OrganizationOverviewDeployment['status'], string> = {
  pending_approval: 'warning', queued: 'default', preparing: 'processing', deploying: 'processing', committing: 'cyan', canceling: 'warning',
  succeeded: 'success', failed: 'error', canceled: 'default',
}

const auditActionLabels: Record<string, [string, string]> = {
  'internal_registry.schedule.enable_requested': ['Schedule change requested', '申请启用或更新定时清理'],
  'internal_registry.schedule.disable_requested': ['Disable cleanup requested', '申请关闭定时清理'],
  'internal_registry.schedule.started': ['Cleanup started', '开始定时清理'],
  'internal_registry.schedule.succeeded': ['Cleanup completed', '定时清理完成'],
  'internal_registry.schedule.failed': ['Cleanup failed', '定时清理失败'],
  'internal_registry.schedule.unauthorized': ['Cleanup paused after permission change', '因权限变更暂停定时清理'],
  'internal_registry.tag.delete.deleted': ['Tag deleted', '镜像标签已删除'],
  'internal_registry.tag.delete.requested': ['Tag deletion requested', '申请删除镜像标签'],
  'internal_registry.tag.delete.failed': ['Tag deletion failed', '镜像标签删除失败'],
  'identity.bootstrap': ['Initialize OwnDock', '初始化 OwnDock'],
  'project.updated': ['Project updated', '更新项目'],
  'project.create': ['Create project', '创建项目'],
  'application.create': ['Create application', '创建应用'],
  'environment.create': ['Create environment', '创建环境'],
  'runtime_target.create': ['Create runtime target', '创建运行目标'],
  'deployment.create': ['Create deployment', '创建部署'],
  'deployment.create_automatic': ['Create automatic deployment', '自动创建部署'],
  'deployment.succeeded': ['Deployment succeeded', '部署成功'],
  'deployment.failed': ['Deployment failed', '部署失败'],
  'managed_host.create': ['Register managed host', '注册主机'],
}

const alertStatusLabels: Record<AlertIncident['status'], [string, string]> = {
  open: ['Open', '待处理'], acknowledged: ['Acknowledged', '已确认'], silenced: ['Silenced', '已静默'], resolved: ['Resolved', '已恢复'],
}

const issueSeverityLabels: Record<OverviewIssue['severity'], [string, string]> = {
  critical: ['Critical', '严重'], warning: ['Warning', '警告'],
}

export function OverviewPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const english = i18n.resolvedLanguage === 'en-US'
  const canReadOrganizationAudit = user?.role === 'owner'
  const overview = useQuery(organizationOverviewQuery())
  const audit = useQuery({ ...recentAuditEventsQuery(), enabled: canReadOrganizationAudit })
  const [range, setRange] = useState<'1h' | '24h' | '7d'>('24h')
  const windowParameters = () => overviewMetricsParameters(new Date(), range)
  const metrics = useQuery(monitoringQuery(windowParameters(), true, windowParameters))
  const alerts = useQuery(alertIncidentsQuery({ limit: 6 }))
  const totals = overview.data?.totals
  const projectSummaries = overview.data?.projects ?? []
  const recentDeployments = overview.data?.recent_deployments ?? []
  const issues = collectAggregateOverviewIssues(overview.data, english)
  const hasResources = totals && (totals.runtime_targets > 0 || totals.deployments > 0 ||
    (totals.managed_hosts_available && totals.managed_hosts > 0) || (totals.containers_available && totals.containers > 0))
  const loading = overview.isPending
  const data = !metrics.isError && metrics.data?.status === 'available' ? metrics.data : undefined
  const metricSummary = data?.summary
  const metricState = metrics.isError ? 'unavailable' : metrics.data?.status ?? (metrics.isPending ? 'loading' : 'no_data')
  const cpuNow = latestMetricValue(aggregateMetricSeries(data?.series, 'cpu_usage', 'average'))
  const memoryNow = latestMetricValue(aggregateMetricSeries(data?.series, 'memory_usage', 'sum'))
  const networkNow = combinedLatestMetricValue(
    aggregateMetricSeries(data?.series, 'network_receive_bytes', 'sum'),
    aggregateMetricSeries(data?.series, 'network_transmit_bytes', 'sum'),
  )
  const diskNow = combinedLatestMetricValue(
    aggregateMetricSeries(data?.series, 'disk_read_bytes', 'sum'),
    aggregateMetricSeries(data?.series, 'disk_write_bytes', 'sum'),
  )
  const sources = canReadOrganizationAudit ? [overview, audit, metrics, alerts] : [overview, metrics, alerts]
  const refreshing = sources.some(source => source.isFetching)
  const monitorPath = `/monitoring?range=${range}`
  const operations = english ? { deploy: 'Deploy', retry: 'Retry', rollback: 'Rollback' } : { deploy: '部署', retry: '重试', rollback: '回滚' }

  return (
    <div className="page-stack organization-overview">
      <section className="dashboard-hero">
        <div className="dashboard-heading">
          <Typography.Title>{t('nav.overview')}</Typography.Title>
          <span className={`api-state ${overview.isError ? 'unavailable' : loading ? 'pending' : ''}`}>
            <i />{overview.isError ? (english ? 'API unavailable' : 'API 不可用') : loading ? (english ? 'Connecting' : '连接中') : (english ? 'API connected' : 'API 已连接')}
          </span>
        </div>
        {totals && <div className="od-overview-pulse">
          <span>{english ? 'Ready targets' : '就绪目标'} <b>{totals.ready_runtime_targets} / {totals.runtime_targets}</b></span>
          <span>{english ? 'Deploying' : '部署中'} <b>{totals.active_deployments}</b></span>
          {totals.containers_available && <span>{english ? 'Running containers' : '运行容器'} <b>{totals.running_containers} / {totals.containers}</b></span>}
        </div>}
        <div className="launch-actions">
          <Button type="primary" icon={<Workflow size={16} />} onClick={() => void navigate('/cicd')}>{t('nav.cicd')}</Button>
          <Button onClick={() => void navigate('/projects')}>{t('overview.enterProjects')} <ArrowRight size={15} /></Button>
        </div>
      </section>

      {user?.role === 'owner' && <FleetSummary userId={user.id} english={english} />}
      {overview.isError ? <DataSourceNotice kind="unavailable">{overview.error.message}</DataSourceNotice> : overview.data?.truncated ? <DataSourceNotice kind="partial">{i18n.resolvedLanguage === 'en-US' ? `Showing ${overview.data.projects_included} of ${overview.data.totals.projects} authorized projects.` : `当前显示 ${overview.data.projects_included} 个项目，共 ${overview.data.totals.projects} 个。`}</DataSourceNotice> : null}

      {hasResources && issues.length > 0 && (
        <button type="button" className="overview-attention" onClick={() => document.getElementById('overview-issues')?.focus()}>
          <AlertTriangle size={18} />{english ? `${issues.length} areas need attention` : `有 ${issues.length} 类问题需要处理`}
          <span>{english ? 'View issues' : '查看异常'} <ArrowRight size={14} /></span>
        </button>
      )}
      {totals?.deployments === 0 && !overview.data?.truncated && !overview.isError && (
          <section className="launch-card">
            <strong>{english ? 'Quick start' : '快速开始'}</strong>
            <div className="launch-steps">
              <span className={(totals?.projects ?? 0) > 0 ? 'complete' : ''}><CircleCheck />{t('overview.createProject')}</span>
              <span className={(totals?.applications ?? 0) > 0 ? 'complete' : ''}><CircleCheck />{t('overview.addApplication')}</span>
              <span className={(totals?.ready_runtime_targets ?? 0) > 0 ? 'complete' : ''}><CircleCheck />{t('overview.connectTarget')}</span>
              <span className={(totals?.deployments ?? 0) > 0 ? 'complete' : ''}><CircleCheck />{t('overview.startDeployment')}</span>
            </div>
            <Button type="link" onClick={() => void navigate('/projects')}>{t('overview.continueSetup')} <ArrowRight size={15} /></Button>
          </section>
      )}

      <section className="overview-metric-grid" aria-label={english ? 'Organization resource statistics' : '组织资源统计'}>
        <OverviewMetric icon={<FolderKanban />} label={t('overview.projects')} value={totals?.projects} loading={loading} tone="blue" />
        <OverviewMetric icon={<AppWindow />} label={t('overview.applications')} value={totals?.applications} loading={loading} tone="cyan" />
        <OverviewMetric icon={<Server />} label={t('overview.targets')} value={totals?.runtime_targets} loading={loading} tone="violet" />
        <OverviewMetric icon={<Boxes />} label={t('overview.containers')} value={totals?.containers_available ? totals.containers : undefined} loading={loading} tone="mint" />
        <OverviewMetric icon={<Rocket />} label={t('overview.deployments')} value={totals?.deployments} loading={loading} tone="amber" />
      </section>

      <div className="overview-toolbar">
        <div className="overview-toolbar-title"><Activity size={18} />{english ? 'Service metrics' : '服务监控'}</div>
        <div className="overview-tools">
          <span className="refresh-note">{english ? 'Refresh every 30s' : '每 30 秒刷新'}</span>
          <Segmented<'1h' | '24h' | '7d'> value={range} onChange={setRange} options={['1h', '24h', '7d']} />
          <Button aria-label={english ? 'Refresh' : '刷新'} loading={refreshing} onClick={() => sources.forEach(source => void source.refetch())} icon={<RefreshCw size={15} />} />
        </div>
      </div>
      <div className="overview-signals">
        <Card className="control-card traffic-card" title={<PanelTitle icon={<Activity />} title={english ? 'Requests per second' : '每秒请求数'} />}
          extra={<Button type="link" onClick={() => void navigate(monitorPath)}>{english ? 'Monitoring' : '查看监控'} <ArrowRight size={14} /></Button>}>
          <div className="traffic-stats">
            <TrafficMetric label={english ? 'Requests' : '请求量'} value={metricSummary ? formatCompact(metricSummary.request_count, i18n.resolvedLanguage) : '—'} />
            <TrafficMetric label={english ? 'Error rate' : '错误率'} value={metricSummary ? `${(metricSummary.error_rate * 100).toFixed(2)}%` : '—'} negative={(metricSummary?.error_rate ?? 0) > 0.01} />
            <TrafficMetric label={english ? 'P95 latency' : 'P95 延迟'} value={metricSummary ? `${Math.round(metricSummary.p95_latency_ms)} ms` : '—'} />
            <TrafficMetric label={english ? 'Egress' : '出站流量'} value={metricSummary ? formatBytes(metricSummary.egress_bytes) : '—'} />
          </div>
          <RequestChart data={data} english={english} empty={metricAvailabilityNote(metricState, english)} />
          {data?.truncated && <span className="partial-series">{english ? 'Only part of the series is shown' : '仅显示部分监控数据'}</span>}
        </Card>
        <Card className="control-card health-card" title={<PanelTitle icon={<CircleCheck />} title={t('overview.health')} />}>
            {loading ? <Skeleton active /> : overview.isError ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={overview.error.message}><Button onClick={() => void overview.refetch()}>{t('common.retry')}</Button></Empty> : (
              <div className="health-grid">
                <HealthGauge label={english ? 'Managed Hosts' : '在线主机'} value={totals?.managed_hosts_available ? totals.online_managed_hosts : undefined} total={totals?.managed_hosts ?? 0} unavailable={totals ? !totals.managed_hosts_available : false} color="#36d6b0" english={english} />
                <HealthGauge label={english ? 'Ready Targets' : '就绪目标'} value={totals?.ready_runtime_targets} total={totals?.runtime_targets ?? 0} color="#4c9aff" english={english} />
                <HealthGauge label={english ? 'Healthy Containers' : '健康容器'} value={totals?.containers_available ? totals.healthy_containers : undefined} total={totals?.containers ?? 0} unavailable={totals ? !totals.containers_available : false} color="#37c6ed" english={english} detail={totals?.containers_available ? (english ? `${totals.unhealthy_containers} unhealthy · ${totals.containers_without_healthcheck} without healthcheck` : `${totals.unhealthy_containers} 个异常 · ${totals.containers_without_healthcheck} 个未配置检查`) : undefined} />
                <HealthGauge label={english ? 'Successful Deployments' : '成功部署'} value={totals?.successful_deployments} total={totals?.deployments ?? 0} color="#9a8aff" english={english} />
                <div className="delivery-pulse">
                  <Activity />
                  <strong>{totals?.active_deployments ?? 0}</strong>
                  <span>{t('overview.activeDeployments')}</span>
                  <small className={(totals?.failed_deployments ?? 0) > 0 ? 'has-failures' : ''}>{t('overview.failedRecords', { count: totals?.failed_deployments ?? 0 })}</small>
                </div>
              </div>
            )}
          </Card>

      </div>
      <button type="button" className="overview-resource-pulse" onClick={() => void navigate(monitorPath)}>
            <ResourceMetric icon={<Cpu />} label={english ? 'Average CPU' : '平均 CPU'} value={cpuNow === undefined ? '—' : `${cpuNow.toFixed(1)}%`} />
            <ResourceMetric icon={<MemoryStick />} label={english ? 'Memory' : '内存'} value={memoryNow === undefined ? '—' : formatBytes(memoryNow)} />
            <ResourceMetric icon={<Network />} label={english ? 'Network I/O' : '网络 I/O'} value={networkNow === undefined ? '—' : `${formatBytes(networkNow)}/s`} />
            <ResourceMetric icon={<HardDrive />} label={english ? 'Disk I/O' : '磁盘 I/O'} value={diskNow === undefined ? '—' : `${formatBytes(diskNow)}/s`} />
        <ArrowRight size={17} />
      </button>

      <div className="overview-content-grid">
        <div className="overview-primary-column">
          <Card className={`control-card issue-card ${issues.length ? 'has-issues' : 'all-clear'}`} title={<PanelTitle icon={<AlertTriangle />} title={english ? 'Incidents & attention' : '异常与待处理'} />} extra={overview.isError || !issues.length ? null : <Tag color="error">{english ? `${issues.length} open` : `${issues.length} 个待处理`}</Tag>}>
            {loading ? <Skeleton active /> : overview.isError ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={i18n.resolvedLanguage === 'en-US' ? 'Attention data is unavailable.' : '待处理数据不可用。'} /> : !hasResources ? (
              <div className="all-clear-state" style={{ color: 'var(--muted)' }}><Server /><div>
                <strong>{english ? 'No resources to check' : '暂无可检查的资源'}</strong>
                <span>{english ? 'Resources and deployments you can access will appear here.' : '接入资源后，这里会显示你有权限查看的异常。'}</span>
              </div></div>
            ) : issues.length === 0 ? (
              <div className="all-clear-state"><CircleCheck /><div><strong>{i18n.resolvedLanguage === 'en-US' ? 'No issues found' : '暂未发现异常'}</strong><span>{i18n.resolvedLanguage === 'en-US' ? 'Based on the resources visible in this overview.' : '仅统计本页可见的资源和部署记录。'}</span></div></div>
            ) : (
              <div id="overview-issues" tabIndex={-1} className="issue-list">
                {issues.slice(0, 6).map((issue) => <IssueItem key={issue.key} issue={issue} english={english} onOpen={() => void navigate(issuePath(issue))} />)}
              </div>
            )}
          </Card>

          <Card className="control-card" title={<PanelTitle icon={<Rocket />} title={t('overview.recentDeployments')} />}>
            {loading ? <Skeleton active /> : recentDeployments.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={overview.isError ? overview.error.message : t('overview.noDeployments')} />
            ) : (
              <div className="deployment-stream">
                {recentDeployments.map((deployment) => {
                  const project = projectSummaries.find((item) => item.project.id === deployment.project_id)?.project
                  return <button type="button" key={deployment.id} onClick={() => void navigate(`/projects/${deployment.project_id}/deployments?deployment_id=${deployment.id}`)}>
                    <span className="stream-icon"><Rocket /></span>
                    <span className="stream-copy"><strong>{project?.name ?? (english ? 'Unavailable project' : '项目不可用')}</strong><small>{operations[deployment.operation]} · {formatDateTime(deployment.created_at, i18n.resolvedLanguage)}</small></span>
                    <Tag color={deploymentColors[deployment.status]}>{deploymentLabels[deployment.status][english ? 0 : 1]}</Tag>
                    <ArrowRight size={16} />
                  </button>
                })}
              </div>
            )}
          </Card>

          <Card className="control-card" title={<PanelTitle icon={<FolderKanban />} title={t('overview.recentProjects')} />} extra={<Button type="link" onClick={() => void navigate('/projects')}>{t('overview.allProjects')}</Button>}>
            {overview.isPending ? <Skeleton active /> : projectSummaries.length ? (
              <div className="overview-project-list">
                {projectSummaries.slice(0, 4).map((summary, index) => {
                  const project = summary.project
                  return (
                    <button type="button" key={project.id} onClick={() => void navigate(`/projects/${project.id}`)}>
                      <span className="project-index">{String(index + 1).padStart(2, '0')}</span>
                      <span><strong>{project.name}</strong><small>{summary.applications} {english ? 'Apps' : '个应用'} · {summary.runtime_targets} {english ? 'Targets' : '个运行目标'}</small></span>
                      <ArrowRight size={16} />
                    </button>
                  )
                })}
              </div>
            ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={overview.isError ? overview.error.message : (i18n.resolvedLanguage === 'en-US' ? 'Create the first project to start delivery.' : '创建第一个项目，开始组织交付资源')} />}
          </Card>
        </div>

        <aside className="overview-side-column">
          <Card className="control-card overview-alert-card" title={<PanelTitle icon={<BellRing />} title={english ? 'Recent alerts' : '最近告警'} />} extra={<Button type="link" onClick={() => void navigate('/alerts')}>{english ? 'All alerts' : '全部告警'}</Button>}>
            {alerts.isPending ? <Skeleton active /> : alerts.isError ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={alerts.error.message} /> : alerts.data.items.length ? (
              <div className="overview-alert-list">
                {alerts.data.items.map((incident) => <AlertItem key={incident.id} incident={incident} projectName={projectSummaries.find((summary) => summary.project.id === incident.project_id)?.project.name} english={english} locale={i18n.resolvedLanguage} onOpen={() => void navigate(`/alerts/${incident.id}`)} />)}
              </div>
            ) : <div className="all-clear-state compact"><CircleCheck /><div><strong>{english ? 'No alert incidents' : '暂无告警事件'}</strong><span>{english ? 'No incidents are visible in your authorized scope.' : '当前授权范围内没有告警事件。'}</span></div></div>}
          </Card>

          <Card className="control-card activity-card" title={<PanelTitle icon={<Clock3 />} title={t('overview.recentActivity')} />}>
            {!canReadOrganizationAudit ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={english ? 'Organization-wide audit is Owner-only.' : '仅组织所有者可查看。'} /> : audit.isPending ? <Skeleton active /> : audit.data?.length ? (
              <div className="audit-feed">
                {audit.data.map((event) => <AuditItem key={event.id} event={event} projectName={projectSummaries.find(({ project }) => project.id === event.project_id)?.project.name} english={english} locale={i18n.resolvedLanguage} />)}
              </div>
            ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={audit.isError ? (english ? 'Audit events are temporarily unavailable' : '暂时无法读取审计事件') : (english ? 'No recent activity' : '暂无活动')} />}
          </Card>


        </aside>
      </div>
    </div>
  )
}

function TrafficMetric({ label, value, negative = false }: { label: string; value: string; negative?: boolean }) {
  return <span><small>{label}</small><strong className={negative ? 'negative' : ''}>{value}</strong></span>
}

function ResourceMetric({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <span className="resource-pulse-metric"><i>{icon}</i><span><small>{label}</small><strong>{value}</strong></span></span>
}

function AlertItem({ incident, projectName, english, locale, onOpen }: { incident: AlertIncident; projectName?: string | undefined; english: boolean; locale: string | undefined; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen}>
      <span className={`overview-alert-icon ${incident.severity}`}><BellRing /></span>
      <span><strong>{incident.rule_name}</strong><small>{formatDateTime(incident.updated_at, locale)} · {projectName ?? (english ? 'Unavailable project' : '项目不可用')}</small></span>
      <Tag color={incident.status === 'resolved' ? 'success' : incident.severity === 'critical' ? 'error' : 'warning'}>{alertStatusLabels[incident.status][english ? 0 : 1]}</Tag>
    </button>
  )
}

function OverviewMetric({ icon, label, value, loading, tone }: { icon: ReactNode; label: string; value: number | undefined; loading: boolean; tone: string }) {
  return (
    <div className={`overview-metric tone-${tone}`}>
      <span className="overview-metric-icon">{icon}</span>
      <span><small>{label}</small>{loading ? <Skeleton.Input active size="small" /> : <strong>{value ?? '—'}</strong>}</span>
    </div>
  )
}

function PanelTitle({ icon, title }: { icon: ReactNode; title: string }) {
  return <span className="overview-panel-title">{icon}<strong>{title}</strong></span>
}

function HealthGauge({ label, value, total, color, english, unavailable = false, detail }: { label: string; value: number | undefined; total: number; color: string; english: boolean; unavailable?: boolean; detail?: string | undefined }) {
  const percent = total > 0 && value !== undefined ? Math.min(value < total ? 99 : 100, Math.round((value / total) * 100)) : 0
  return (
    <div className="health-gauge">
      <Progress type="circle" size={62} strokeWidth={7} percent={percent} strokeColor={color} railColor="var(--track)"
        format={() => unavailable || !total ? '—' : `${percent}%`} />
      <div>
        <span>{label}</span>
        <strong>{unavailable ? '—' : `${value ?? 0} / ${total}`}</strong>
        {unavailable || !total || detail ? <small>{unavailable ? (english ? 'Unavailable' : '无法查看') : !total ? (english ? 'No resources' : '暂无资源') : detail}</small> : null}
      </div>
    </div>
  )
}

function AuditItem({ event, projectName, english, locale }: { event: AuditEvent; projectName: string | undefined; english: boolean; locale: string | undefined }) {
  return (
    <div className="audit-item">
      <span className="audit-marker"><Clock3 /></span>
      <span><strong>{auditActionLabels[event.action]?.[english ? 0 : 1] ?? event.action.replaceAll('_', ' ')}</strong><small title={event.resource_id}>{projectName ?? (event.project_id ? (english ? 'Project activity' : '项目操作') : (english ? 'Organization activity' : '组织操作'))}</small></span>
      <time>{formatDateTime(event.created_at, locale)}</time>
    </div>
  )
}

function IssueItem({ issue, english, onOpen }: { issue: OverviewIssue; english: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen}>
      <span className={`issue-severity ${issue.severity}`}><AlertTriangle /></span>
      <span><strong>{issue.title}</strong><small>{issue.detail}</small></span>
      <Tag color={issue.severity === 'critical' ? 'error' : 'warning'}>{issueSeverityLabels[issue.severity][english ? 0 : 1]}</Tag>
      <ArrowRight size={15} />
    </button>
  )
}

function issuePath(issue: OverviewIssue) {
  if (issue.kind === 'host') return '/managed-hosts'
  const module = issue.kind === 'container' ? 'containers' : issue.kind === 'target' ? 'runtime-targets' : 'deployments'
  return issue.projectId ? `/projects/${issue.projectId}/${module}` : '/projects'
}

function formatDateTime(value: string, locale: string | undefined) {
  return new Intl.DateTimeFormat(locale ?? 'zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}

function formatCompact(value: number, locale: string | undefined) {
  return new Intl.NumberFormat(locale ?? 'zh-CN', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

function formatBytes(value: number) {
  if (value < 1024) return `${Number(value.toFixed(1))} B`
  const units = ['KiB', 'MiB', 'GiB', 'TiB']
  let amount = value
  let index = -1
  do {
    amount /= 1024
    index += 1
  } while (amount >= 1024 && index < units.length - 1)
  return `${amount >= 100 ? amount.toFixed(0) : amount.toFixed(1)} ${units[index]}`
}

function metricAvailabilityNote(state: string, english: boolean) {
  if (state === 'loading') return english ? 'loading' : '加载中'
  if (state === 'no_data') return english ? 'No data in this period. Check traffic and metric collection.' : '该时段暂无数据，请检查服务是否有流量、指标采集是否开启。'
  if (state === 'unavailable') return english ? 'provider unavailable' : '数据源不可用'
  return english ? 'No request data for this period' : '所选时间内暂无请求数据'
}
