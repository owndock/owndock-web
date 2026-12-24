import { Checkbox, Form, Input, InputNumber, Space, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import type { ProjectDeployment } from './api'

type Policy = NonNullable<ProjectDeployment['rollout']>
type Strategy = ProjectDeployment['strategy']

export function strategyLabel(value: Strategy, english: boolean) {
  if (value === 'blue_green') return english ? 'Blue-green' : '蓝绿发布'
  if (value === 'canary') return english ? 'Canary' : '灰度发布'
  return english ? 'Standard' : '常规发布'
}

export function policySummary(strategy: Strategy, p: Policy, english: boolean) {
  const stages = strategy === 'canary' ? (p.steps || '10,50').split(',') : []
  const path = [...stages, '100'].map(x => x + '%').join(' → ')
  const duration = (p.seconds || 4) + (english ? 's per stage' : ' 秒/阶段')
  return [path, duration, p.error_bps && '5xx ≤ ' + p.error_bps / 100 + '%', p.p95_ms && 'P95 ≤ ' + p.p95_ms + ' ms',
    p.watch && (english ? "Continuous monitoring" : "持续监控"), p.minimum && (english ? 'Min requests ' : '最少请求数 ') + p.minimum].filter(Boolean).join(' · ')
}

function PolicyEditor({ value = {}, onChange, strategy, english, canWatch }: {
  value?: Policy; onChange?: (p: Policy) => void; strategy: Strategy; english: boolean; canWatch: boolean
}) {
  const change = (key: keyof Policy, val: string | number | null) => {
    const next = { ...value, [key]: val }
    if (val === null || val === '') delete next[key]
    if (key === 'error_bps' || key === 'p95_ms') {
      if (next.error_bps || next.p95_ms) {
        next.minimum ??= 10
        if (!next.seconds || next.seconds < 45) next.seconds = 60
      } else { delete next.minimum; delete next.watch }
    }
    onChange?.(next)
  }
  return <Space orientation="vertical" style={{ width: '100%', maxWidth: 470 }}>
    {strategy === 'canary' && <label>{english ? 'Canary percentages before 100%' : '灰度比例，最后自动升至 100%'}
      <Input placeholder="10,50" maxLength={14} value={value.steps ?? ''} onChange={e => change('steps', e.target.value.replaceAll('，', ','))} />
    </label>}
    <Space wrap>
      <label>{english ? 'Seconds per stage' : '每阶段观察秒数'}<br />
        <InputNumber value={value.seconds ?? null} placeholder="4" precision={0} min={4} max={180} onChange={v => change('seconds', v)} />
      </label>
      <label>{english ? 'Max 5xx (%)' : '5xx 上限 (%)'}<br />
        <InputNumber value={value.error_bps == null ? null : value.error_bps / 100} precision={2} min={0.01} max={100} onChange={v => change('error_bps', v === null ? null : Math.round(v * 100))} />
      </label>
      <label>{english ? 'Max P95 (ms)' : 'P95 上限 (ms)'}<br />
        <InputNumber value={value.p95_ms ?? null} min={1} max={60000} precision={0} onChange={v => change('p95_ms', v)} />
      </label>
      {!!(value.error_bps || value.p95_ms) && <label>{english ? 'Min requests' : '最少请求数'}<br />
        <InputNumber value={value.minimum ?? null} min={1} max={1000000} precision={0} onChange={v => change('minimum', v)} />
      </label>}
    </Space>
    <Typography.Text strong>{policySummary(strategy, value, english)}</Typography.Text>
    {canWatch && !!(value.error_bps || value.p95_ms) && <Checkbox checked={!!value.watch} onChange={e => onChange?.({ ...value, watch: e.target.checked })}>
      {english ? 'Keep monitoring after deployment. Two consecutive breaches trigger rollback. Production requires approval.' : '发布后持续监控。连续两次同类超限时回滚，生产环境需审批。'}
    </Checkbox>}
    <Typography.Text type="secondary">{english ? 'Requires an existing route. Thresholds apply only to new traffic, excluding probes. Missing samples stop promotion. After deployment, monitoring waits for more data.' : '需要已有路由。只统计新版业务请求，不含探测。发布时样本不足会中止发布，发布后样本不足会继续等待。'}</Typography.Text>
  </Space>
}

export function StrategyField({ english, index, canWatch = false }: { english: boolean; index?: number; canWatch?: boolean }) {
  const form = Form.useFormInstance()
  const path = (key: string) => index === undefined ? [key] : [index, key]
  const absolute = (key: string) => index === undefined ? [key] : ['automatic_deployments', index, key]
  return <div>
    <Form.Item name={path('strategy')} label={english ? 'Deployment strategy' : '发布策略'}>
      <Select allowClear placeholder={strategyLabel(undefined, english)} style={{ minWidth: 180 }}
        onChange={() => form.setFieldValue(absolute('rollout'), undefined)}
        options={(['blue_green', 'canary'] as const).map(value => ({ value, label: strategyLabel(value, english) }))} />
    </Form.Item>
    <Form.Item noStyle shouldUpdate>{() => {
      const strategy = form.getFieldValue(absolute('strategy')) as Strategy
      if (!strategy) return null
      return <Form.Item name={path('rollout')} preserve={false} rules={[{ validator: (_, p: Policy = {}) => {
        const steps = (p.steps || '10,50').split(',').map(Number)
        if (strategy === 'canary' && (steps.length > 5 || steps.join(',') !== (p.steps || '10,50') ||
          steps.some((v, i) => !Number.isInteger(v) || v <= (steps[i - 1] ?? 0) || v >= 100))) {
          return Promise.reject(new Error(english ? 'Enter up to five increasing integers from 1 to 99, separated by commas.' : '请填写 1 到 99 之间的递增整数，用逗号隔开，最多五个。'))
        }
        if ((p.error_bps || p.p95_ms) && (!p.minimum || (p.seconds ?? 0) < 45)) return Promise.reject(new Error(english ? 'Set a request minimum and allow at least 45 seconds per stage.' : '请设置最少请求数，每阶段至少观察 45 秒。'))
        if ((strategy === 'canary' ? steps.length + 1 : 1) * (p.seconds ?? 4) > 360) return Promise.reject(new Error(english ? 'Total observation time must be at most 360 seconds.' : '总观察时间不能超过 360 秒。'))
        return Promise.resolve()
      } }]}>
        <PolicyEditor canWatch={canWatch} strategy={strategy} english={english} />
      </Form.Item>
    }}</Form.Item>
  </div>
}
