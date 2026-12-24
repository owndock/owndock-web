import { useState } from 'react'
import { useSelectedResource } from '../../shared/ui/resourcePages'
import { useAuth } from '../identity/AuthContext'
import { apiClient } from '../../shared/api/client'
import { rankHosts } from './capacity'
import { dualPlatform } from './platforms'
import { BindingFields } from './ResourceControl'
import { StrategyField } from './StrategyField'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Checkbox, Divider, Form, Input, InputNumber, Space, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { useTranslation } from 'react-i18next'
import { environmentsQuery, targetsQuery } from './queries'
import type { BuildForm } from './delivery'

const spec = 'release_runtime_spec'
const required = [{ required: true }]
const mib = 1024 ** 2
function PairPicker({ project, application, english }: { project: string, application: string, english: boolean }) {
  const form = Form.useFormInstance<BuildForm>()
  const [environment, setEnvironment] = useState('')
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const source = { kind: 'targets', project } as const
  const a = useSelectedResource(source, first)
  const b = useSelectedResource(source, second)
  const hosts = [a, b].map(({ data: target, isSuccess }) =>
    isSuccess && target && 'connection_mode' in target && target.connection_mode === 'agent' &&
      target.status === 'ready' ? target.managed_host_id : undefined)
  const duplicate = !!hosts[0] && hosts[0] === hosts[1]
  const failed = [a, b].some((query, i) => query.isError || (query.isSuccess && !hosts[i]))
  return <Form.Item label={english ? 'Two-node deployment' : '双节点部署'}
    extra={english ? 'Choose two different hosts in rollout order. Keep the current build platform if both support it.' : '按发布顺序选择两台不同的主机。两台主机架构相同时可保留对应的单架构构建。'}>
    <Space wrap>
      <Select<string> remote={{ kind: 'environments', project, application }} eligibility="development"
        style={{ width: 180 }} placeholder={english ? 'Development environment' : '选择开发环境'}
        value={environment || null} onChange={setEnvironment} />
      {[first, second].map((id, index) =>
        <Select<string> key={index} remote={source} eligibility="readyAgent" style={{ width: 180 }}
          placeholder={english ? 'Host ' + (index + 1) : '第 ' + (index + 1) + ' 台主机'}
          value={id || null} onChange={index ? setSecond : setFirst} />)}
      <Button disabled={!environment || !hosts.every(Boolean) || duplicate || failed}
        onClick={() => form.setFieldValue('automatic_deployments', [first, second].map(runtime_target_id => ({
          environment_id: environment, runtime_target_id,
        })))}>
        {english ? 'Add both targets' : '添加双节点'}
      </Button>
    </Space>
    {duplicate && <Alert type="warning" title={english ? 'Choose different hosts.' : '请选择两台不同的主机。'} />}
    {failed && <Alert type="error" title={english ? 'Could not verify the targets. Check their connections.' : '无法确认主机状态，请检查连接。'} />}
  </Form.Item>
}

