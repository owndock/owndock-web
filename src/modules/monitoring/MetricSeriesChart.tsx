import { Empty } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MetricSeries } from './api'

type Series = Pick<MetricSeries, 'points' | 'unit'>

export function metricAxis(unit: Series['unit'], peak: number, english: boolean) {
  if (unit === 'ratio') return { label: '%', scale: 100 }
  if (unit === 'percent') return { label: '%', scale: 1 }
  if (unit === 'milliseconds') return { label: 'ms', scale: 1 }
  if (unit === 'requests_per_second') return { label: english ? 'req/s' : '请求/秒', scale: 1 }
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  const power = Math.min(units.length - 1, Math.floor(Math.log2(Math.max(1, peak)) / 10))
  return { label: units[power] + (unit === 'bytes_per_second' ? '/s' : ''), scale: 1 / 1024 ** power }
}

export function MetricSeriesChart({ series, empty, step, compact = false }: { step: number | undefined; series: Series | undefined; empty: string; compact?: boolean }) {
  const { i18n } = useTranslation()
  const [cursor, setCursor] = useState<number>()
  const english = i18n.resolvedLanguage === 'en-US'
  const points = (series?.points ?? []).map(p => ({ time: Date.parse(p.timestamp), value: p.value }))
    .filter(p => Number.isFinite(p.time) && Number.isFinite(p.value)).sort((a, b) => a.time - b.time)
  const first = points[0]
  const last = points.at(-1)
  if (!series || !first || !last || first.time === last.time) return compact
    ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} />
    : <Empty description={empty} />

  const duration = last.time - first.time
  const peak = Math.max(...points.map(p => p.value))
  const { label, scale } = metricAxis(series.unit, peak, english)
  const top = peak > 0 ? peak * scale : 1
  const number = new Intl.NumberFormat(english ? 'en-US' : 'zh-CN', { maximumSignificantDigits: 3, notation: top >= 10000 ? 'compact' : 'standard' })
  const ticks = compact ? [0, .5, 1] : [0, .25, .5, .75, 1]
  const segments = chartSegments(points, step)
  const x = (time: number) => 100 * (time - first.time) / duration
  const y = (value: number) => 100 - 100 * value * scale / top
  const selected = cursor === undefined ? undefined : points[cursor]
  const date = new Intl.DateTimeFormat(english ? 'en-US' : 'zh-CN', {
    ...(duration >= 86400000 && { month: '2-digit', day: '2-digit' }),
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    ...(duration < 300000 && { second: '2-digit' }),
  })
  const time = english ? 'Local time' : '本地时间'
  return <div className={`metric-axes${compact ? ' compact' : ''}`} role="group" aria-label={`${label} · ${time} · ${date.format(first.time)} – ${date.format(last.time)}`}>
    <div className="metric-unit">{label}</div>
    <div className="metric-plot" tabIndex={0} role="slider"
      aria-label={english ? 'Sample time' : '采样时间'}
      aria-valuemin={0} aria-valuemax={points.length - 1} aria-valuenow={selected ? cursor : points.length - 1}
      aria-valuetext={date.format((selected ?? last).time) + ' · ' + number.format((selected ?? last).value * scale) + ' ' + label}
      onFocus={() => setCursor(points.length - 1)} onBlur={() => setCursor(undefined)}
      onKeyDown={event => {
        const current = cursor ?? points.length - 1
        const keys: Record<string, number> = { ArrowLeft: current - 1, ArrowDown: current - 1, ArrowRight: current + 1, ArrowUp: current + 1, Home: 0, End: points.length - 1 }
        const index = keys[event.key]
        if (typeof index !== 'number') return
        event.preventDefault()
        setCursor(Math.max(0, Math.min(points.length - 1, index)))
      }}
      onPointerMove={event => {
        const rect = event.currentTarget.getBoundingClientRect()
        const time = first.time + duration * (event.clientX - rect.left) / rect.width
        setCursor(points.reduce((best, p, i) => Math.abs(p.time - time) < Math.abs(points[best]!.time - time) ? i : best, 0))
      }}
      onPointerLeave={event => { if (!event.currentTarget.matches(':focus-visible')) setCursor(undefined) }}>
      {selected && <div className="metric-cursor" style={{ left: x(selected.time) + '%' }}>
        <b style={{ top: y(selected.value) + '%' }} />
        <output style={x(selected.time) > 50 ? { right: 4 } : { left: 4 }}>
          {date.format(selected.time)} · {number.format(selected.value * scale)} {label}
        </output>
      </div>}
      {ticks.map(t => <span key={t} style={{ bottom: t * 100 + '%' }}>{number.format(t * top)}</span>)}
      <svg className={`telemetry-line-chart${compact ? ' compact' : ''}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {ticks.map(t => <line key={t} x1="0" y1={t * 100} x2="100" y2={t * 100} className="chart-grid-line" />)}
        {segments.map((segment, i) => <polyline key={i} points={segment.map(p => x(p.time) + ',' + y(p.value)).join(' ')} className="chart-line primary" />)}
      </svg>
      {segments.map(([p, next], i) => p && !next && <i key={i} className="metric-single" style={{ left: x(p.time)+'%', top: y(p.value)+'%' }} />)}
    </div>
    <div className="metric-times">{ticks.map(t => <span key={t} style={{ left: t * 100 + '%' }}>{date.format(first.time + t * duration)}</span>)}</div>
    <div className="metric-clock">{time}</div>
  </div>
}

export function chartSegments<T extends { time: number }>(samples: T[], stepSeconds: number | undefined) {
  const segments: T[][] = []
  const limit = stepSeconds && stepSeconds > 0 ? stepSeconds * 1500 : Infinity
  for (const point of samples) {
    const current = segments.at(-1)
    const previous = current?.at(-1)
    if (!current || !previous || point.time - previous.time > limit) segments.push([point])
    else current.push(point)
  }
  return segments
}
