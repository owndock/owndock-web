import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  queryProductMetrics: vi.fn(),
  getServiceOverview: vi.fn(),
}))

vi.mock('./api', () => api)

import { hostMetricsParameters, monitoringQuery, serviceOverviewQuery } from './queries'

beforeEach(() => {
  api.queryProductMetrics.mockReset().mockResolvedValue({ status: 'no_data' })
  api.getServiceOverview.mockReset().mockResolvedValue({})
})

describe('hostMetricsParameters', () => {
  it('creates a moving bounded one-hour query for one managed host', () => {
    expect(hostMetricsParameters('host-1', new Date('2026-10-02T12:34:56Z'))).toEqual({
      from: '2026-10-02T11:34:00.000Z',
      to: '2026-10-02T12:34:00.000Z',
      step: '1m',
      managed_host_id: 'host-1',
    })
  })

  it('resolves a fresh product-metrics window on every refetch', async () => {
    const initial = { from: '2026-10-02T11:00:00.000Z', to: '2026-10-02T12:00:00.000Z', step: '1m' }
    const refreshed = { from: '2026-10-02T11:01:00.000Z', to: '2026-10-02T12:01:00.000Z', step: '1m' }
    const options = monitoringQuery(initial, true, () => refreshed)
    const queryFn = options.queryFn
    if (!queryFn) throw new Error('monitoring query function is required')

    await queryFn({} as never)

    expect(api.queryProductMetrics).toHaveBeenCalledWith(refreshed)
    expect(options.refetchOnMount).toBe('always')
  })

  it('resolves a fresh service-overview window on every refetch', async () => {
    const initial = { from: '2026-10-02T11:00:00.000Z', to: '2026-10-02T12:00:00.000Z', step: '1m' }
    const refreshed = { from: '2026-10-02T11:01:00.000Z', to: '2026-10-02T12:01:00.000Z', step: '1m' }
    const options = serviceOverviewQuery('project-1', 'application-1', initial, true, () => refreshed)
    const queryFn = options.queryFn
    if (!queryFn) throw new Error('service overview query function is required')

    await queryFn({} as never)

    expect(api.getServiceOverview).toHaveBeenCalledWith('project-1', 'application-1', refreshed)
  })
})
