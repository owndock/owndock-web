import { describe, expect, it } from 'vitest'

import { chartSegments, metricAxis } from './MetricSeriesChart'

describe('monitoring axis units', () => {
  it('converts ratios once and keeps CPU percentages and milliseconds unchanged', () => {
    expect(metricAxis('ratio', 0.2, false)).toEqual({ label: '%', scale: 100 })
    expect(metricAxis('percent', 20, false)).toEqual({ label: '%', scale: 1 })
    expect(metricAxis('milliseconds', 250, true)).toEqual({ label: 'ms', scale: 1 })
  })

  it('distinguishes memory, throughput and localized request rates', () => {
    expect(metricAxis('bytes', 2 ** 20, false)).toEqual({ label: 'MiB', scale: 1 / 2 ** 20 })
    expect(metricAxis('bytes_per_second', 1024, false)).toEqual({ label: 'KiB/s', scale: 1 / 1024 })
    expect(metricAxis('bytes_per_second', 0, true).label).toBe('B/s')
    expect(metricAxis('requests_per_second', 1, false).label).toBe('请求/秒')
    expect(metricAxis('requests_per_second', 1, true).label).toBe('req/s')
  })
})

it('keeps missing time buckets visible and tolerates small collection delays', () => {
  const samples = [0, 61000, 180000, 240000].map(time => ({ time }))
  expect(chartSegments(samples, 60)).toEqual([samples.slice(0,2), samples.slice(2)])
  expect(chartSegments(samples, undefined)).toEqual([samples])
})
