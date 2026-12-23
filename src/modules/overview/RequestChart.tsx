import { useState } from 'react'
import type { MetricsQueryResult } from '../monitoring/api'
import { aggregateMetricSeries } from '../monitoring/series'

export function RequestChart({ data, english, empty }: { data: MetricsQueryResult | undefined; english: boolean; empty: string }) {
  const [cursor, setCursor] = useState<number>()
  const start = Date.parse(data?.from ?? '')
  const end = Date.parse(data?.to ?? '')
  const interval = (data?.step_seconds ?? 0) * 1000
  const samples = aggregateMetricSeries(data?.series, 'request_rate', 'sum')?.points
    .map(({ timestamp, value }) => ({ time: Date.parse(timestamp), value }))
    .filter(({ time }) => time >= start && time <= end)
    .sort((a, b) => a.time - b.time)
  if (!samples?.length || !(end > start)) return <div className="request-empty">{empty}</div>

  const peak = Math.max(...samples.map(({ value }) => value))
  const max = peak > 0 ? peak * 1.12 : 1
  const points = samples.map(({ time, value }) => ({
    time, value, x: (time - start) / (end - start) * 1000, y: 144 - value / max * 140,
  }))
  const segments: (typeof points)[] = []
  points.forEach((point, i) => {
    const previous = points[i - 1]
    if (!previous || (interval > 0 && point.time - previous.time > interval * 1.5)) segments.push([])
    segments.at(-1)?.push(point)
  })
  const active = cursor === undefined ? undefined : points.reduce((a, b) => Math.abs(a.x - cursor) < Math.abs(b.x - cursor) ? a : b)
  const locale = english ? 'en-US' : 'zh-CN'
  const clock = new Intl.DateTimeFormat(locale, end - start > 86400000 ? { month: 'short', day: 'numeric' } : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 })
  const label = english ? 'Requests per second' : '每秒请求数'
  return <div className="request-chart" role="img" aria-label={english ? `${label}, peak ${number.format(peak)}` : `${label}，峰值 ${number.format(peak)}`}>
    <div className="rate-scale">{[1, .5, 0].map((tick) => <span key={tick}>{number.format(tick * max)}</span>)}</div>
    <div className="rate-plot" onPointerMove={(event) => {
      const bounds = event.currentTarget.getBoundingClientRect()
      setCursor(1000 * (event.clientX - bounds.left) / bounds.width)
    }} onPointerLeave={() => setCursor(undefined)}>
      <svg viewBox="0 0 1000 148" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="rate-fill" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".33"/><stop offset="1" stopColor="currentColor" stopOpacity=".01"/></linearGradient></defs>
        {[4, 39, 74, 109, 144].map(y => <path key={y} d={`M0 ${y}H1000`} stroke="var(--line)" strokeDasharray="5 4" />)}
        {segments.map((segment) => {
          const first = segment[0]!
          const last = segment.at(-1)!
          const path = segment.map(point => `${point.x},${point.y}`).join(' ')
          return <g key={first.time}>
            <polygon points={`${first.x},144 ${path} ${last.x},144`} fill="url(#rate-fill)" />
            <polyline points={path} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke" />
            {segment.length === 1 && <circle cx={first.x} cy={first.y} r="3" fill="currentColor" />}
          </g>
        })}
        {active && <path d={`M${active.x} 0V148`} stroke="currentColor" strokeDasharray="4 3" />}
      </svg>
      {active && <output style={{ left: `${active.x / 10}%`, transform: active.x > 500 ? 'translateX(-100%)' : undefined }}>{new Date(active.time).toLocaleString(locale)} · {number.format(active.value)} req/s</output>}
    </div>
    <div className="rate-time">{[0, .25, .5, .75, 1].map(tick => <span key={tick}>{clock.format(start + (end - start) * tick)}</span>)}</div>
  </div>
}
