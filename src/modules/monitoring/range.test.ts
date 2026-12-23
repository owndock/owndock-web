import { describe, expect, it } from 'vitest'

import { metricsQueryFromSearch, serviceOverviewQueryFromSearch } from './range'

describe('metricsQueryFromSearch', () => {
  it('creates a bounded preset query with URL filters', () => {
    const search = new URLSearchParams('range=7d&project_id=project-1&managed_host_id=host-1')
    expect(metricsQueryFromSearch(search, new Date('2026-10-02T12:34:56Z'))).toEqual({
      from: '2026-09-25T12:34:00.000Z',
      to: '2026-10-02T12:34:00.000Z',
      step: '1h',
      project_id: 'project-1',
      managed_host_id: 'host-1',
    })
  })

  it('keeps a valid custom absolute window', () => {
    const search = new URLSearchParams('range=custom&from=2026-10-02T10%3A00%3A00Z&to=2026-10-02T12%3A00%3A00Z')
    const query = metricsQueryFromSearch(search)
    expect(query.from).toBe('2026-10-02T10:00:00.000Z')
    expect(query.to).toBe('2026-10-02T12:00:00.000Z')
    expect(query.step).toBe('1m')
  })

  it('recomputes a rolling service window while preserving a custom absolute window', () => {
    const rolling = new URLSearchParams('range=1h&project_id=project-1')
    expect(serviceOverviewQueryFromSearch(rolling, new Date('2026-10-02T12:34:56Z'))).toEqual({
      from: '2026-10-02T11:34:00.000Z',
      to: '2026-10-02T12:34:00.000Z',
      step: '1m',
    })
    expect(serviceOverviewQueryFromSearch(rolling, new Date('2026-10-02T12:36:01Z'))).toEqual({
      from: '2026-10-02T11:36:00.000Z',
      to: '2026-10-02T12:36:00.000Z',
      step: '1m',
    })

    const custom = new URLSearchParams('range=custom&from=2026-10-02T10%3A00%3A00Z&to=2026-10-02T12%3A00%3A00Z')
    expect(serviceOverviewQueryFromSearch(custom, new Date('2026-10-03T12:36:01Z'))).toEqual({
      from: '2026-10-02T10:00:00.000Z',
      to: '2026-10-02T12:00:00.000Z',
      step: '1m',
    })
  })
})