export function DeliveryFields({ applicationId, projectId, canMaintain, open }: { applicationId: string, projectId: string, canMaintain: boolean, open: boolean }) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const form = Form.useFormInstance<BuildForm>()
  const autoRelease = Form.useWatch('auto_create_release', form)
  const check = Form.useWatch('checkHealth', form)
  const environments = useQuery({ ...environmentsQuery(projectId, applicationId), enabled: open && canMaintain && !!autoRelease })
  const targets = useQuery({ ...targetsQuery(projectId), enabled: open && canMaintain && !!autoRelease })
  const dev = environments.data?.filter((e) => e.application_id === applicationId && e.stage === 'development') ?? []
  const ready = targets.data?.filter((t) => t.status === 'ready') ?? []
  const agents = ready.filter(t => t.connection_mode === 'agent' && t.managed_host_id)
  const hosts = agents.filter((t, i) => agents.findIndex(a => a.managed_host_id === t.managed_host_id) === i).slice(0, 8)
  const { user } = useAuth()
  const resources = Form.useWatch((values: BuildForm) => values.release_runtime_spec?.resources, form)
  const capacity = useQuery({
    queryKey: ['ops-center', user?.id],
    enabled: open && user?.role === 'owner' && canMaintain && !!autoRelease && dev.length > 0 && agents.length > 0,
    refetchInterval: 10000,
    retry: false,
    queryFn: async () => {
      const { data } = await apiClient.GET('/api/v1/ops-center')
      if (!data) throw new Error()
      return data
    },
  })
  const ranked = rankHosts(agents, capacity.isSuccess && user?.role === 'owner' ? capacity.data.capacity : undefined, resources)
  const duplicate = english ? 'Remove duplicate entries.' : '请删除重复的配置。'
  return <>
    <Divider>{english ? 'Container settings' : '容器设置'}</Divider>
    <Space wrap align="start">
      <Form.Item name={[spec, 'resources', 'cpu_milli']} label={english ? 'CPU (m)' : 'CPU（毫核）'} rules={required}>
        <InputNumber min={10} max={64000} precision={0} />
      </Form.Item>
      <Form.Item name={[spec, 'resources', 'memory_bytes']} label={english ? 'Memory (MiB)' : '内存（MiB）'} rules={required}
        getValueProps={(bytes?: number) => ({ value: bytes ? bytes / mib : null })}
        normalize={(value: number | null) => value == null ? null : Math.round(value * mib)}>
        <InputNumber min={16} max={1048576} />
      </Form.Item>
    </Space>
    <Form.List name={[spec, 'ports']} rules={[{ validator: (_, ports: Record<string, unknown>[] = []) => {
      for (const key of ['name', 'container_port']) {
        if (new Set(ports.map((port) => port[key])).size !== ports.length) return Promise.reject(new Error(duplicate))
      }
      return Promise.resolve()
    } }]}>
      {(fields, { add, remove }, { errors }) => <>
        {fields.map(({ key, name }) => <Space key={key} align="baseline" wrap>
          <Form.Item name={[name, 'name']} label={english ? 'Port name' : '端口名称'} rules={[{ required: true, pattern: /^[a-z][a-z0-9-]{0,30}$/ }]}><Input placeholder="http" /></Form.Item>
          <Form.Item name={[name, 'container_port']} label={english ? 'Container port' : '容器端口'} rules={required}><InputNumber min={1} max={65535} precision={0} /></Form.Item>
          <Form.Item name={[name, 'protocol']} label={english ? 'Protocol' : '协议'} rules={required}><Select options={[{ value: 'tcp' }, { value: 'udp' }]} /></Form.Item>
          <Button type="link" danger onClick={() => remove(name)}>{english ? 'Remove' : '移除'}</Button>
        </Space>)}
        <Form.ErrorList errors={errors} />
        <Button disabled={fields.length >= 16} onClick={() => add({ protocol: 'tcp', ...(fields.length ? {} : { name: 'http', container_port: 8080 }) })}>{english ? 'Add port' : '添加端口'}</Button>
        <Typography.Paragraph type="secondary">{english ? 'Use the TCP port name when adding a domain.' : '配置域名时，请选择这里的 TCP 端口名称。'}</Typography.Paragraph>
      </>}
    </Form.List>
    <Form.Item name={[spec, 'environment_keys']} label={english ? 'Environment variable names' : '环境变量名'} rules={[{ type: 'array', max: 100, defaultField: { type: 'string', pattern: /^[A-Za-z_][A-Za-z0-9_]*$/ } }]}>
      <Select mode="tags" tokenSeparators={[',']} placeholder={english ? 'Values come from the environment' : '只填名称，值从部署环境读取'} />
    </Form.Item>
    <Form.Item name="checkHealth" valuePropName="checked"><Checkbox>{english ? 'Check container health' : '启用容器健康检查'}</Checkbox></Form.Item>
    {check && <>
      <Form.Item name={[spec, 'health_check', 'command']} label={english ? 'Executable and arguments, one per line' : '首行填程序路径，每个参数单独一行'}
        getValueProps={(args?: string[]) => ({ value: args?.join('\n') })}
        normalize={(s: string) => s.split('\n')} rules={[{ validator: (_, args: string[] = []) => {
          if (!args.length || args.length > 32 || args.some((s) => !s.trim() || s.length > 1024)) return Promise.reject(new Error(english ? 'Enter 1–32 non-empty lines.' : '请填写 1 到 32 行，不能有空行。'))
          return Promise.resolve()
        } }]}>
        <Input.TextArea rows={3} placeholder={'/srv\ncheck'} />
      </Form.Item>
      <Space wrap align="start">
        {([['interval_seconds', english ? 'Interval (s)' : '间隔（秒）', 1, 300], ['timeout_seconds', english ? 'Timeout (s)' : '超时（秒）', 1, 60], ['retries', english ? 'Retries' : '重试次数', 1, 10], ['start_period_seconds', english ? 'Start period (s)' : '启动宽限（秒）', 0, 600]] as const).map(([key, label, min, max]) =>
          <Form.Item key={key} name={[spec, 'health_check', key]} label={label} rules={required}><InputNumber min={min} max={max} precision={0} /></Form.Item>)}
      </Space>
    </>}
    {canMaintain && autoRelease && <>
      <Divider>{english ? 'Automatic deployment' : '自动部署'}</Divider>
      <Typography.Paragraph>{english ? 'Development only. Targets in the same environment update in order. A failure stops the rollout and requests rollback where a previous release exists.' : '仅自动部署到开发环境。同一环境按列表顺序逐台发布。失败后停止后续发布，已更新的主机如有上一版本会自动申请回滚。'}</Typography.Paragraph>
      {(environments.error || targets.error) && <Alert type="error" title={environments.error?.message ?? targets.error?.message} />}
      {environments.isSuccess && targets.isSuccess && (!dev.length || !ready.length) && <Alert type="info" title={english ? 'Create a development environment and check the target connection first.' : '请先创建开发环境，并检查部署目标的连接。'} />}
      <Form.List name="automatic_deployments" rules={[{ validator: (_, rules: NonNullable<BuildForm['automatic_deployments']> = []) => {
        if (new Set(rules.map((r) => [r.environment_id, r.runtime_target_id].join('/'))).size !== rules.length) return Promise.reject(new Error(duplicate))
        return Promise.resolve()
      } }]}>
        {(fields, { add, remove, move }, { errors }) => <>
          {!fields.length && applicationId && <PairPicker key={projectId + applicationId} project={projectId} application={applicationId} english={english} />}
          {!fields.length && dev.length > 0 && capacity.data?.capacity && user?.role === 'owner' && <Form.Item
            label={english ? 'Schedule by available resources' : '按可用资源调度'}
            extra={english ? 'One target per host. Requires free CPU, memory and 512 MiB of disk. Review before saving.' : '每台主机选一个目标。按可用 CPU、内存和至少 512 MiB 剩余磁盘筛选，保存前可调整。'}>
            <Select remote={{ kind: 'environments', project: projectId, application: applicationId }} eligibility="development" value={undefined} disabled={!ranked.length} placeholder={english ? ranked.length + ' suitable hosts' : '符合条件的主机共 ' + ranked.length + ' 台'}
              options={dev.map(e => ({ value: e.id, label: e.name }))}
              onChange={environment_id => {
                if (Date.now() - capacity.dataUpdatedAt > 30000) { void capacity.refetch(); return }
                form.setFieldValue('target_platform', dualPlatform)
                form.setFieldValue('automatic_deployments', ranked.map(t => ({ environment_id, runtime_target_id: t.id })))
              }} />
          </Form.Item>}
          {!fields.length && dev.length > 0 && hosts.length > 1 && <Form.Item
            label={english ? 'Deploy across hosts' : '跨主机部署'}
            extra={english ? 'Adds one target per host (up to 8) and selects AMD64 + ARM64. Check your Dockerfile supports both platforms.' : '每台主机选一个目标，最多 8 台。自动选择双架构，请确认 Dockerfile 支持 AMD64 和 ARM64。'}>
            <Select remote={{ kind: 'environments', project: projectId, application: applicationId }} eligibility="development" value={undefined} placeholder={english ? 'Choose a development environment' : '选择开发环境，生成部署列表'}
              options={dev.map(e => ({ value: e.id, label: e.name }))}
              onChange={environment_id => {
                form.setFieldValue('target_platform', dualPlatform)
                form.setFieldValue('automatic_deployments', hosts.map(t => ({ environment_id, runtime_target_id: t.id })))
              }} />
          </Form.Item>}
          {fields.map(({ key, name }) => <Space key={key} align="baseline" wrap>
            <Form.Item name={[name, 'environment_id']} label={english ? 'Development environment' : '开发环境'} rules={required}>
              <Select remote={{ kind: 'environments', project: projectId, application: applicationId }} eligibility="development" style={{ width: 200 }} options={dev.map((e) => ({ value: e.id, label: e.name }))} />
            </Form.Item>
            <Form.Item name={[name, 'runtime_target_id']} label={english ? 'Deployment target' : '部署目标'} rules={required}>
              <Select remote={{ kind: 'targets', project: projectId }} onChange={() => form.setFieldValue(['automatic_deployments', name, 'bindings'], undefined)} style={{ width: 200 }} options={(targets.data ?? []).map((t) => ({ value: t.id, label: t.name, disabled: t.status !== 'ready' }))} />
            </Form.Item>
            <BindingFields project={projectId} english={english} index={name} />
            <StrategyField canWatch={canMaintain} english={english} index={name} />
            {fields.length > 1 && <Space size="small">
              <Typography.Text>{english ? 'Step ' + (name + 1) : '第 ' + (name + 1) + ' 步'}</Typography.Text>
              <Button size="small" disabled={name === 0} onClick={() => move(name, name - 1)}>{english ? 'Move earlier' : '提前部署'}</Button>
              <Button size="small" disabled={name === fields.length - 1} onClick={() => move(name, name + 1)}>{english ? 'Move later' : '延后部署'}</Button>
            </Space>}
            <Button type="link" danger onClick={() => remove(name)}>{english ? 'Remove' : '移除'}</Button>
          </Space>)}
          <Form.ErrorList errors={errors} />
          <Button disabled={fields.length >= 8 || !dev.length || !ready.length} onClick={() => add({})}>{english ? 'Add deployment target' : '添加部署目标'}</Button>
        </>}
      </Form.List>
    </>}
  </>
}
