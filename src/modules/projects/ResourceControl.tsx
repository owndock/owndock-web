import { matchOption } from '../../shared/ui/optionSearch'
import { useMutation, useInfiniteQuery } from '@tanstack/react-query'
import { Alert, AutoComplete, App, Button, Checkbox, Form, Input, Modal, Space, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { useState } from 'react'
import { listTargetResources, changeResource, type ResourceAction, type RuntimeInventoryState, type RuntimeTarget } from './api'

const nameRule = (english: boolean) => ({
  pattern: /^[a-z][a-z0-9-]{0,39}$/,
  message: english ? 'Start with a lowercase letter. Use up to 40 lowercase letters, digits or hyphens.' : '以小写字母开头，仅限小写字母、数字和短横线，最多 40 个字符。',
})

function ResourceName({ id, project, target, kind, english, value, onChange }: {
  id?: string; project: string; target: string; kind: 'volume' | 'network'; english: boolean
  value?: string; onChange?: (value: string) => void
}) {
  const query = useInfiniteQuery({
    queryKey: ['resource-options', project, target, kind], enabled: !!target,
    initialPageParam: '', queryFn: ({ pageParam }) => listTargetResources(project, target, kind, pageParam),
    getNextPageParam: page => page.next_cursor || undefined,
  })
  const names = query.data?.pages.flatMap(page => page.items.map(item => item.name.replace(/^od-[0-9a-f]{24}-/, ''))) ?? []
  return <div>
    <AutoComplete {...(id ? {id} : {})} allowClear value={value ?? ''} onChange={(v: string) => onChange?.(v ?? '')}
      options={names.map(name => ({ value: name }))} placeholder={english ? 'Select or type a name' : '选择或输入名称'}
      showSearch={{ filterOption: matchOption }} />
    {query.hasNextPage && <Button type="link" onClick={() => void query.fetchNextPage()}>{english ? 'Load more' : '加载更多'}</Button>}
    {target && <Button type="link" size="small" loading={query.isFetching} onClick={() => void query.refetch()}>{english ? 'Refresh inventory' : '刷新资源列表'}</Button>}
    {query.error && <Typography.Text type="danger">{query.error.message}</Typography.Text>}
  </div>
}

export function BindingFields({ english, project, index }: { english: boolean; project: string; index?: number }) {
  const form = Form.useFormInstance()
  const target = Form.useWatch((values: { runtime_target_id?: string; automatic_deployments?: {runtime_target_id?: string}[] }) =>
    index === undefined ? values.runtime_target_id : values.automatic_deployments?.[index]?.runtime_target_id, form)
  const prefix = index === undefined ? ['bindings'] : [index, 'bindings']
  return <details className="resource-bindings">
    <summary>{english ? 'Mount volumes or join networks' : '挂载存储卷或加入网络'}</summary>
    <Typography.Paragraph type="secondary">{english ? 'Create resources on the Agent first. Both versions may access the same volume during rollout. Up to 8 volumes and 8 networks.' : '请先在运行目标中创建资源。发布期间新旧版本可能同时访问存储卷。最多 8 个卷和 8 个网络。'}</Typography.Paragraph>
    <div className="control-row">
    <Form.List name={[...prefix, 'volumes']} rules={[{ validator: (_, rows: {volume?: string; path?: string}[] = []) => {
      if (rows.some((row, i) => rows.slice(0, i).some(prev =>
        (row.volume && prev.volume === row.volume) || (row.path && prev.path &&
          ((row.path + '/').startsWith(prev.path + '/') || (prev.path + '/').startsWith(row.path + '/')))))) {
        return Promise.reject(new Error(english ? 'Use different volumes and non-overlapping paths.' : '存储卷不能重复，挂载路径不能相同或互相包含。'))
      }
      return Promise.resolve()
    } }]}>
      {(fields, { add, remove }, { errors }) => <>
        {fields.map(({ key, name }) => <div key={key}>
          <Form.Item name={[name, 'volume']} label={english ? 'Volume name' : '存储卷名称'} rules={[{ required: true }, nameRule(english)]}><ResourceName english={english} project={project} target={target ?? ''} kind="volume" /></Form.Item>
          <Form.Item name={[name, 'path']} label={english ? 'Container path' : '容器内路径'} rules={[{ required: true, pattern: /^\/(data|mnt)(\/[a-zA-Z0-9_-]+)*$/, message: english ? 'Use /data or /mnt and optional subdirectories.' : '请使用 /data 或 /mnt 及其子目录。' }]}><Input placeholder="/data" maxLength={128} /></Form.Item>
          <Form.Item name={[name, 'read_only']} valuePropName="checked"><Checkbox>{english ? 'Read only' : '只读挂载'}</Checkbox></Form.Item>
          <Button type="link" danger onClick={() => remove(name)}>{english ? 'Remove mount' : '移除挂载'}</Button>
        </div>)}
        <Form.ErrorList errors={errors} />
        <Button disabled={!target || fields.length >= 8} onClick={() => add({})}>{english ? 'Add volume' : '添加存储卷'}</Button>
      </>}
    </Form.List>
    <Form.List name={[...prefix, 'networks']} rules={[{ validator: (_, rows: string[] = []) =>
      new Set(rows).size === rows.length ? Promise.resolve() : Promise.reject(new Error(english ? 'Duplicate network.' : '网络不能重复。')) }]}>
      {(fields, { add, remove }, { errors }) => <>
        {fields.map(({ key, name }) => <div key={key}>
          <Form.Item name={name} label={english ? 'Network name' : '网络名称'} rules={[{ required: true }, nameRule(english)]}><ResourceName english={english} project={project} target={target ?? ''} kind="network" /></Form.Item>
          <Button type="link" danger onClick={() => remove(name)}>{english ? 'Remove network' : '移除网络'}</Button>
        </div>)}
        <Form.ErrorList errors={errors} />
        <Button disabled={!target || fields.length >= 8} onClick={() => add('')}>{english ? 'Add network' : '添加网络'}</Button>
      </>}
    </Form.List>
    </div>
  </details>
}

export function ResourceControl({ project, target, targets, container, english }: {
  project: string; target?: RuntimeTarget; targets?: RuntimeTarget[]; container?: RuntimeInventoryState; english: boolean
}) {
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ name: string; action: ResourceAction; target: string }>()
  const action = Form.useWatch('action', form)
  const selected = Form.useWatch('target', form)
  const { message, modal } = App.useApp()
  const actions: Partial<Record<ResourceAction, string>> = container ? {
    network_connect: english ? 'Connect' : '连接网络', network_disconnect: english ? 'Disconnect' : '断开网络',
  } : {
    volume_create: english ? 'Create volume' : '创建存储卷', network_create: english ? 'Create network' : '创建网络',
    volume_delete: english ? 'Delete volume' : '删除存储卷', network_delete: english ? 'Delete network' : '删除网络',
  }
  const operation = useMutation({
    mutationFn: (v: { name: string; action: ResourceAction; target: string }) => changeResource(project, target?.id ?? v.target, v.name, v.action, container?.runtime_id),
    onSuccess: (_, v) => {
      void message.success((english ? 'Completed · ' : '操作成功 · ') + actions[v.action] + ' · ' + v.name)
      setOpen(false)
    },
  })
  const title = container ? (english ? 'Manage network' : '管理网络') : (english ? 'Volumes and networks' : '存储卷与网络')
  return <>
    <Button size={target ? 'small' : 'middle'} onClick={() => { operation.reset(); setOpen(true) }}>{title}</Button>
    <Modal title={title} open={open} onCancel={() => setOpen(false)} footer={null} destroyOnHidden>
      <Form form={form} layout="vertical" clearOnDestroy initialValues={{ action: Object.keys(actions)[0] }} onFinish={v => {
        if (v.action.endsWith('_delete') || v.action === 'network_disconnect') {
          modal.confirm({ title: actions[v.action] + ' · ' + v.name + '?', okButtonProps: { danger: true },
            content: v.action === 'volume_delete' ? (english ? 'All data on this volume will be lost.' : '删除后卷内数据无法恢复。') : (english ? 'This may interrupt connections.' : '此操作可能中断网络连接。'),
            onOk: () => operation.mutate(v) })
        } else operation.mutate(v)
      }}>
        {target ? <Typography.Paragraph>{target.name} {container?.name}</Typography.Paragraph> :
          <Form.Item name="target" label={english ? 'Runtime target' : '运行目标'} rules={[{ required: true }]}><Select remote={{ kind: 'targets', project: project }} eligibility="readyAgent" options={(targets ?? []).filter(t => t.connection_mode === 'agent' && t.status === 'ready').map(t => ({ label: t.name, value: t.id }))} /></Form.Item>}
        <Form.Item name="action" label={english ? 'Action' : '操作'}><Select onChange={() => form.resetFields(['name'])} options={Object.entries(actions).map(([value, label]) => ({ value, label }))} /></Form.Item>
        <Form.Item name="name" label={english ? 'Resource name' : '资源名称'} rules={[{ required: true }, nameRule(english)]}>{action?.endsWith('_create') ? <Input placeholder="app-data" /> : <ResourceName english={english} project={project} target={target?.id ?? selected ?? ''} kind={action === 'volume_delete' ? 'volume' : 'network'} />}</Form.Item>
        <Space orientation="vertical">
          <Typography.Text type="secondary">{container ? (english ? 'Changes apply to this container only.' : '只影响当前容器。下次发布时请在部署表单中指定网络。') : (english ? 'Use this name when deploying. Detach before deleting.' : '部署时填写此名称即可挂载。删除前请先解除占用。')}</Typography.Text>
          {operation.error && <Alert type="error" title={operation.error.message} />}
          <Button type="primary" htmlType="submit" loading={operation.isPending}>{english ? 'Apply' : '执行'}</Button>
        </Space>
      </Form>
    </Modal>
  </>
}
