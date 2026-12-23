import { describe, expect, it } from 'vitest'

import { aggregateMetricSeries, combinedLatestMetricValue, resourceMetricSeries, formatLatest, formatCombinedLatest } from './series'
import type { MetricSeries } from './api'

describe('aggregateMetricSeries', () => {
  const series: MetricSeries[] = [
    { metric: 'cpu_usage', unit: 'percent', instance_id: 'one', points: [{ timestamp: '2026-10-02T12:00:00Z', value: 20 }, { timestamp: '2026-10-02T12:01:00Z', value: 30 }] },
    { metric: 'cpu_usage', unit: 'percent', instance_id: 'two', points: [{ timestamp: '2026-10-02T12:00:00Z', value: 40 }, { timestamp: '2026-10-02T12:01:00Z', value: 50 }] },
  ]

  it('averages instance values and removes instance scope', () => {
    expect(aggregateMetricSeries(series, 'cpu_usage', 'average')).toEqual({
      metric: 'cpu_usage',
      unit: 'percent',
      points: [{ timestamp: '2026-10-02T12:00:00Z', value: 30 }, { timestamp: '2026-10-02T12:01:00Z', value: 40 }],
    })
  })

  it('shares resource aggregation and distinguishes missing samples from zero', () => {
    const metrics = resourceMetricSeries([...series, { ...series[0]!, metric: 'network_receive_bytes', points: [{ timestamp: '2026-10-02T12:01:00Z', value: 0 }] }])
    expect(formatLatest(metrics.cpuSeries, String)).toBe('40')
    expect(formatLatest(metrics.memorySeries, String)).toBe('—')
    expect(formatCombinedLatest(metrics.networkReceiveSeries, metrics.networkTransmitSeries, String)).toBe('0')
    expect(formatCombinedLatest(metrics.diskReadSeries, metrics.diskWriteSeries, String)).toBe('—')
  })

  it('returns no synthetic series for a missing metric', () => {
    expect(aggregateMetricSeries(series, 'memory_usage', 'sum')).toBeUndefined()
    expect(combinedLatestMetricValue(undefined, undefined)).toBeUndefined()
  })
})
