import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Alert, Spin } from 'antd'
import { MetricSeriesChart } from '../monitoring/MetricSeriesChart'
import { monitoringQuery } from '../monitoring/queries'
import { metricsQueryFromSearch } from '../monitoring/range'
import { aggregateMetricSeries } from '../monitoring/series'

export function ContainerTrends({ project, target, instance, live, english }: {
  project: string; target: string; instance: string; live: boolean; english: boolean
}) {
  const params = useMemo(() => new URLSearchParams({
    project_id: project, runtime_target_id: target, instance_id: instance, range: '1h',
  }), [project, target, instance])
  const initial = useMemo(() => metricsQueryFromSearch(params), [params])
  const query = useQuery(monitoringQuery(initial, live, () => metricsQueryFromSearch(params)))
  if (query.isPending) return <Spin />
  if (query.isError || query.data.status !== 'available') {
    return <Alert type="info" title={english ? 'No recent metrics available' : '最近一小时没有可用指标'} />
  }
  const series = query.data.series
  return <div className="od-trends">
    {([
      ['cpu_usage','CPU'], ['memory_usage',english ? 'Memory' : '内存'],
      ['network_receive_bytes',english ? 'Received' : '网络接收'],
      ['network_transmit_bytes',english ? 'Sent' : '网络发送'],
    ] as const).map(([key,label]) => <div key={key}>
      <strong>{label}</strong>
      <MetricSeriesChart compact series={aggregateMetricSeries(series,key,key==='cpu_usage'?'average':'sum')}
        step={query.data.step_seconds} empty={english ? 'Too few samples' : '暂无足够样本'} />
    </div>)}
  </div>
}
