import { activeTaskStates as active, opsRefreshInterval } from './opsPolling'
import { admissionLabels } from './DisasterRecovery'
import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Drawer, Input, Popconfirm, Space, Table, Tag, Timeline, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { apiClient } from '../../shared/api/client'
import type { operations } from '../../shared/api/generated/schema'
import { usersQuery } from '../governance/queries'
import { useAuth } from '../identity/AuthContext'

type Status = operations['getOpsCenter']['responses'][200]['content']['application/json']
type Task = NonNullable<Status['tasks']>[number]
function downloadRows(kind: string, rows: unknown[]) {
  const file = new Blob(rows.map(row => JSON.stringify(row)+'\n'), {type:'application/x-ndjson'})
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = 'owndock-'+kind+'-'+new Date().toISOString().slice(0,10)+'.ndjson'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),1000)
}

const problems = [...Object.keys(admissionLabels(false)),'failed', 'interrupted', 'needs_review', 'degraded', 'reverted']
const group = (state: string) => active.includes(state) ? 'active' : problems.includes(state) ? 'attention' : 'done'

export function TaskCenter() {
  const { user } = useAuth()
  const english = useTranslation().i18n.resolvedLanguage === 'en-US'
  const [audit, setAudit] = useState(false)
  const members = useQuery({...usersQuery(), enabled:audit && user?.role === 'owner'})
  const [search, setSearch] = useState('')
  const [decision,setDecision] = useState('all')
  const [filter, setFilter] = useState('all')
  const [kind, setKind] = useState('all')
  const [term, setTerm] = useState('')
  const [selected, select] = useState('')
  const query = useQuery({
    queryKey: ['ops-center', user?.id, audit],
    enabled: user?.role === 'owner',
    refetchInterval: q => opsRefreshInterval(q.state.data),
    retry: false,
    queryFn: async () => {
      const { data } = await apiClient.GET('/api/v1/ops-center',{params:{query:audit ? {history:'extended'} : {}}})
      if (!data) throw new Error()
      return data
    },
  })
  const retry = useMutation({
    mutationFn: async (task: Task) => {
      const body = task.kind === 'restore' ? { action: 'restore' as const, snapshot: task.snapshot ?? '' } : { action: 'backup' as const }
      const { data } = await apiClient.POST('/api/v1/ops-center', { body })
      if (!data?.accepted) throw new Error()
    },
    onSuccess: () => query.refetch(),
  })
  const cancel = useMutation({
    mutationFn: async (name: string) => {
      const { data } = await apiClient.POST('/api/v1/ops-center', { body: { action: 'cancel', name } })
      if (!data?.accepted) throw new Error()
    },
    onSettled: () => query.refetch(),
  })
  const names: Record<string,string> = english ? { api_upgrade:'API upgrade',db_renew:'Extend recovery',db_start:'Start recovery',db_stop:'Stop recovery',db_delete:'Delete recovery',db_replay:'Point-in-time recovery',db_plan:'Backup plan', db_backup:'Database backup', db_restore:'Database restore check', configure:'Change policy', backup: 'Backup', restore: 'Restore check', migrate: 'Migration', placement: 'Replica scheduling', traffic: 'Traffic weights' } : { api_upgrade:'API 在线升级',db_renew:'恢复实例续期',db_start:'启动恢复实例',db_stop:'停止恢复实例',db_delete:'删除恢复实例',db_replay:'时间点恢复',db_plan:'备份计划', db_backup:'业务库备份', db_restore:'业务库恢复验证', configure:'修改策略', backup: '备份', restore: '恢复验证', migrate: '服务迁移', placement: '副本调度', traffic: '流量调度' }
  const labels: Record<string,string> = english ? { ok:'Succeeded', active:'Migrated', needs_review:'Review required', reverted:'Source restarted', verified:'Verified', stopped:'Source stopped' } : { cancelled:'已取消', ok:'成功', active:'迁移成功', running:'执行中', queued:'排队中', failed:'失败', interrupted:'已中断', needs_review:'需人工检查', reverted:'已恢复源服务', expired:'已过期', degraded:'部分不可用', validating:'检查中', prepared:'准备完成', stopped:'源服务已停止', copying:'复制中', verified:'校验通过', starting:'启动中' }
  Object.assign(labels,admissionLabels(english))
  if (user?.role !== 'owner' || query.isError) return <Alert type="warning" title={english ? 'Access denied or worker unavailable' : '无权限或任务服务不可用'} />
  if (!query.data) return <Card loading />
  const archive = query.data.archive
  const rows = (query.data.tasks ?? []).filter(t=>!t.kind.startsWith('drill_'))
  const history = (query.data.history ?? []).map(event => {
    const member = members.data?.find(m => m.id === event.actor)
    const actorName = member?.display_name || member?.email || (english ? 'Unknown member' : '未知成员')
    const actionName = event.action === 'cancel' ? (english ? 'Cancel' : '取消任务') : names[event.action]
    const unit = event.action === 'traffic' ? '%' : ''
    const change = event.after == null ? '—' : String(event.before ?? '—') + unit + ' → ' + event.after + unit
    return {...event,actorName,actionName,change}
  }).filter(e => (decision === 'all' || (decision === 'accepted') === e.accepted) && [e.actorName,e.actionName,e.target,e.request].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const task = rows.find(t => t.id === selected)
  const steps = query.data.migrations?.find(m => m.id === task?.id)?.steps ?? []
  const stale = query.dataUpdatedAt / 1000 - query.data.updated > 90
  const busy = stale || retry.isPending || rows.some(t => ['backup','restore','db_backup','db_restore'].includes(t.kind) && active.includes(t.state))
  const filters = [
    ['all', english ? 'All' : '全部'], ['active', english ? 'In progress' : '进行中'],
    ['attention', english ? 'Needs attention' : '需关注'], ['done', english ? 'Finished' : '已结束'],
  ]
  const date = (t: Task) => new Date(t.updated * 1000).toLocaleString(english ? 'en-US' : 'zh-CN')
  const state = (t: Task) => <Tag color={group(t.state) === 'attention' ? 'orange' : group(t.state) === 'active' ? 'blue' : t.state === 'expired' ? 'default' : 'green'}>{labels[t.state] ?? t.state}</Tag>
  const target = (t: Task) => t.target || (t.scheduled ? (english ? 'Scheduled' : '自动执行') : (english ? 'Manual' : '手动执行'))
  const progress = (t: Task) => {
    if (t.kind === 'traffic') return (english ? 'Local ' : '本地 ') + t.completed + '% → ' + t.total + '%'
    if (t.kind === 'placement') return t.completed + ' / ' + t.total + (english ? ' replicas' : ' 个副本')
    if (t.kind === 'migrate' && t.total) return t.completed + ' / ' + t.total + (english ? ' volumes' : ' 个卷')
    return t.snapshot?.slice(0, 12) ?? '—'
  }
  const data = rows.filter(t => (filter === 'all' || group(t.state) === filter) && (kind === 'all' || kind === t.kind)
    && [target(t),names[t.kind],t.snapshot].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
  return <div className="page-stack">
    <header className="page-heading"><Typography.Title level={2}>{english ? 'Background tasks' : '任务中心'}</Typography.Title>
      <Space wrap><Button onClick={() => setAudit(true)}>{english ? 'Operation history' : '操作审计'}</Button>
      <Link to="/ops-center">{english ? 'Manage operations' : '管理备份与调度'}</Link></Space></header>
    {stale && <Alert type="warning" title={english ? 'Worker offline. Showing last known state.' : '任务服务离线，当前显示上次状态。'} />}
    <Card>
      <div className="task-filters">
      <div className="control-row task-actions">
      <Space wrap className="task-status">{filters.map(([value,label]) => <Button key={value} type={filter === value ? 'primary' : 'default'} onClick={() => setFilter(value ?? 'all')}>{label} · {value === 'all' ? rows.length : rows.filter(t => group(t.state) === value).length}</Button>)}</Space>
      <Button disabled={!data.length} onClick={() => downloadRows('tasks',data.map(row => ({...row,steps:query.data?.migrations?.find(m => m.id === row.id)?.steps})))}>{english ? 'Export filtered tasks' : '导出筛选任务'}</Button>
      </div>
      <Typography.Paragraph type="secondary">{english ? 'Recent backups, restore checks and migrations, plus the latest scheduling changes. Refreshes every 5 seconds during tasks and every 30 seconds when idle.' : '显示近期备份、恢复验证和迁移记录，以及各服务最近一次调度设置。任务进行中每 5 秒刷新，空闲时每 30 秒刷新。'}</Typography.Paragraph>
      <Space wrap>
        <Select style={{width:160}} value={kind} onChange={setKind} options={[{ value:'all',label:english ? 'All types' : '全部类型' }, ...Object.entries(names).map(([value,label]) => ({value,label}))]} />
        <Input.Search allowClear value={term} onChange={e => setTerm(e.target.value)} placeholder={english ? 'Service, task or snapshot' : '搜索服务、任务或快照'} />
      </Space>
      </div>
      <Table rowKey="id" dataSource={data} scroll={{x:800}} pagination={{pageSize:10,showSizeChanger:false}} columns={[
        {title:english ? 'Task' : '任务', render:(_,t) => <Button type="link" onClick={() => {retry.reset(); cancel.reset(); select(t.id)}}>{names[t.kind]}</Button>},
        {title:english ? 'Service / trigger' : '服务或触发方式', render:(_,t) => target(t)},
        {title:english ? 'Status' : '状态', render:(_,t) => state(t)},
        {title:english ? 'Progress / snapshot' : '进度或快照', render:(_,t) => progress(t)},
        {title:english ? 'Time' : '时间', render:(_,t) => date(t)},
      ]} />
    </Card>
    <Drawer open={audit} size={940} title={english ? 'Operation history' : '操作审计'} onClose={() => setAudit(false)}>
      {archive ? <Card size="small" title={english ? 'Offsite audit archive' : '审计异地归档'} style={{marginBottom:16}}>
        <Space wrap>
          <Tag color={query.dataUpdatedAt / 1000 - archive.verified > 36*3600 ? 'orange' : 'green'}>{query.dataUpdatedAt / 1000 - archive.verified > 36*3600 ? (english ? 'Overdue' : '归档超时') : (english ? 'Verified' : '回读校验通过')}</Tag>
          <Tag color={archive.sealed_sha256 ? 'cyan' : 'orange'}>{archive.sealed_sha256 ? (english ? 'Write protection verified at archive time' : '归档时已验证写保护') : (english ? 'Write protection unverified' : '未验证写保护')}</Tag>
          <strong>{archive.count} {english ? 'events' : '条记录'}</strong>
          <span>{new Date(archive.verified*1000).toLocaleString(english ? 'en-US' : 'zh-CN')}</span>
          <Typography.Text copyable={{text:archive.snapshot}}>{english ? 'Snapshot' : '快照'} · {archive.snapshot.slice(0,12)}</Typography.Text>
          {archive.sealed_sha256 && <Typography.Text copyable={{text:archive.sealed_sha256}}>{english ? 'Protected copy' : '保护副本'} · {archive.sealed_sha256.slice(0,12)}</Typography.Text>}
          <Typography.Text copyable={{text:archive.sha256}}>SHA256 · {archive.sha256.slice(0,12)}</Typography.Text>
        </Space>
      </Card> : <Alert type="info" title={english ? 'No verified archive yet' : '暂无已校验的归档'} />}
      <Typography.Paragraph type="secondary">{english ? 'Latest 1,000 manual requests. Check the task list for execution results.' : '保留最近 1000 条手动请求。已受理的任务请在任务列表查看执行结果。'}</Typography.Paragraph>
      {query.data.history_unavailable && <Alert type="error" title={english ? 'History unavailable' : '无法读取操作记录'} />}
      <Space wrap style={{marginBottom:12}}>
        <Select value={decision} onChange={setDecision} style={{width:150}} options={[
          {value:'all',label:english ? 'All results' : '全部结果'},
          {value:'accepted',label:english ? 'Accepted' : '已受理'},
          {value:'rejected',label:english ? 'Rejected' : '未受理'},
        ]}/>
        <Button disabled={!history.length || members.isPending} onClick={() => downloadRows('audit',history)}>{english ? 'Export filtered actions' : '导出筛选记录'}</Button>
      </Space>
      <Input.Search allowClear value={search} onChange={e => setSearch(e.target.value)} placeholder={english ? 'Member, action, target or request ID' : '搜索成员、操作、目标或请求 ID'} />
      <Table rowKey={e => e.at + '-' + e.request} dataSource={history} scroll={{x:850}} pagination={{pageSize:10,showSizeChanger:false}} columns={[
        {title:english ? 'Time' : '时间',render:(_,e) => new Date(e.at).toLocaleString(english ? 'en-US' : 'zh-CN')},
        {title:english ? 'Member' : '操作人',dataIndex:'actorName'},
        {title:english ? 'Action' : '操作',dataIndex:'actionName'},
        {title:english ? 'Target' : '目标',width:140,ellipsis:true,render:(_,e) => e.target || '—'},
        {title:english ? 'Change requested' : '请求变更',dataIndex:'change'},
        {title:english ? 'Result' : '受理结果',render:(_,e) => <Tag color={e.accepted ? 'blue' : 'orange'}>{e.accepted ? (english ? 'Accepted' : '已受理') : (english ? 'Rejected' : '未受理')}</Tag>},
        {title:english ? 'Request ID' : '请求 ID',render:(_,e) => <Typography.Text copyable={{text:e.request}} title={e.request}>{e.request.slice(0,8)}</Typography.Text>},
      ]}/>
    </Drawer>
    <Drawer open={!!task} title={english ? 'Task details' : '任务详情'} onClose={() => select('')}>
      {task && <Space orientation="vertical">
        <Typography.Title level={4}>{names[task.kind]} · {target(task)}</Typography.Title>
        {state(task)}<span>{date(task)}</span>
        {task.source && <span>{task.source === 'local' ? (english ? 'Local → Aliyun' : '本地 → 阿里云') : (english ? 'Aliyun → Local' : '阿里云 → 本地')}</span>}
        {steps.length > 0 && <>
          <strong>{english ? 'Execution history' : '执行历史'}</strong>
          <Timeline items={steps.map(step => ({
            color:problems.includes(step.state) ? 'red' : active.includes(step.state) ? 'blue' : 'green',
            content:<div>{labels[step.state] ?? step.state} {step.total > 0 && <span> · {step.completed} / {step.total}</span>}
              <div><Typography.Text type="secondary">{new Date(step.time*1000).toLocaleString(english ? 'en-US' : 'zh-CN')}</Typography.Text></div>
            </div>,
          }))}/>
        </>}
        <Typography.Text copyable={!!task.snapshot}>{task.snapshot ?? progress(task)}</Typography.Text>
        {task.state === 'queued' && task.id && <Popconfirm title={english ? 'Cancel this queued task?' : '取消这个排队任务？'} onConfirm={() => cancel.mutate(task.id)}>
          <Button danger disabled={cancel.isPending}>{english ? 'Cancel task' : '取消任务'}</Button>
        </Popconfirm>}
        {cancel.isError && <Alert type="warning" title={english ? 'The task may have started. Check the current status.' : '任务可能已开始，请检查最新状态。'} />}
        {task.state === 'needs_review' && <Alert type="warning" title={english ? 'Confirm which host is writing before restarting.' : '请先确认哪台主机仍在写入数据，再决定是否重启。'} />}
        {['failed','interrupted'].includes(task.state) && (task.kind === 'backup' || (task.kind === 'restore' && rows.some(t => t.kind === 'backup' && t.state === 'ok' && t.snapshot === task.snapshot))) &&
          <Popconfirm title={english ? 'Submit a new task?' : '确认重新提交任务？'} onConfirm={() => retry.mutate(task)}>
            <Button disabled={busy || retry.isSuccess}>{english ? 'Retry' : '重试'}</Button>
          </Popconfirm>}
        {retry.isError && <Alert type="error" title={english ? 'Request failed. Check running tasks.' : '提交失败，请检查正在执行的任务。'} />}
        {retry.isSuccess && <Alert type="success" title={english ? 'Submitted' : '已提交'} />}
        <Link to={['placement','migrate','traffic'].includes(task.kind) ? '/traffic' : task.kind === 'api_upgrade' ? '/ops-center' : '/backups'}>{english ? 'Manage task resources' : '管理相关资源'}</Link>
      </Space>}
    </Drawer>
  </div>
}
