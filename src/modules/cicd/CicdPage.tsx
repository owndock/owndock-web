import { enumLabel } from '../../shared/ui/enumLabel'
import { useQuery } from '@tanstack/react-query'
import { Button, Input, Card, Empty, Skeleton, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { Boxes, GitBranch, Hammer, PackageCheck, Rocket, Workflow } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { formatAppDateTime } from '../../shared/lib/dateTime'
import { organizationOverviewQuery } from '../overview/queries'
import { buildDuration, historyRows } from '../projects/pipeline'
import { buildsQuery, projectsQuery } from '../projects/queries'
import { statusTag } from '../projects/resourceHelpers'

const stages = [
  ['repositories', GitBranch, 'nav.repositories'],
  ['build-configurations', Workflow, 'nav.pipelines'],
  ['builds', Hammer, 'nav.builds'],
  ['artifacts', PackageCheck, 'nav.artifacts'],
  ['registry', Boxes, 'nav.registry'],
  ['deployments', Rocket, 'nav.deployments'],
] as const

function ProjectBuilds({ projectId, english }: { projectId: string; english: boolean }) {
  const [term, setTerm] = useState('')
  const [filter, setFilter] = useState('all')
  const [limit, setLimit] = useState(4)
  const builds = useQuery(buildsQuery(projectId))
  if (builds.isPending) return <Skeleton active paragraph={{ rows: 2 }} />
  if (builds.isError) return <Empty description={builds.error.message}><Button onClick={() => void builds.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty>
  const rows = historyRows(builds.data, new URLSearchParams())
  const latest = rows[0]
  if (!latest) return <p className="delivery-note">{english ? 'No builds yet. Connect a Git repository and configure a pipeline.' : '还没有构建记录。请先接入 Git 仓库，再配置流水线。'}</p>
  const finished = rows.filter(row => row.status === 'succeeded' || row.status === 'failed').slice(0, 20)
  const rate = finished.length ? Math.round(100 * finished.filter(row => row.status === 'succeeded').length / finished.length) + '%' : '—'
  const active = (row: typeof latest) => !['succeeded', 'failed', 'canceled'].includes(row.status)
  const running = rows.filter(active).length
  const matches = historyRows(rows, new URLSearchParams({ q: term }))
  const groups = [
    { id: 'all', label: english ? 'All' : '全部', items: matches },
    { id: 'active', label: english ? 'In progress' : '进行中', items: matches.filter(active) },
    { id: 'failed', label: english ? 'Failed' : '失败', items: matches.filter(row => row.status === 'failed') },
  ]
  const visible = groups.find(group => group.id === filter)?.items ?? matches
  const hint = english ? 'Search loaded builds by branch, tag or SHA' : '搜索已加载构建的分支、标签或提交号'
  return <>
    <dl className="delivery-stats">
      <div><dt>{english ? 'Latest build' : '最近构建'}</dt><dd>{statusTag(latest.status, english)}</dd></div>
      <div><dt>{english ? 'Queued or running' : '排队或构建中'}</dt><dd>{running}</dd></div>
      <div><dt>{english ? 'Success rate' : '构建成功率'} · {english ? 'last ' + finished.length : '近 ' + finished.length + ' 次'}</dt><dd>{rate}</dd></div>
      <div><dt>{english ? 'Latest duration' : '最近构建耗时'}</dt><dd>{buildDuration(latest.started_at, latest.finished_at)}</dd></div>
    </dl>
    <div className="od-run-trend">
      <small>{english ? 'Recent builds · newest on right' : '近期构建 · 右侧最新'}</small>
      <div className="od-run-links">{rows.slice(0, 20).reverse().map(row => {
        const label = [row.revision.ref, row.revision.commit_sha.slice(0,8), enumLabel(row.status, english), formatAppDateTime(row.created_at)].join(' · ')
        return <Link key={row.id} title={label} aria-label={label} data-run={row.status}
          to={`/projects/${projectId}/builds/${row.id}`}><span>{row.status === 'failed' ? '×' : row.status === 'succeeded' ? '✓' : active(row) ? '…' : '–'}</span></Link>
      })}</div>
    </div>
    <div className="od-build-filter">
      {groups.map(group => <Button key={group.id} aria-pressed={filter === group.id}
        type={filter === group.id ? 'primary' : 'default'} onClick={() => { setFilter(group.id); setLimit(4) }}>
        {group.label} · {group.items.length}
      </Button>)}
      <Input allowClear aria-label={hint} placeholder={hint} value={term} onChange={e => { setTerm(e.target.value); setLimit(4) }} />
    </div>
    <div className="delivery-recent">
      {!visible.length && <Button onClick={() => { setTerm(''); setFilter('all'); setLimit(4) }}>{english ? 'No matches · Reset filters' : '没有匹配的构建，重置筛选'}</Button>}
      {visible.slice(0, limit).map(row => <Link key={row.id} to={`/projects/${projectId}/builds/${row.id}`}>
        <code>{row.revision.commit_sha.slice(0, 8)}</code>
        <span>{row.revision.ref.replace(/^refs\/heads\//, '')}</span>
        <time dateTime={row.created_at}>{formatAppDateTime(row.created_at)} · {buildDuration(row.started_at, row.finished_at)}</time>
        {statusTag(row.status, english)}
      </Link>)}
      {limit < visible.length && <Button onClick={() => setLimit(limit + 8)}>{english ? 'Show more builds' : '更多构建'}</Button>}
    </div>
  </>
}

export function CicdPage() {
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const projects = useQuery(projectsQuery())
  const overview = useQuery(organizationOverviewQuery())
  const all = projects.data ?? []
  const selected = params.get('project_id')
  const latest = overview.data?.recent_deployments[0]
  const project = selected ? all.find(p => p.id === selected) :
    all.find(p => p.id === latest?.project_id) ?? all[0]
  useEffect(() => {
    if (!selected && project && !overview.isPending) setParams({ project_id: project.id }, { replace: true })
  }, [selected, project, overview.isPending, setParams])
  const summary = overview.data?.projects.find(p => p.project.id === project?.id)
  const base = '/projects/' + project?.id

  return <div className="page-stack delivery-projects">
    <header className="page-heading">
      <div>
        <Typography.Title>{t('nav.cicd')}</Typography.Title>
        <Typography.Paragraph type="secondary">{english ? 'Select a project to review builds and deployments.' : '选择项目，查看构建结果和部署进度。'}</Typography.Paragraph>
      </div>
      {all.length > 0 && <Select<string> remote={{ kind: 'projects' }} aria-label={english ? 'Delivery project' : '交付项目'}
        placeholder={english ? 'Select project' : '选择项目'} value={project?.id ?? null} options={all.map(p => ({ value: p.id, label: p.name }))}
        onChange={id => setParams({ project_id: id })} />}
    </header>
    {projects.isPending || (!selected && overview.isPending) ? <Skeleton active /> : projects.isError ?
      <Empty description={projects.error.message}><Button onClick={() => void projects.refetch()}>{t('common.retry')}</Button></Empty> :
      !project ? <Empty description={all.length ? (english ? 'Select an available project' : '请选择可用项目') : (english ? 'No projects available' : '暂无可用项目')}><Link to="/projects">{t('nav.projects')}</Link></Empty> :
      <>
        <Card>
          <ol className="delivery-path">
            {stages.map(([key, Icon, label], i) => <li key={key}>
              <button type="button" onClick={() => void navigate(base + '/' + key)}>
                <span aria-hidden="true">0{i+1}</span><Icon size={20} />{t(label)}
              </button>
            </li>)}
          </ol>
        </Card>
        <Card title={t('nav.builds')} extra={<Button type="link" onClick={() => void navigate(base + '/builds')}>{english ? 'View all' : '查看全部'}</Button>}>
          <ProjectBuilds key={project.id} projectId={project.id} english={english} />
        </Card>
        <Card title={t('nav.deployments')} extra={<Link to={base + '/deployments'}>{english ? 'View deployments' : '查看部署'}</Link>}>
          {overview.isPending ? <Skeleton active /> : !summary ? <span>{english ? 'Deployment summary unavailable' : '暂无部署统计'}</span> :
            <dl className="delivery-stats">
              <div><dt>{english ? 'Deployments' : '部署记录'}</dt><dd>{summary.deployments}</dd></div>
              <div><dt>{english ? 'In progress' : '进行中'}</dt><dd>{summary.active_deployments}</dd></div>
              <div><dt>{english ? 'Failed' : '失败记录'}</dt><dd>{summary.failed_deployments}</dd></div>
              <div><dt>{t('nav.targets')}</dt><dd>{summary.runtime_targets}</dd></div>
            </dl>}
        </Card>
      </>}
  </div>
}
