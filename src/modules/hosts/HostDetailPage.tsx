import { PanelTitle } from '../../shared/ui/PanelTitle'
import { EnrollmentGuide } from './EnrollmentGuide'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Descriptions, Empty, Input, Modal, Space, Skeleton, Table, Tag, Typography } from 'antd'
import { ArrowLeft, Box, Cable, CircleCheck, Container, HardDrive, KeyRound, Network, Power, RadioTower, Server, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'

import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { booleanLabel, enumLabel } from '../../shared/ui/enumLabel'
import { actorLabel } from '../governance/actorLabel'
import { usersQuery } from '../governance/queries'
import { useAuth } from '../identity/AuthContext'
import { formatBytes } from '../monitoring/format'
import { MetricSeriesChart } from '../monitoring/MetricSeriesChart'
import { hostMetricsQuery } from '../monitoring/queries'
import { resourceMetricSeries, formatCombinedLatest, formatLatest } from '../monitoring/series'
import type { MetricSeries } from '../monitoring/api'
import { createAgentEnrollment, disableManagedHost, type AgentEnrollmentCredential, type ManagedHost, type RuntimeInventoryState } from './api'
import { countInventory, formatHostDate, inventoryConnections, inventoryDetail, matchesInventory } from './format'
import { hostInventoryQuery, hostKeys, managedHostQuery } from './queries'

const statusColor: Record<ManagedHost['status'], string> = {
  online: 'success', enrolling: 'processing', offline: 'warning', disabled: 'default',
}

export function HostDetailPage() {
  const { managedHostId = '' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const locale = english ? 'en-US' : 'zh-CN'
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const [credential, setCredential] = useState<AgentEnrollmentCredential | null>(null)
  const [resourceSearch, setResourceSearch] = useState('')
  const canManage = user?.role === 'owner'
  const canInspect = user?.role === 'owner' || user?.role === 'maintainer'
  const hostQuery = useQuery(managedHostQuery(managedHostId))
  const organizationUsers = useQuery({ ...usersQuery(), enabled: user?.role === 'owner' })
  const inventoryQuery = useInfiniteQuery(hostInventoryQuery(managedHostId, canInspect))
  const metricsQuery = useQuery(hostMetricsQuery(managedHostId, canInspect))
  const disable = useMutation({
    mutationFn: () => disableManagedHost(managedHostId),
    async onSuccess(host) {
      queryClient.setQueryData(hostKeys.detail(managedHostId), host)
      await queryClient.invalidateQueries({ queryKey: hostKeys.all })
      void message.success(english ? 'Host disabled and active Agent identity revoked' : '主机已禁用，活动 Agent 身份已撤销')
    },
    onError(error) { void message.error(error.message) },
  })
  const enrollment = useMutation({
    mutationFn: () => createAgentEnrollment(managedHostId),
    onSuccess(value) { setCredential(value) },
    onError(error) { void message.error(error.message) },
  })
  const clearCredential = () => {
    setCredential(null)
    enrollment.reset()
  }

  if (hostQuery.isPending) return <div className="page-stack"><Card><Skeleton active /></Card></div>
  if (hostQuery.isError) {
    return <div className="page-stack"><Button className="host-back" type="text" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/managed-hosts')}>{english ? 'Back to hosts' : '返回主机'}</Button><Card className="empty-card"><Empty description={hostQuery.error.message}><Button onClick={() => void hostQuery.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty></Card></div>
  }

  const host = hostQuery.data
  const inventory = inventoryQuery.data?.pages.flatMap((page) => page.items) ?? []
  const counts = countInventory(inventory)
  const searchLabel = english ? 'Search loaded resources by name, volume, network or IP' : '搜索已加载的资源名称、存储卷、网络或 IP'
  const unhealthy = host.status === 'offline' || host.status === 'disabled'
  const address = host.connection_mode === 'direct' ? host.direct_ssh_address : host.agent_instance_id
  const { cpuSeries, memorySeries, networkReceiveSeries, networkTransmitSeries, diskReadSeries, diskWriteSeries } = resourceMetricSeries(metricsQuery.data?.series)

  const confirmDisable = () => {
    modal.confirm({
      title: english ? `Disable ${host.name}?` : `禁用 ${host.name}？`,
      content: english ? 'This revokes the active Agent identity and expires unused enrollment credentials.' : '此操作会撤销活动 Agent 身份，并使尚未使用的 Enrollment Token 过期。',
      okText: english ? 'Disable host' : '禁用主机', cancelText: english ? 'Cancel' : '取消', okButtonProps: { danger: true },
      onOk: () => disable.mutateAsync(),
    })
  }

  return (
    <div className="page-stack host-detail-page">
      <Button className="host-back" type="text" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/managed-hosts')}>{english ? 'Back to hosts' : '返回主机'}</Button>
      <DataSourceNotice kind="live" compact />

      <section className={`host-hero ${unhealthy ? 'offline' : ''}`}>
        <div className="host-radar" aria-hidden="true"><i /><i /><span><Server /></span></div>
        <div className="host-hero-copy">
          <div className="host-kicker"><span className="status-dot" /> {english ? 'MANAGED HOST' : '受管主机'} / {enumLabel(host.status, english)}</div>
          <div className="host-title-row"><Typography.Title>{host.name}</Typography.Title><Tag color={statusColor[host.status]}>{enumLabel(host.status, english)}</Tag></div>
          <Typography.Paragraph>{english ? 'This host runs applications managed by OwnDock.' : '这台主机用于运行 OwnDock 管理的应用。'}</Typography.Paragraph>
          <div className="host-hero-meta"><span><Cable />{address ?? (english ? 'No endpoint reported' : '未上报端点')}</span><span><CircleCheck />{host.last_seen_at ? `${english ? 'Last seen' : '最后在线'} ${formatHostDate(host.last_seen_at, locale)}` : (english ? 'No heartbeat reported' : '尚未上报心跳')}</span></div>
        </div>
        {canManage && host.status !== 'disabled' ? <div className="host-actions">
          {host.connection_mode === 'agent' ? <Button ghost icon={<KeyRound size={15} />} loading={enrollment.isPending} onClick={() => enrollment.mutate()}>{english ? 'Create connection token' : '创建接入令牌'}</Button> : null}
          <Button danger ghost icon={<Power size={15} />} loading={disable.isPending} onClick={confirmDisable}>{english ? 'Disable host' : '禁用主机'}</Button>
        </div> : null}
      </section>

      <section className="host-stat-grid">
        <HostStat icon={<Cable />} label={english ? 'CONNECTION' : '连接方式'} value={enumLabel(host.connection_mode, english)} note={host.connection_mode === 'agent' ? `${host.agent_version ?? '—'} / ${host.protocol_version ?? '—'}` : (host.direct_ssh_user ?? '—')} />
        <HostStat icon={<CircleCheck />} label={english ? 'LAST SEEN' : '最后在线'} value={host.last_seen_at ? formatHostDate(host.last_seen_at, locale) : '—'} note={host.last_seen_at ? (english ? 'Heartbeat received' : '已收到心跳') : (english ? 'Not reported' : '未上报')} danger={unhealthy} />
        <HostStat icon={<KeyRound />} label={english ? 'CERTIFICATE' : '证书'} value={formatHostDate(host.agent_certificate_expires_at, locale)} note={host.connection_mode === 'agent' ? (english ? 'Expiry' : '到期时间') : (english ? 'Not applicable' : '不适用')} />
        <HostStat icon={<RadioTower />} label={english ? 'CAPABILITIES' : '可用能力'} value={String(host.capabilities.length)} note={host.capabilities.join(' · ') || (english ? 'None reported' : '未上报')} />
      </section>

      <div className="host-content-grid">
        <div className="host-main-column">
          <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Trust boundary' : '信任边界'} title={english ? 'Connection & identity' : '连接与身份'} />}>
            <Descriptions className="host-descriptions" column={{ xs: 1, md: 2 }} colon={false}>
              <Descriptions.Item label="Host ID"><Typography.Text copyable code>{host.id}</Typography.Text></Descriptions.Item>
              <Descriptions.Item label={english ? 'Connection mode' : '连接模式'}><Tag color="cyan">{enumLabel(host.connection_mode, english)}</Tag></Descriptions.Item>
              <Descriptions.Item label={english ? 'Agent identity' : 'Agent 身份'}><Typography.Text code>{host.agent_identity_id ?? '—'}</Typography.Text></Descriptions.Item>
              <Descriptions.Item label={english ? 'Agent instance' : 'Agent 实例'}><Typography.Text code>{host.agent_instance_id ?? '—'}</Typography.Text></Descriptions.Item>
              <Descriptions.Item label={english ? 'Direct SSH reference' : 'SSH 秘密引用'}><Typography.Text code>{host.direct_ssh_ref ?? '—'}</Typography.Text></Descriptions.Item>
              <Descriptions.Item label={english ? 'Pinned host key' : '固定 Host Key'}><Typography.Text code>{host.direct_ssh_host_key_sha256 ?? '—'}</Typography.Text></Descriptions.Item>
              <Descriptions.Item label={english ? 'Created' : '创建时间'}>{formatHostDate(host.created_at, locale)}</Descriptions.Item>
              <Descriptions.Item label={english ? 'Created by' : '创建者'}><Typography.Text>{actorLabel(host.created_by, organizationUsers.data, user, english)}</Typography.Text></Descriptions.Item>
            </Descriptions>
            <div className="trust-note"><ShieldCheck /><span><strong>{english ? 'Sensitive data stays hidden' : '敏感数据不会显示'}</strong><small>{english ? 'Private keys, environment values, and registry credentials are never returned.' : '页面不会返回私钥、环境变量值或镜像仓库凭据。'}</small></span></div>
          </Card>

          <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Runtime inventory' : '运行资源清单'} title={english ? 'Runtime resources' : '运行资源'} />} extra={canInspect && !inventoryQuery.isError ? <span className="refresh-note"><span />API</span> : null}>
            {!canInspect ? <Alert type="info" showIcon title={english ? 'Owner or Maintainer access required' : '需要 Owner 或 Maintainer 权限'} description={english ? 'Runtime inventory is more sensitive than host metadata and does not grant terminal access.' : '运行时资产比主机元数据更敏感，且读取资产不会授予终端权限。'} /> : inventoryQuery.isPending ? <Skeleton active /> : inventoryQuery.isError ? <Empty description={inventoryQuery.error.message}><Button onClick={() => void inventoryQuery.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty> : (
              <>
                <div className="runtime-summary">
                  <RuntimeCount icon={<Container />} value={String(counts.container)} label={english ? 'Containers' : '容器'} />
                  <RuntimeCount icon={<Box />} value={String(counts.image)} label={english ? 'Images' : '镜像'} />
                  <RuntimeCount icon={<Network />} value={String(counts.network)} label={english ? 'Networks' : '网络'} />
                  <RuntimeCount icon={<HardDrive />} value={String(counts.volume)} label={english ? 'Volumes' : '存储卷'} />
                </div>
                <Input allowClear aria-label={searchLabel} placeholder={searchLabel} style={{ maxWidth: 480, marginBottom: 12 }}
                  value={resourceSearch} onChange={event => setResourceSearch(event.target.value)} />
                <Table<RuntimeInventoryState> rowKey="observation_id" dataSource={inventory.filter(item => matchesInventory(item, resourceSearch, english))}
                  expandable={{
                    rowExpandable: item => inventoryConnections(item, english).length > 0,
                    expandedRowRender: item => <Space orientation="vertical">
                      <Typography.Text strong>{english ? 'Mounts and networks' : '挂载与网络'}</Typography.Text>
                      {inventoryConnections(item, english).map((line, index) => <Typography.Text key={index} code>{line}</Typography.Text>)}
                    </Space>,
                  }} pagination={{ pageSize: 20, hideOnSinglePage: true }} size="small" scroll={{ x: 790 }} locale={{ emptyText: english ? 'No matching resources loaded' : '已加载的资源中没有匹配项' }} columns={[
                  { title: english ? 'Runtime object' : '运行对象', dataIndex: 'name', render: (name, item) => <>{name} {item.presence === 'absent' && <Tag>{english ? 'Removed' : '已移除'}</Tag>}</> },
                  { title: english ? 'Kind' : '类型', dataIndex: 'kind',
                    filters: Object.keys(counts).map(value => ({ value, text: enumLabel(value, english) })),
                    onFilter: (kind, item) => item.kind === kind, render: (value: string) => <Tag>{enumLabel(value, english)}</Tag> },
                  { title: english ? 'Summary' : '摘要', key: 'detail', render: (_, item) => <Typography.Text className="inventory-detail">{inventoryDetail(item, english)}</Typography.Text> },
                  { title: english ? 'Managed' : '受管', dataIndex: 'managed', render: (value: boolean) => <Tag color={value ? 'success' : 'default'}>{booleanLabel(value, english)}</Tag> },
                  { title: english ? 'Runtime target' : '运行目标', dataIndex: 'runtime_target_name', render: (value?: string) => value ?? (english ? 'Target information unavailable' : '运行目标信息不可用') },
                  { title: english ? 'Observed' : '观测时间', dataIndex: 'observed_at', render: (value: string) => formatHostDate(value, locale) },
                ]} />
                {inventoryQuery.hasNextPage ? <Button className="inventory-load-more" loading={inventoryQuery.isFetchingNextPage} onClick={() => void inventoryQuery.fetchNextPage()}>{english ? 'Load more inventory' : '加载更多资产'}</Button> : null}
              </>
            )}
          </Card>
        </div>

        <aside className="host-side-column">
          <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Telemetry' : '遥测数据'} title={english ? 'Resource metrics' : '资源指标'} />}>
            {!canInspect ? <DataSourceNotice kind="unavailable">{english ? 'Owner or Maintainer access is required for host-scoped telemetry.' : '主机范围遥测需要 Owner 或 Maintainer 权限。'}</DataSourceNotice>
              : metricsQuery.isPending ? <DataSourceNotice kind="unavailable">{english ? 'Querying authorized container telemetry…' : '正在加载容器指标…'}</DataSourceNotice>
                : metricsQuery.isError ? <DataSourceNotice kind="unavailable" detail={metricsQuery.error.message}>{english ? 'Host telemetry request failed.' : '主机遥测查询失败。'}</DataSourceNotice>
                  : metricsQuery.data.status === 'unavailable' ? <DataSourceNotice kind="unavailable">{english ? 'The telemetry provider is not configured for this installation.' : '暂时无法查询监控数据。'}</DataSourceNotice>
                    : metricsQuery.data.status === 'no_data' ? <DataSourceNotice kind="live">{english ? 'No managed-container samples were reported for this host in the last hour.' : '该主机最近一小时没有上报受管容器样本。'}</DataSourceNotice>
                      : <><DataSourceNotice kind="live" compact detail={metricsQuery.data.truncated ? (english ? 'Results reached the bounded series limit.' : '结果过多，请缩小查询范围。') : (english ? 'Last hour · managed containers visible to you' : '最近一小时 · 你有权查看的受管容器')} /><div className="host-metric-grid">
                        <HostMetric label="CPU" value={formatLatest(cpuSeries, (value) => `${value.toFixed(1)}%`)} series={cpuSeries} empty={english ? 'No CPU samples' : '暂无 CPU 样本'} />
                        <HostMetric label={english ? 'Memory' : '内存'} value={formatLatest(memorySeries, (value) => formatBytes(value, locale))} series={memorySeries} empty={english ? 'No memory samples' : '暂无内存样本'} />
                        <HostMetric label={english ? 'Network' : '网络'} value={formatCombinedLatest(networkReceiveSeries, networkTransmitSeries, (value) => `${formatBytes(value, locale)}/s`)} series={networkReceiveSeries} empty={english ? 'No network samples' : '暂无网络样本'} />
                        <HostMetric label={english ? 'Disk I/O' : '磁盘 I/O'} value={formatCombinedLatest(diskReadSeries, diskWriteSeries, (value) => `${formatBytes(value, locale)}/s`)} series={diskWriteSeries ?? diskReadSeries} empty={english ? 'No disk samples' : '暂无磁盘样本'} />
                      </div></>}
          </Card>
          <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Access' : '访问能力'} title={english ? 'Available actions' : '可用操作'} />}>
            <div className="host-access-list">
              <span><strong>{english ? 'Metadata' : '主机元数据'}</strong><Tag color="success">{english ? 'available' : '可用'}</Tag></span>
              <span><strong>{english ? 'Runtime inventory' : '运行时资产'}</strong><Tag color={canInspect ? 'success' : 'default'}>{canInspect ? (english ? 'authorized' : '已授权') : (english ? 'restricted' : '受限')}</Tag></span>
              <span><strong>{english ? 'Host terminal' : '主机终端'}</strong><Tag>{english ? 'separate policy' : '独立策略'}</Tag></span>
            </div>
          </Card>
        </aside>
      </div>

      <Modal title={english ? 'One-time Agent connection token' : '一次性 Agent 接入令牌'} open={Boolean(credential)} footer={<Button type="primary" onClick={clearCredential}>{english ? 'I have saved it' : '我已保存'}</Button>} closable={false} mask={{ closable: false }}>
        {credential ? <div className="enrollment-token"><Alert type="warning" showIcon title={english ? 'Shown only once' : '仅显示一次'} description={english ? 'Use this token when installing the Agent. It disappears when this dialog closes.' : '安装 Agent 时使用此令牌。关闭窗口后无法再次查看。'} /><Typography.Text copyable code>{credential.enrollment_token}</Typography.Text><small>{english ? 'Expires' : '到期时间'}: {formatHostDate(credential.expires_at, locale)}</small><EnrollmentGuide english={english} /></div> : null}
      </Modal>
    </div>
  )
}

function HostStat({ icon, label, value, note, danger = false }: { icon: ReactNode; label: string; value: string; note: string; danger?: boolean }) {
  return <div className={`host-stat ${danger ? 'danger' : ''}`}><span>{icon}</span><div><small>{label}</small><strong>{value}</strong><em>{note}</em></div></div>
}

function RuntimeCount({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return <div>{icon}<span><strong>{value}</strong><small>{label}</small></span></div>
}

function HostMetric({ label, value, series, empty }: { label: string; value: string; series: MetricSeries | undefined; empty: string }) {
  return <div className="host-metric"><span><small>{label}</small><strong>{value}</strong></span><MetricSeriesChart series={series} empty={empty} compact /></div>
}
