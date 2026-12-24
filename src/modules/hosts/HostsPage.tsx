import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, Empty, Form, Input, Modal, Radio, Skeleton, Space, Table, Tag, Typography } from 'antd'
import { ArrowRight, Cable, CirclePlus, HardDrive, RadioTower, Server } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { ApiError } from '../../shared/api/errors'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { enumLabel } from '../../shared/ui/enumLabel'
import { useAuth } from '../identity/AuthContext'
import { createManagedHost, type CreateManagedHostRequest, type ManagedHost } from './api'
import { formatHostDate } from './format'
import { hostKeys, managedHostsQuery } from './queries'

interface HostFormValue {
  name: string
  connection_mode: 'agent' | 'direct'
  direct_ssh_ref?: string
  direct_ssh_address?: string
  direct_ssh_user?: string
  direct_ssh_host_key_sha256?: string
}

const statusColor: Record<ManagedHost['status'], string> = {
  online: 'success', enrolling: 'processing', offline: 'warning', disabled: 'default',
}

export function HostsPage() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const locale = english ? 'en-US' : 'zh-CN'
  const navigate = useNavigate()
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<HostFormValue>()
  const connectionMode = Form.useWatch('connection_mode', form) ?? 'agent'
  const hosts = useQuery(managedHostsQuery())
  const create = useMutation({
    mutationFn: createManagedHost,
    async onSuccess(host) {
      await queryClient.invalidateQueries({ queryKey: hostKeys.all })
      form.resetFields()
      setOpen(false)
      void message.success(english ? 'Host registered' : '主机已注册')
      void navigate(`/managed-hosts/${host.id}`)
    },
  })
  const canCreate = user?.role === 'owner'
  const data = hosts.data ?? []
  const online = data.filter((host) => host.status === 'online').length
  const agent = data.filter((host) => host.connection_mode === 'agent').length
  const capable = data.filter((host) => host.capabilities.includes('docker')).length

  const submit = (value: HostFormValue) => {
    let body: CreateManagedHostRequest
    if (value.connection_mode === 'agent') {
      body = { name: value.name, connection_mode: 'agent' }
    } else {
      body = {
        name: value.name,
        connection_mode: 'direct',
        direct_ssh_ref: value.direct_ssh_ref!,
        direct_ssh_address: value.direct_ssh_address!,
        direct_ssh_user: value.direct_ssh_user!,
        direct_ssh_host_key_sha256: value.direct_ssh_host_key_sha256!,
      }
    }
    create.mutate(body)
  }

  return (
    <div className="page-stack hosts-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">{english ? 'Managed infrastructure' : '受管基础设施'}</p>
          <Typography.Title>{t('nav.hosts')}</Typography.Title>
          <Typography.Paragraph type="secondary">{english ? 'View and manage the hosts that run your applications.' : '查看和管理运行应用的主机。'}</Typography.Paragraph>
        </div>
        {canCreate ? <Button type="primary" icon={<CirclePlus size={16} />} onClick={() => setOpen(true)}>{english ? 'Register host' : '注册主机'}</Button> : null}
      </header>

      <DataSourceNotice kind="live" />

      {hosts.isPending ? (
        <Card><Skeleton active /></Card>
      ) : hosts.isError ? (
        <Card className="empty-card"><Empty description={hosts.error.message}><Button onClick={() => void hosts.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty></Card>
      ) : data.length === 0 ? (
        <Card className="empty-card"><Empty image={<div className="empty-icon"><Server /></div>} description={canCreate ? (english ? 'No hosts yet. Register an Agent or direct host.' : '还没有主机，可注册 Agent 或直连主机。') : (english ? 'No managed hosts are visible.' : '当前没有可查看的主机。')}>{canCreate ? <Button type="primary" onClick={() => setOpen(true)}>{english ? 'Register first host' : '注册第一台主机'}</Button> : null}</Empty></Card>
      ) : (
        <>
          <section className="host-list-stats">
            <HostListStat icon={<Server />} label={english ? 'All hosts' : '全部主机'} value={String(data.length)} note={`${online} ${english ? 'online' : '在线'}`} />
            <HostListStat icon={<RadioTower />} label="Agent" value={String(agent)} note={`${data.length - agent} ${english ? 'direct' : '台直连'}`} />
            <HostListStat icon={<HardDrive />} label="Docker" value={String(capable)} note={english ? 'available' : '可用'} />
          </section>
          <Card className="demo-table-card host-list-card">
            <Table
              rowKey="id"
              dataSource={data}
              pagination={{ pageSize: 20, hideOnSinglePage: true }}
              scroll={{ x: 1060 }}
              onRow={(host) => ({ onClick: () => void navigate(`/managed-hosts/${host.id}`) })}
              columns={[
                { title: english ? 'Host' : '主机', key: 'host', render: (_, host) => <span className="host-name-cell"><Server /><span><strong>{host.name}</strong><small>{host.id}</small></span></span> },
                { title: english ? 'Connection' : '连接模式', dataIndex: 'connection_mode', render: (value: string) => <Tag color="cyan">{enumLabel(value, english)}</Tag> },
                { title: english ? 'Agent / Protocol' : 'Agent / 协议', key: 'agent', render: (_, host) => host.connection_mode === 'agent' ? `${host.agent_version ?? '—'} / ${host.protocol_version ?? '—'}` : '—' },
                { title: english ? 'Capabilities' : '能力', dataIndex: 'capabilities', render: (values: string[]) => values.length ? <span className="capability-tags">{values.map((value) => <Tag key={value}>{value}</Tag>)}</span> : '—' },
                { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: ManagedHost['status']) => <Tag color={statusColor[value]}>{enumLabel(value, english)}</Tag> },
                { title: english ? 'Last seen' : '最后在线', width: 210, dataIndex: 'last_seen_at', render: (value?: string) => formatHostDate(value, locale) },
                { title: '', width: 54, render: () => <ArrowRight size={15} /> },
              ]}
            />
          </Card>
        </>
      )}

      <Modal title={english ? 'Register managed host' : '注册主机'} open={open} footer={null} destroyOnHidden onCancel={() => { setOpen(false); create.reset(); form.resetFields() }}>
        <Form<HostFormValue> form={form} layout="vertical" initialValues={{ connection_mode: 'agent' }} onFinish={submit}>
          {create.error instanceof ApiError ? <Typography.Paragraph type="danger">{create.error.message}{create.error.requestId ? ` · ${english ? 'Request' : '请求'} ${create.error.requestId}` : ''}</Typography.Paragraph> : null}
          <Form.Item name="name" label={english ? 'Host name' : '主机名称'} rules={[{ required: true, min: 2, max: 80 }]}><Input autoFocus placeholder="prod-node-01" /></Form.Item>
          <Form.Item name="connection_mode" label={english ? 'Connection mode' : '连接模式'}><Radio.Group options={[{ label: 'Agent', value: 'agent' }, { label: english ? 'Direct SSH' : 'SSH 直连', value: 'direct' }]} /></Form.Item>
          {connectionMode === 'agent' ? (
            <div className="host-form-note"><Cable /><span><strong>{english ? 'Agent connection' : 'Agent 连接'}</strong><small>{english ? 'Register the host, then create a one-time connection token.' : '注册后，在主机详情页创建一次性接入令牌。'}</small></span></div>
          ) : (
            <>
              <Typography.Paragraph type="secondary">{english ? 'Enter all SSH fields. OwnDock stores only the external secret reference.' : '请填写全部 SSH 信息。OwnDock 只保存外部密钥引用。'}</Typography.Paragraph>
              <Form.Item name="direct_ssh_ref" label={english ? 'Secret reference' : '密钥引用'} rules={[{ required: true, pattern: /^secret:\/\/[a-z0-9][a-z0-9-]{0,62}$/ }]}><Input placeholder="secret://prod-node-key" /></Form.Item>
              <Form.Item name="direct_ssh_address" label={english ? 'Fixed address' : '固定地址'} rules={[{ required: true, min: 3, max: 255 }]}><Input placeholder="host.example.com:22" /></Form.Item>
              <Form.Item name="direct_ssh_user" label={english ? 'SSH user' : 'SSH 用户'} rules={[{ required: true, pattern: /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,31}$/ }]}><Input placeholder="owndock" /></Form.Item>
              <Form.Item name="direct_ssh_host_key_sha256" label={english ? 'Pinned host-key fingerprint' : '固定 Host Key 指纹'} rules={[{ required: true, pattern: /^SHA256:[A-Za-z0-9+/]{43}$/ }]}><Input placeholder="SHA256:…" /></Form.Item>
            </>
          )}
          <Space className="modal-actions"><Button onClick={() => setOpen(false)}>{english ? 'Cancel' : '取消'}</Button><Button type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Register' : '注册'}</Button></Space>
        </Form>
      </Modal>
    </div>
  )
}

function HostListStat({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note: string }) {
  return <div className="host-list-stat"><span>{icon}</span><div><small>{label}</small><strong>{value}</strong><em>{note}</em></div></div>
}
