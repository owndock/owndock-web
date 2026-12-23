import { describe, expect, it } from 'vitest'

import { collectAggregateOverviewIssues } from './model'
import type { OrganizationOverview } from './api'

describe('organization overview model', () => {
  it('does not report incidents before the aggregate is available', () => {
    expect(collectAggregateOverviewIssues(undefined, true)).toEqual([])
  })

  it('links unhealthy containers only to an unambiguous project', () => {
    const overview = {
      totals: { containers_available: true, unhealthy_containers: 2, runtime_targets: 1, ready_runtime_targets: 1 },
      projects: [{ project: { id: 'p1' } }],
      truncated: false,
    } as OrganizationOverview
    expect(collectAggregateOverviewIssues(overview, true)[0]).toMatchObject({ kind: 'container', projectId: 'p1' })
    expect(collectAggregateOverviewIssues({ ...overview, truncated: true }, true)[0]).not.toHaveProperty('projectId')
  })

  it('does not turn unavailable host totals into an all-clear issue state', () => {
    const overview = {
      totals: {
        projects: 1, applications: 1, runtime_targets: 2, ready_runtime_targets: 1,
        deployments: 3, active_deployments: 0, successful_deployments: 1, failed_deployments: 2,
        managed_hosts_available: false, managed_hosts: 0, online_managed_hosts: 0, offline_managed_hosts: 0,
        containers_available: false, containers: 0, running_containers: 0, restarting_containers: 0,
        exited_containers: 0, healthy_containers: 0, unhealthy_containers: 0, starting_containers: 0, containers_without_healthcheck: 0,
      },
    } as OrganizationOverview
    expect(collectAggregateOverviewIssues(overview, true).map((issue) => issue.kind)).toEqual(['deployment', 'target'])
  })

  it('localizes aggregate operational issues without changing their routing identity', () => {
    const overview = {
      totals: {
        projects: 1, applications: 1, runtime_targets: 2, ready_runtime_targets: 1,
        deployments: 2, active_deployments: 0, successful_deployments: 1, failed_deployments: 1,
        managed_hosts_available: true, managed_hosts: 2, online_managed_hosts: 1, offline_managed_hosts: 1,
        containers_available: true, containers: 1, running_containers: 1, restarting_containers: 0,
        exited_containers: 0, healthy_containers: 1, unhealthy_containers: 0, starting_containers: 0, containers_without_healthcheck: 0,
      },
    } as OrganizationOverview

    expect(collectAggregateOverviewIssues(overview, false)).toEqual([
      expect.objectContaining({ key: 'hosts-offline', title: '1 台受管主机离线', detail: '组织 · 受管主机' }),
      expect.objectContaining({ key: 'deployments-failed', title: '1 个部署失败', detail: '已授权项目 · 部署历史' }),
      expect.objectContaining({ key: 'targets-not-ready', title: '1 个运行目标未就绪', detail: '已授权项目 · 运行目标' }),
    ])
    expect(collectAggregateOverviewIssues(overview, true).map((issue) => issue.title)).toEqual([
      '1 Managed Host offline', '1 failed Deployment', '1 Runtime Target not ready',
    ])
  })
})
