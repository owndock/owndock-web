import { Empty } from 'antd'

import type { MetricSeries } from './api'

export function MetricSeriesChart({ series, empty, compact = false }: { series: Pick<MetricSeries, 'points'> | undefined; empty: string; compact?: boolean }) {
  if (!series || series.points.length < 2) return compact
    ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} />
    : <Empty description={empty} />
  const values = series.points.map((point) => point.value)
  const minimum = Math.min(...values)
  const spread = Math.max(Math.max(...values) - minimum, 1)
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${95 - ((value - minimum) / spread) * 85}`).join(' ')
  return <svg className={`telemetry-line-chart${compact ? ' compact' : ''}`} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Metric time series">{[20, 40, 60, 80].map((y) => <line key={y} x1="0" y1={y} x2="100" y2={y} className="chart-grid-line" />)}<polyline points={points} className="chart-line primary" /></svg>
}
