import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Input, Space, Steps, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { Link, useSearchParams } from 'react-router-dom'
import { enumLabel } from '../../shared/ui/enumLabel'
import type { Build, ProductApplication } from './api'
import { buildDuration, destinationRuns, historyRows, pipelineStages } from './pipeline'
import { deploymentsQuery } from './queries'
import { dateTime, resourceName, statusTag } from './resourceHelpers'

export function BuildHistory({ projectId, builds, applications, english }: {
  projectId: string; builds: Build[]; applications: ProductApplication[]; english: boolean
}) {
  const [filters, setFilters] = useSearchParams()
  const rows = historyRows(builds, filters)
  const pending = rows.filter(b => b.status === 'queued' && b.configuration_snapshot.pipeline?.approval && !b.approved_by)
  const latest = rows[0]
  const lastFailure = rows.find(run=>run.status==='failed')
  const samples = rows.slice(0,20).reverse()
  const completed = samples.filter(b=>b.status==='failed'||b.status==='succeeded')
  const succeeded = rows.filter(row => row.status === 'succeeded').length
  const failed = rows.filter(row => row.status === 'failed').length
  const running = rows.filter(row => !['succeeded', 'failed', 'canceled'].includes(row.status)).length
  const rules = latest?.configuration_snapshot.automatic_deployments ?? []
  const automatic = latest?.status === 'succeeded' && rules.length > 0
  const deployments = useQuery({ ...deploymentsQuery(projectId), enabled: automatic })
  const linked = automatic ? destinationRuns(latest.id, rules, deployments.data ?? []).flatMap(d => d ? [d.status] : []) : []
  const update = (field: string, value?: string) => {
    const next = new URLSearchParams(filters)
    if (value) next.set(field, value)
    else next.delete(field)
    setFilters(next, { replace: true })
  }
  const appName = (item: Build) => resourceName(applications, item.application_id, english ? 'Unknown application' : '应用信息不可用')
  const detail = (item: Build) => '/projects/' + projectId + '/builds/' + item.id + (filters.size ? '?' + filters.toString() : '')
  const select = (field: string, label: string, options: { label: string; value: string }[]) =>
    <Select remote={field === 'application_id' ? { kind: 'applications', project: projectId } : undefined} allowClear aria-label={label} placeholder={label} options={options}
      value={filters.get(field) || undefined} onChange={value => update(field, value)} />
  const options = (values: string[]) => values.map(value => ({ value, label: enumLabel(value, english) }))
  const search = english ? 'Branch, tag, commit or build ID' : '分支、标签、提交或构建 ID'
  return <div className="page-stack">
    {pending.length > 0 && <Alert type="warning" showIcon title={english ? 'Pending approvals' : '待审批构建'} description={<Space wrap>
      {pending.map(b => <Link key={b.id} to={`/projects/${projectId}/builds/${b.id}`}>{applications.find(a => a.id === b.application_id)?.name} · {b.revision.ref} · {b.revision.commit_sha.slice(0,8)}</Link>)}
    </Space>}/>}
    <div className="build-filters">
      <Input allowClear aria-label={search} placeholder={search} value={filters.get('q') ?? ''} onChange={e => update('q', e.target.value)} />
      {select('application_id', english ? 'Application' : '应用', applications.map(a => ({ label: a.name, value: a.id })))}
      {select('status', english ? 'Build status' : '构建状态', options(['queued','checking_out','building','pushing','succeeded','failed','canceling','canceled']))}
      {select('trigger_source', english ? 'Trigger' : '触发来源', options(['manual','webhook','trigger_api','schedule','retry']))}
      <Button disabled={!filters.size} onClick={() => setFilters({}, { replace: true })}>{english ? 'Clear filters' : '清空筛选'}</Button>
    </div>
    {latest && <>
      <section className="od-run-history" aria-label={english?'Recent builds':'近期构建'}>
        <div><strong>{english?'Recent builds':'近期构建'} · {samples.length}</strong>
          <small>{english?'Success rate (finished builds)':'成功率（仅成功和失败）'} {completed.length?Math.round(completed.filter(b=>b.status==='succeeded').length*100/completed.length)+'%':'—'}</small></div>
        {lastFailure && <Link className="od-last-failure" to={detail(lastFailure)}>
          <span>{english?'Latest failure':'最近一次失败'}</span>
          <strong>{appName(lastFailure)} · {lastFailure.revision.commit_sha.slice(0,8)}</strong>
          <small>{dateTime(lastFailure.created_at)}</small>
        </Link>}
        <div className="od-run-links">{samples.map((run,i)=>{
          const label=[appName(run),run.revision.commit_sha.slice(0,8),enumLabel(run.status,english),buildDuration(run.started_at,run.finished_at)].join(' · ')
          return <Link key={run.id} to={detail(run)} title={label} aria-label={label} data-run={run.status}>
            <span>{run.status==='succeeded'?'✓':run.status==='failed'?'×':run.status==='canceled'?'−':'…'}</span>
            <small>{i+1}</small>
          </Link>
        })}</div>
      </section>
      <Space className="build-latest" wrap>
        <Typography.Text strong>{english ? 'Latest match' : '最近一次构建'}</Typography.Text>
        <Link to={detail(latest)}>{appName(latest)} · {latest.revision.ref.replace(/^refs\/(heads|tags)\//, '')} · {latest.revision.commit_sha.slice(0, 8)}</Link>
        {statusTag(latest.status, english)}
        {automatic && deployments.isSuccess && <Tag>{english ? 'Deployed' : '部署成功'} {linked.filter(s => s === 'succeeded').length}/{rules.length}</Tag>}
      </Space>
      {automatic && deployments.isError && <Alert type="warning" title={english ? 'Deployment status unavailable' : '暂时无法查询部署状态'} />}
      <Steps orientation={(latest.configuration_snapshot.pipeline?.checks.length ?? 0) > 2 ? 'vertical' : 'horizontal'} size="small" items={pipelineStages(latest.status, latest.failure_category, rules.length, linked, english, latest.configuration_snapshot.pipeline?.checks)} />
    </>}
    <Space wrap>
      <Typography.Text strong>{english ? 'Build history' : '构建历史'} · {rows.length}</Typography.Text>
      <Tag color="processing">{english ? 'In progress' : '执行中'} {running}</Tag>
      <Tag color="success">{english ? 'Succeeded' : '成功'} {succeeded}</Tag>
      <Tag color="error">{english ? 'Failed' : '失败'} {failed}</Tag>
      {rows.length > succeeded + failed + running && <Tag>{english ? 'Canceled' : '已取消'} {rows.length - succeeded - failed - running}</Tag>}
    </Space>
    <Table<Build> key={filters.toString()} rowKey="id" scroll={{ x: 930 }} pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
      dataSource={rows} locale={{ emptyText: english ? 'No matching builds' : '没有匹配的构建' }} columns={[
        { title: english ? 'Application / Build' : '应用 / 构建', render: (_, b) => <Link to={detail(b)}>{appName(b)}<br />{b.id.slice(0, 12)}</Link> },
        { title: english ? 'Git revision' : '代码版本', render: (_, b) => <>{b.revision.ref.replace(/^refs\/heads\//, '')}<br /><Typography.Text code>{b.revision.commit_sha.slice(0,12)}</Typography.Text></> },
        { title: english ? 'Status' : '状态', render: (_, b) => <>{b.status === 'queued' && b.configuration_snapshot.pipeline?.approval && !b.approved_by ? (english ? 'Awaiting approval' : '等待审批') : statusTag(b.status, english)}{b.failure_category && <div>{enumLabel(b.failure_category, english)}</div>}</> },
        { title: english ? 'Trigger' : '触发来源', render: (_, b) => enumLabel(b.trigger_source, english) },
        { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: dateTime },
        { title: english ? 'Duration' : '构建耗时', render: (_, b) => buildDuration(b.started_at, b.finished_at) },
        { title: english ? 'Details' : '详情', render: (_, b) => <Link to={detail(b)}>{english ? 'View logs' : '查看日志'}</Link> },
      ]} />
  </div>
}
