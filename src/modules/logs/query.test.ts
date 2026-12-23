import { describe, expect, it } from 'vitest'

import { exportInputFromQuery, queryFromSearch, streamQueryFromHistorical } from './LogsPage'

describe('runtime log query model', () => {
  it('maps every supported resource and correlation filter into a bounded query', () => {
    const search = new URLSearchParams([
      ['range', '24h'], ['project_id', 'project-1'], ['application_id', 'application-1'], ['environment_id', 'environment-1'],
      ['managed_host_id', 'host-1'], ['runtime_target_id', 'target-1'], ['instance_id', 'instance-1'], ['deployment_id', 'deployment-1'],
      ['trace_id', '0123456789abcdef'], ['level', 'ERROR'], ['q', 'database timeout'],
    ])

    expect(queryFromSearch(search, new Date('2026-10-03T08:42:51Z'))).toEqual({
      from: '2026-10-02T08:42:00.000Z', to: '2026-10-03T08:42:00.000Z', limit: 100,
      project_id: 'project-1', application_id: 'application-1', environment_id: 'environment-1', managed_host_id: 'host-1',
      runtime_target_id: 'target-1', instance_id: 'instance-1', deployment_id: 'deployment-1', trace_id: '0123456789abcdef',
      level: 'ERROR', q: 'database timeout',
    })
  })

  it('keeps a cursor page on its original absolute window', () => {
    const search = new URLSearchParams('range=1h&from=2026-10-02T05%3A00%3A00Z&to=2026-10-02T06%3A00%3A00Z&cursor=signed-page-2')
    expect(queryFromSearch(search, new Date('2026-10-03T08:42:51Z'))).toMatchObject({
      from: '2026-10-02T05:00:00.000Z', to: '2026-10-02T06:00:00.000Z', cursor: 'signed-page-2',
    })
  })

  it('preserves filters while removing historical paging fields from live and export requests', () => {
    const query = queryFromSearch(new URLSearchParams('project_id=project-1&managed_host_id=host-1&trace_id=0123456789abcdef&cursor=signed-page-2'), new Date('2026-10-03T08:42:51Z'))

    expect(streamQueryFromHistorical(query)).toEqual({ project_id: 'project-1', managed_host_id: 'host-1', trace_id: '0123456789abcdef' })
    expect(exportInputFromQuery(query)).toEqual({
      from: '2026-10-03T07:42:00.000Z', to: '2026-10-03T08:42:00.000Z',
      project_id: 'project-1', managed_host_id: 'host-1', trace_id: '0123456789abcdef',
    })
  })
})
