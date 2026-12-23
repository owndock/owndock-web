import type { OrganizationOverview } from './api'

export interface OverviewIssue {
  key: string
  kind: 'host' | 'container' | 'target' | 'deployment'
  severity: 'critical' | 'warning'
  title: string
  detail: string
  projectId?: string
}

export function collectAggregateOverviewIssues(overview: OrganizationOverview | undefined, english: boolean): OverviewIssue[] {
  if (!overview) return []
  const issues: OverviewIssue[] = []
  if (overview.totals.managed_hosts_available && overview.totals.offline_managed_hosts > 0) {
    const count = overview.totals.offline_managed_hosts
    issues.push({
      key: 'hosts-offline', kind: 'host', severity: 'critical',
      title: english ? `${count} Managed Host${count === 1 ? '' : 's'} offline` : `${count} 台受管主机离线`,
      detail: english ? 'Organization · Managed Hosts' : '组织 · 受管主机',
    })
  }
  if (overview.totals.containers_available && overview.totals.unhealthy_containers > 0) {
    const count = overview.totals.unhealthy_containers
    issues.push({
      key: 'containers-unhealthy', kind: 'container', severity: 'critical',
      title: english ? `${count} unhealthy container${count === 1 ? '' : 's'}` : `${count} 个容器异常`,
      detail: english ? 'Projects · Container health' : '项目 · 容器健康',
      ...(overview.projects?.length === 1 && !overview.truncated ? { projectId: overview.projects[0]!.project.id } : {}),
    })
  }
  const unavailableTargets = overview.totals.runtime_targets - overview.totals.ready_runtime_targets
  if (unavailableTargets > 0) {
    issues.push({
      key: 'targets-not-ready', kind: 'target', severity: 'warning',
      title: english ? `${unavailableTargets} Runtime Target${unavailableTargets === 1 ? '' : 's'} not ready` : `${unavailableTargets} 个运行目标未就绪`,
      detail: english ? 'Authorized Projects · Runtime Targets' : '已授权项目 · 运行目标',
    })
  }
  if (overview.totals.failed_deployments > 0) {
    const count = overview.totals.failed_deployments
    issues.push({
      key: 'deployments-failed', kind: 'deployment', severity: 'critical',
      title: english ? `${count} failed Deployment${count === 1 ? '' : 's'}` : `${count} 个部署失败`,
      detail: english ? 'Authorized Projects · Deployment history' : '已授权项目 · 部署历史',
    })
  }
  return issues.sort((left, right) => left.severity === right.severity ? 0 : left.severity === 'critical' ? -1 : 1)
}
