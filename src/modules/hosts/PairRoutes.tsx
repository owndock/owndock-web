import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, Card, Checkbox, Form, Input, InputNumber, Modal, Space, Table, Tag, Typography } from 'antd'
import { apiClient } from '../../shared/api/client'
import type { components, operations } from '../../shared/api/generated/schema'
import { useSelectedResource } from '../../shared/ui/resourcePages'
import { Select } from '../../shared/ui/Select'

type Catalog = NonNullable<operations['getOpsCenter']['responses'][200]['content']['application/json']['pairs']>
type Item = Catalog['items'][number]
type Rule = components['schemas']['PairRule']

export function PairNames({ row }: { row: Item }) {
  const project = useSelectedResource({ kind: 'projects' }, row.project)
  const app = useSelectedResource({ kind: 'applications', project: row.project }, row.application)
  const env = useSelectedResource({ kind: 'environments', project: row.project, application: row.application }, row.environment)
  return <Space orientation="vertical" size={0}>
    <strong>{app.data && 'name' in app.data ? app.data.name : row.application.slice(0, 8)}</strong>
    <Typography.Text type="secondary">{project.data && 'name' in project.data ? project.data.name : row.project.slice(0, 8)} / {env.data && 'name' in env.data ? env.data.name : row.environment.slice(0, 8)}</Typography.Text>
  </Space>
}

export function PairRoutes({ alternate, catalog, english, refresh, stale }: { alternate:boolean; catalog: Catalog; english: boolean; refresh: () => void; stale: boolean }) {
  const [editing, setEditing] = useState<Item>()
  const [form] = Form.useForm<Rule>()
  const [project, setProject] = useState<string>()
  const [application, setApplication] = useState<string>()
  const enabled = Form.useWatch('enabled', form)
  const save = useMutation({
    mutationFn: async (pair: Rule) => {
      const result = await apiClient.POST('/api/v1/ops-center', { body: { action: 'pair', pair } })
      if (!result.data?.accepted) throw new Error(String(result.response.status))
    },
    onSuccess: () => { setEditing(undefined); refresh() },
  })
  const items = catalog.items.filter(r => (!project || r.project === project) && (!application || r.application === application))
  const ports = [...Array.from({length:64}, (_,i)=>21000+i), 20800, 20803, 20806, 20809].map(value => ({ value, label: String(value), disabled: catalog.items.some(i => i.key !== editing?.key && i.rule?.enabled && i.rule.listen === value) }))
  const title = english ? 'Private load balancing' : '私网负载均衡'
  const edit = (row: Item) => {
    save.reset()
    const free = ports.find(p => !p.disabled)
    form.resetFields()
    setEditing(row)
    form.setFieldsValue(row.rule ?? { enabled: true, port: 8080, ...(free ? { listen: free.value } : {}), health: '/', spare: false })
  }
  const badge = (name: string, ok: boolean) => <Tag color={ok ? 'green' : 'orange'}>{name} · {ok ? (english ? 'Healthy' : '健康') : (english ? 'Unavailable' : '不可用')}</Tag>
  return <Card title={title}>
    <Space orientation="vertical" style={{ width: '100%' }} size="middle">
      <Typography.Text type="secondary">{english ? 'Deploy the same application environment to both hosts first. Traffic shifts automatically when a replica fails.' : '先将同一应用环境部署到两台主机。副本异常时，流量自动切到健康主机。'}</Typography.Text>
      {stale && <Alert type="warning" title={english ? 'Host status is out of date.' : '主机状态已过期，暂时无法修改。'} />}
      <Space wrap>
        <Select<string> allowClear remote={{ kind: 'projects' }} style={{ width: 200 }} placeholder={english ? 'All projects' : '全部项目'} onChange={v => { setProject(v); setApplication(undefined) }} />
        <Select<string> allowClear disabled={!project} remote={{ kind: 'applications', project }} value={application ?? null} style={{ width: 210 }} placeholder={english ? 'All applications' : '全部应用'} onChange={setApplication} />
      </Space>
      <Table<Item> size="small" rowKey="key" dataSource={items} scroll={{ x: 750 }} pagination={{ pageSize: 8, hideOnSinglePage: true }} columns={[
        { title: english ? 'Application' : '应用与环境', render: (_, row) => <PairNames row={row} /> },
        { title: english ? 'Private endpoint' : '私网入口', render: (_, r) => r.rule?.enabled ? <Space orientation="vertical" size={2}><Typography.Text copyable>{'127.0.0.1:' + r.rule.listen}</Typography.Text>
          {alternate && !stale && r.applied===r.rule.version && <span>{english?'Alternate':'备用'} · <Typography.Text copyable>{'127.0.0.1:'+(r.rule.listen+1000)}</Typography.Text></span>}</Space> : '—' },
        { title: english ? 'Replicas' : '副本状态', render: (_, r) => stale ? '—' : r.rule && r.applied !== r.rule.version ? (english ? 'Sync pending' : '等待同步') : r.rule?.enabled ? <Space wrap>{badge(english ? 'Local' : '本机', r.local)}{badge(english ? 'Peer' : '对端', r.peer)}{r.temporary && <Tag color="blue">{english ? 'Spare running' : '临时副本运行中'}</Tag>}</Space> : (english ? 'Disabled' : '未启用') },
        { title: english ? 'Action' : '操作', render: (_, row) => <Button disabled={stale} onClick={() => edit(row)}>{english ? 'Configure' : '配置入口'}</Button> },
      ]} />
    </Space>
    <Modal open={!!editing} title={title} forceRender onCancel={() => setEditing(undefined)} onOk={form.submit} confirmLoading={save.isPending} okButtonProps={{ disabled: stale }}>
      {editing && <PairNames row={editing} />}
      <Form form={form} layout="vertical" onFinish={values => {
        if (editing && !stale) save.mutate({ ...values, key: editing.key, version: editing.rule?.version ?? 0, spare: !!(values.enabled && editing.safe && values.spare) })
      }}>
        <Form.Item name="enabled" valuePropName="checked"><Checkbox>{english ? 'Enable private endpoint' : '启用私网入口'}</Checkbox></Form.Item>
        <Form.Item name="listen" label={english ? 'Listener port' : '入口端口'} rules={[{ required: true }]}><Select showSearch disabled={!!editing?.rule?.enabled} options={ports} /></Form.Item>
        <Form.Item name="port" label={english ? 'Container port' : '容器端口'} rules={[{ required: true }]}><InputNumber min={1} max={65535} precision={0} /></Form.Item>
        <Form.Item name="health" label={english ? 'Health check path' : '健康检查路径'} rules={[{ required: true, pattern: /^\/[a-zA-Z0-9_/.-]{0,120}$/ }]}><Input /></Form.Item>
        <Form.Item name="spare" valuePropName="checked" extra={english ? 'Only for stateless HTTP services that can run concurrently with image defaults. Never enable for databases or exclusive tasks.' : '仅适用于能用镜像默认参数并行运行的无状态 HTTP 服务。数据库和独占任务请勿启用。'}>
          <Checkbox disabled={!enabled || !editing?.safe}>{english ? 'Start a temporary replica on failure' : '故障时自动补充临时副本'}</Checkbox>
        </Form.Item>
        {save.isError && <Alert type="error" title={save.error.message === '409' ? (english ? 'Port in use or configuration changed. Refresh and retry.' : '端口已占用或配置已更新，请刷新后重试。') : (english ? 'Check the configuration and host status.' : '保存失败，请检查配置和主机状态。')} />}
      </Form>
    </Modal>
  </Card>
}
