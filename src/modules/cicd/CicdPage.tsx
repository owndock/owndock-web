import { useQuery } from '@tanstack/react-query'
import { Button, Card, Empty, Skeleton, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { Boxes, GitBranch, Hammer, PackageCheck, Rocket, Workflow } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useEffect } from 'react'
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
  const builds = useQuery(buildsQuery(projectId))
  if (builds.isPending) return <Skeleton active paragraph={{ rows: 2 }} />
  if (builds.isError) return <Empty description={builds.error.message}><Button onClick={() => void builds.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty>
  const rows = historyRows(builds.data, new URLSearchParams())
  const latest = rows[0]
  if (!latest) return <p className="delivery-note">{english ? 'No builds yet. Connect a Git repository and configure a pipeline.' : '还没有构建记录。请先接入 Git 仓库，再配置流水线。'}</p>
  const finished = rows.filter(row => row.status === 'succeeded' || row.status === 'failed').slice(0, 20)
  const rate = finished.length ? Math.round(100 * finished.filter(row => row.status === 'succeeded').length / finished.length) + '%' : '—'
  const running = rows.filter(row => !['succeeded', 'failed', 'canceled'].includes(row.status)).length
  return <>
    <dl className="delivery-stats">
      <div><dt>{english ? 'Latest build' : '最近构建'}</dt><dd>{statusTag(latest.status, english)}</dd></div>
      <div><dt>{english ? 'Queued or running' : '排队或构建中'}</dt><dd>{running}</dd></div>
      <div><dt>{english ? 'Success rate' : '构建成功率'} · {english ? 'last ' + finished.length : '近 ' + finished.length + ' 次'}</dt><dd>{rate}</dd></div>
      <div><dt>{english ? 'Latest duration' : '最近构建耗时'}</dt><dd>{buildDuration(latest.started_at, latest.finished_at)}</dd></div>
    </dl>
    <div className="delivery-recent">
      {rows.slice(0, 4).map(row => <Link key={row.id} to={`/projects/${projectId}/builds/${row.id}`}>
        <code>{row.revision.commit_sha.slice(0, 8)}</code>
        <span>{row.revision.ref.replace(/^refs\/heads\//, '')}</span>
        <time dateTime={row.created_at}>{formatAppDateTime(row.created_at)}</time>
        {statusTag(row.status, english)}
      </Link>)}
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
          <ProjectBuilds projectId={project.id} english={english} />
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
