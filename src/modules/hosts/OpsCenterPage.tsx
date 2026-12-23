import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Progress, Popconfirm, Space, Table, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { apiClient } from '../../shared/api/client'
import { useAuth } from '../identity/AuthContext'

export function OpsCenterPage() {
  const { user } = useAuth()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const date = (s: number) => new Date(s * 1000).toLocaleString(english ? 'en-US' : 'zh-CN')
  const query = useQuery({
    queryKey: ['ops-center', user?.id],
    enabled: user?.role === 'owner',
    refetchInterval: 5000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/api/v1/ops-center')
      if (!data || error) throw new Error()
      return data
    },
  })
  const job = useMutation({
    mutationFn: async (snapshot?: string) => {
      const { data, error } = await apiClient.POST('/api/v1/ops-center', {
        body: snapshot ? { action: 'restore', snapshot } : { action: 'backup' },
      })
      if (!data || error) throw new Error()
    },
  })
  const placement=useMutation({
    mutationFn:async({name,count}:{name:string;count:number})=>{
      const result=await apiClient.POST('/api/v1/ops-center',{body:{action:'placement',name,count}})
      if (!result.data?.accepted) throw new Error()
    },
  })
  const traffic = useMutation({
    mutationFn: async ({ name, percent }: { name: string; percent: number }) => {
      const result = await apiClient.POST('/api/v1/ops-center', { body: { action: 'traffic', name, percent } })
      if (!result.data?.accepted) throw new Error()
    },
  })
  const move = useMutation({
    mutationFn: async (name: string) => {
      const result = await apiClient.POST('/api/v1/ops-center', { body: { action: 'migrate', name } })
      if (!result.data?.accepted) throw new Error()
    },
    onSuccess: () => query.refetch(),
  })
  const moveLabels: Record<string, string> = english ? {needs_review:'Review required', active:'Running on target', reverted:'Source restarted'} : { validating:'检查配置', prepared:'准备完成', stopped:'源服务已停止', copying:'复制中', verified:'校验通过', starting:'目标启动中', active:'迁移成功', failed:'检查失败', reverted:'源服务已恢复', needs_review:'需人工检查' }
  const direction = (src?: string) => src === 'local' ? (english ? 'Local → Aliyun' : '本地 → 阿里云') : (english ? 'Aliyun → Local' : '阿里云 → 本地')
  const fleet=query.data?.placement
  const locked=placement.isPending || (placement.isSuccess && placement.submittedAt>(fleet?.updated??0)*1000)
  const info = query.data
  if (user?.role !== 'owner' || query.isError) return <Alert type="warning" title={english ? 'Backup service unavailable or access denied.' : '备份服务未启用或你没有权限。'} />
  if (!info) return <Card loading />
  const stale = query.dataUpdatedAt / 1000 - info.updated > 90
  const busy = stale || job.isPending || info.jobs.some(j => j.state === 'running') ||
    (job.isSuccess && job.submittedAt > info.updated * 1000)
  const states: Record<string,string> = english ? {} : { running: '执行中', ok: '成功', interrupted: '中断', failed: '失败', expired: '已过期' }
  return <Space orientation="vertical" size="large" style={{ width: '100%' }}>
    <Typography.Title level={2}>{english ? 'Backup & platform health' : '备份与平台健康'}</Typography.Title>
    {stale && <Alert type="error" title={english ? 'Worker offline. Showing last results.' : '监控任务已离线，以下为上次检查结果。'} />}
    <Card title={english ? 'Platform health' : '平台健康'} extra={date(info.updated)}>
      <Space wrap>{Object.entries(info.probes).filter(([name]) => !name.startsWith("Disk ·")).map(([name, n]) =>
        <Tag key={name} color={!n ? 'green' : n < 3 ? 'orange' : 'red'}>{name} · {n ? (english ? 'Failed' : '异常') : (english ? 'Healthy' : '正常')}</Tag>)}</Space>
      {!info.settings && <p>{english ? 'Feishu notifications' : '飞书通知'} · {info.delivered} {english ? 'sent' : '已发送'} · {info.pending} {english ? 'queued' : '待发送'}</p>}
    </Card>
    {!info.settings && <Card title={english ? 'Service migrations' : '服务迁移'}>
      {info.migration_plan && <Space wrap>
        <Typography.Text strong>{info.migration_plan} · {direction(info.migration_source)}</Typography.Text>
        <Popconfirm title={english ? 'Stop the source and copy all volumes?' : '确认停止源服务并迁移全部存储卷？'}
          onConfirm={() => move.mutate(info.migration_plan ?? "")}>
          <Button disabled={stale || move.isPending || !!info.moving}>{info.moving ? (english ? 'Migrating' : '迁移中') : (english ? 'Start migration' : '开始迁移')}</Button>
        </Popconfirm>
      </Space>}
      {move.isError && <Alert type="error" title={english ? 'Request failed. Check current tasks.' : '提交失败，请检查当前任务。'} />}
      {!info.migration_plan && !info.migrations?.length && <Typography.Text>{english ? 'No approved migration plans' : '暂无已配置的迁移方案'}</Typography.Text>}
      {info.migrations?.map(row => <p key={row.id}>{date(row.time)} · {row.name} · {direction(row.src)} · <Tag>{moveLabels[row.state] ?? row.state}</Tag>
        {row.total > 0 && <span>{english ? 'Volumes' : '存储卷'} {row.completed}/{row.total}</span>}</p>)}
    </Card>}
    {info.traffic?.map(route => <Card key={route.key} title={english ? 'Traffic distribution' : '流量调度'} extra={date(route.updated)}>
      <Typography.Text strong>{route.name} · 127.0.0.1:{route.port}</Typography.Text>
      <p>{english ? 'Local / Aliyun target weights' : '本地与阿里云的目标权重'} · {route.percent}% / {100-route.percent}%</p>
      <Space wrap>
        <Tag color={route.local ? 'green' : 'red'}>{english ? 'Local' : '本地'} · {route.local ? (english ? 'Healthy' : '健康') : (english ? 'Unavailable' : '不可用')}</Tag>
        <Tag color={route.aliyun ? 'green' : 'red'}>{english ? 'Aliyun' : '阿里云'} · {route.aliyun ? (english ? 'Healthy' : '健康') : (english ? 'Unavailable' : '不可用')}</Tag>
        {route.drained?.map(node => <Tag key={node} color="orange">{english ? node + ' under resource pressure' : (node === 'local' ? '本地' : '阿里云') + '资源紧张，已转移流量'}</Tag>)}
        {route.standby && <Tag color="blue">{english ? 'Temporary replica active' : '临时副本已接入'}</Tag>}
      </Space>
      <p>{english ? 'Choose how new connections are split. Unhealthy replicas are skipped.' : '设置新连接的分配比例，自动跳过异常副本。'}</p>
      <Space wrap>{[0, 25, 50, 75, 100].map(percent => <Popconfirm key={percent}
        title={english ? 'Apply these weights?' : '确认调整流量比例？'}
        onConfirm={() => traffic.mutate({name: route.key, percent})}>
        <Button type={percent===route.percent ? 'primary' : 'default'}
          disabled={traffic.isPending || stale || query.dataUpdatedAt/1000-route.updated>20 || (percent===100 && !route.local) || (percent===0 && !route.aliyun)}>
          {percent}% / {100-percent}%
        </Button>
      </Popconfirm>)}</Space>
      {query.dataUpdatedAt/1000-route.updated>20 && <Alert type="warning" title={english ? 'Route data is stale' : '入口状态已过期'} />}
      {traffic.isError && <Alert type="error" title={english ? 'Could not update weights' : '调整失败，请检查主机状态'} />}
    </Card>)}
    {fleet && <Card title={english?'Cross-host replicas':'跨主机副本'} extra={date(fleet.updated)}>
      <Space orientation="vertical">
        <Typography.Text strong>{fleet.name} · 127.0.0.1:{fleet.port}</Typography.Text>
        <Space wrap>
          <Tag color={fleet.local?'green':'default'}>{english?'Local':'本地'} · {fleet.local?(english?'Ready':'就绪'):(english?'Not serving':'未接入')}</Tag>
          <Tag color={fleet.aliyun?'green':'default'}>{english?'Aliyun':'阿里云'} · {fleet.aliyun?(english?'Ready':'就绪'):(english?'Not serving':'未接入')}</Tag>
          <Typography.Text>{english?'Ready / desired':'就绪 / 目标'} {Number(fleet.local)+Number(fleet.aliyun)} / {fleet.desired}</Typography.Text>
        </Space>
        <Typography.Text type="secondary">{english?'Only the configured stateless service is affected. Two replicas share traffic across hosts.':'仅调整上方已配置的无状态服务。双节点模式下，本地和阿里云共同接收流量。'}</Typography.Text>
        <Space wrap>{[0,1,2].map(count=><Popconfirm key={count} title={count===0?(english?'Stop all replicas of this service?':'停止此服务的全部副本？'):(english?'Apply this placement?':'确认调整副本分布？')} onConfirm={()=>placement.mutate({name:fleet.name,count})}>
          <Button disabled={locked || stale || query.dataUpdatedAt/1000-fleet.updated>90 || count===fleet.desired}>{(english?['Stop service','Local only','Both hosts']:['停止服务','仅本地','双节点运行'])[count]}</Button>
        </Popconfirm>)}</Space>
        {locked && <Typography.Text>{english?'Applying changes…':'正在调整副本…'}</Typography.Text>}
        {(fleet.state==='degraded'||placement.isError||query.dataUpdatedAt/1000-fleet.updated>90)&&<Alert type="warning" title={english?'Check scheduler and node connectivity.':'请检查调度任务和节点连接。'}/>}
      </Space>
    </Card>}
    <Card title={english ? 'Disk usage' : '磁盘使用率'} extra={english ? 'Alert at '+(info.settings?.disk_threshold ?? 85)+'%' : '达到 '+(info.settings?.disk_threshold ?? 85)+'% 时告警'}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 24 }}>
        {Object.entries(info.disks ?? {}).map(([name, percent]) =>
          <div key={name}>{english ? name : name === 'Local disk' ? '本机磁盘' : name === 'Aliyun' ? '阿里云备份盘' : name === 'BuildKit' ? '构建临时盘' : name}
            {percent < 0 ? <Tag color="red">{english ? 'Unavailable' : '无法读取'}</Tag> :
              <Progress percent={percent} strokeColor={percent >= (info.settings?.disk_threshold ?? 85) ? '#ef4444' : '#149b87'} format={v => v + '%'} />}
          </div>)}
      </div>
    </Card>
    <Card title={info.settings ? (english ? 'Local database backups' : '本地数据库备份') : english ? 'Encrypted offsite backups' : '异地加密备份'} extra={<Button type="primary" disabled={busy} onClick={() => job.mutate(undefined)}>{english ? 'Back up now' : '立即备份'}</Button>}>
      {info.settings ? <p>{info.settings.automatic ? (english ? 'Next backup · ' : '下次备份 · ')+date(info.next_backup) : (english ? 'Manual backups only' : '仅手动备份')}</p> : <>
      <p>{english ? 'Next backup' : '下次备份'} {date(info.next_backup)} · {english ? 'Every 24 hours while online' : '在线时每 24 小时一次'}</p>
      <p>{english ? 'MongoDB, two local registries and managed local and Aliyun volumes. Keep the last 7 verified snapshots, plus 4 weekly and 3 monthly copies.' : '备份数据库、两个本地镜像仓库和本地及阿里云受管卷。保留最近 7 份验证成功的快照，另保留 4 周和 3 个月的代表快照。'}</p>
      </>}
      {job.isError && <Alert type="error" title={english ? 'Request failed. Check worker and retry.' : '提交失败，请检查任务状态后重试。'} />}
      {job.isSuccess && busy && <Alert type="info" title={english ? 'Request accepted' : '任务已提交'} />}
      <Table dataSource={info.jobs} rowKey="started" scroll={{ x: 760 }} columns={[
        { title: english ? 'Started' : '开始时间', dataIndex: 'started', render: date },
        { title: english ? 'Task' : '任务', render: (_, r) => r.action === 'restore' ? (english ? 'Restore test' : '恢复验证') : r.actor === 'timer' ? (english ? 'Scheduled' : '自动备份') : (english ? 'Manual' : '手动备份') },
        { title: english ? 'Status' : '状态', render: (_, r) => <Tag color={r.state === 'ok' ? 'green' : r.state === 'running' ? 'blue' : 'red'}>{english ? r.state : states[r.state]}</Tag> },
        { title: english ? 'Snapshot' : '快照', render: (_, r) => r.snapshot.slice(0, 10) || '—' },
        { title: english ? 'Size' : '大小', render: (_, r) => r.size ? (r.size / 1048576).toFixed(2) + ' MiB' : '—' },
        { title: english ? 'Verification' : '验证', render: (_, r) => r.action === 'backup' && r.state === 'ok' ?
          <Popconfirm title={english ? 'Restore to a temporary database and delete it after verification?' : '恢复到临时库并核对数据？验证后自动删除临时库。'} onConfirm={() => job.mutate(r.snapshot)}>
            <Button disabled={busy}>{english ? 'Verify restore' : '验证恢复'}{r.records > 0 && (english ? ' · ' + r.records + ' volumes' : ' · ' + r.records + ' 个卷')}</Button>
          </Popconfirm> : r.records ? r.records + (english ? ' records' : ' 条记录') : '—' },
      ]} />
    </Card>
  </Space>
}
