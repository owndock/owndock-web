import type { MetricSeries, ServiceOverviewMetricSeries } from './api'

type CompatibleMetricSeries = MetricSeries | ServiceOverviewMetricSeries

export function aggregateMetricSeries(series: CompatibleMetricSeries[] | undefined, metric: CompatibleMetricSeries['metric'], mode: 'sum' | 'average'): MetricSeries | undefined {
  const matching = series?.filter((item) => item.metric === metric) ?? []
  const first = matching[0]
  if (!first) return undefined
  const values = new Map<string, { total: number; count: number }>()
  for (const item of matching) {
    for (const point of item.points) {
      const current = values.get(point.timestamp) ?? { total: 0, count: 0 }
      current.total += point.value
      current.count += 1
      values.set(point.timestamp, current)
    }
  }
  return {
    metric: first.metric,
    unit: first.unit,
    points: [...values.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([timestamp, value]) => ({
      timestamp,
      value: mode === 'average' ? value.total / value.count : value.total,
    })),
  }
}

export function latestMetricValue(series: Pick<CompatibleMetricSeries, 'points'> | undefined) {
  return series?.points.at(-1)?.value
}

export function combinedLatestMetricValue(left: Pick<CompatibleMetricSeries, 'points'> | undefined, right: Pick<CompatibleMetricSeries, 'points'> | undefined) {
  const leftValue = latestMetricValue(left)
  const rightValue = latestMetricValue(right)
  return leftValue === undefined && rightValue === undefined ? undefined : (leftValue ?? 0) + (rightValue ?? 0)
}

export function resourceMetricSeries(series: MetricSeries[] | undefined) {
  return {
    cpuSeries: aggregateMetricSeries(series, 'cpu_usage', 'average'),
    memorySeries: aggregateMetricSeries(series, 'memory_usage', 'sum'),
    networkReceiveSeries: aggregateMetricSeries(series, 'network_receive_bytes', 'sum'),
    networkTransmitSeries: aggregateMetricSeries(series, 'network_transmit_bytes', 'sum'),
    diskReadSeries: aggregateMetricSeries(series, 'disk_read_bytes', 'sum'),
    diskWriteSeries: aggregateMetricSeries(series, 'disk_write_bytes', 'sum'),
  }
}

export function formatLatest(series: MetricSeries | undefined, formatter: (value: number) => string) {
  const value = latestMetricValue(series)
  return value === undefined ? '—' : formatter(value)
}

export function formatCombinedLatest(left: MetricSeries | undefined, right: MetricSeries | undefined, formatter: (value: number) => string) {
  const value = combinedLatestMetricValue(left, right)
  return value === undefined ? '—' : formatter(value)
}
