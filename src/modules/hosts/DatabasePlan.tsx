import { useState } from 'react'
import { Alert, Button, Form, Input, InputNumber, Modal, Switch } from 'antd'
import { useMutation } from '@tanstack/react-query'
import { Select } from '../../shared/ui/Select'
import { apiClient } from '../../shared/api/client'
import type { components } from '../../shared/api/generated/schema'

type Plan = components['schemas']['DatabasePlan']
type Entry = Plan & { name: string }
export function DatabasePlan({ english, entry, busy, refresh }: {
  english: boolean; entry?: Entry; busy: boolean; refresh: () => void
}) {
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<Entry>()
  const title = entry ? (english ? 'Edit schedule' : '修改计划') : (english ? 'Register database' : '登记数据库')
  const mutation = useMutation({
    mutationFn: async ({name, ...plan}: Entry) => {
      const response = await apiClient.POST('/api/v1/ops-center', { body: { action:'db_plan', name, plan: {...plan,version:entry?.version ?? 0} } })
      if (!response.data?.accepted) throw new Error()
    },
    onSuccess: () => { setOpen(false); refresh() },
  })
  const identifier = [{required:true,pattern:/^[a-zA-Z][a-zA-Z0-9_]{0,62}$/}]
  return <>
    <Button disabled={busy} onClick={() => { mutation.reset(); setOpen(true) }}>{title}</Button>
    <Modal title={title} open={open} destroyOnHidden onCancel={() => setOpen(false)}
      confirmLoading={mutation.isPending} onOk={() => form.submit()} okText={(english ? 'Submit plan' : '提交计划')}>
      <Form form={form} layout="vertical" preserve={false} initialValues={entry ?? {engine:'postgres',user:'backup',hour:4,days:14,scheduled:true}}
        onFinish={values => mutation.mutate(values)}>
        {!entry && <Alert showIcon type="info" title={(english ? 'Only enrolled containers are eligible. Credentials stay in the container.' : '只登记已授权的容器。连接凭据保留在容器内。')}
          description={(english ? 'Set the organization label and net.owndock.database to engine/database/user. MongoDB backs up the entire replica set.' : '容器需带组织标签，并设置 net.owndock.database 为 引擎/库名/用户。MongoDB 备份整个副本集。')} />}
        <Form.Item label={(english ? 'Alias' : '别名')} name="name" rules={[{required:true,pattern:/^[a-z][a-z0-9-]{0,47}$/}]}>
          <Input disabled={!!entry} placeholder="orders-db" />
        </Form.Item>
        <Form.Item label={(english ? 'Engine' : '数据库类型')} name="engine" rules={[{required:true}]}>
          <Select disabled={!!entry} options={[{label:'PostgreSQL',value:'postgres'},{label:'MySQL',value:'mysql'},{label:'MongoDB',value:'mongo'}]} />
        </Form.Item>
        <Form.Item label={(english ? 'Container' : '容器名')} name="container" rules={[{required:true,pattern:/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/}]}><Input disabled={!!entry} /></Form.Item>
        <Form.Item label={(english ? 'Database' : '数据库名')} name="database" rules={identifier}><Input disabled={!!entry} /></Form.Item>
        <Form.Item label={(english ? 'Backup user' : '备份用户')} name="user" rules={identifier}><Input disabled={!!entry} /></Form.Item>
        <Form.Item name="continuous" valuePropName="checked" label={english?'Continuous log archiving':'持续日志归档'}
          extra={english?'Dedicated instances only. Local windows rotate about every five minutes. PostgreSQL requires wal_keep_size ≥ 64 MB.':'仅限独享实例。约每 5 分钟生成一个本地恢复时段。PostgreSQL 需设置 wal_keep_size ≥ 64 MB。'}><Switch /></Form.Item>
        <Form.Item label={(english ? 'Daily backup' : '每日自动备份')} name="scheduled" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item label={(english ? 'Hour (UTC)' : '执行时刻（UTC 整点）')} name="hour" rules={[{required:true,type:'integer',min:0,max:23}]}>
          <Select options={Array.from({length:24},(_,value)=>({value,label:String(value).padStart(2,'0')+':00 UTC'}))} />
        </Form.Item>
        <Form.Item label={(english ? 'New snapshot retention (1–90 days)' : '新快照保留天数（1–90）')} name="days" rules={[{required:true,type:'integer',min:1,max:90}]}><InputNumber min={1} max={90} precision={0} /></Form.Item>
        {mutation.isError && <Alert type="error" title={(english ? 'Refresh and check the configuration.' : '提交失败，请刷新并核对配置。')} />}
      </Form>
    </Modal>
    {mutation.isSuccess && <span>{(english ? 'Submitted. Check Tasks for the result.' : '已提交，请在任务中心查看结果')}</span>}
  </>
}
