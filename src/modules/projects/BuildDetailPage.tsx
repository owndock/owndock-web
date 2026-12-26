import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Descriptions, Empty, Input, Space, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'

import { approveBuild, cancelBuild, readBuildLogs, retryBuild } from './api'
import { buildAdvice, buildDuration, destinationRuns, pipelineStages, stageActivity } from './pipeline'
import { applicationsQuery, buildQuery, deploymentsQuery, environmentsQuery, targetsQuery } from './queries'
import { useProjectAccess } from './access'
import { formatReleaseReference } from './releaseReference'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import { enumLabel } from '../../shared/ui/enumLabel'

export function BuildDetailPage() {
  const { projectId, buildId } = useParams()
  const navigate = useNavigate()
  const { search } = useLocation()
  const [stage, setStage] = useState<string>()
  const [wrapLines, setWrapLines] = useState(true)
  const output = useRef<HTMLDivElement>(null)
  const [follow,setFollow] = useState(false)
  const [keyword, setKeyword] = useState('')
  const access = useProjectAccess(projectId ?? '')
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const build = useQuery({ ...buildQuery(projectId ?? '', buildId ?? ''), enabled: Boolean(projectId && buildId) })
  const applications = useQuery({ ...applicationsQuery(projectId ?? ''), enabled: Boolean(projectId) })
  const automatic = build.data?.status === 'succeeded' && Boolean(build.data.configuration_snapshot.automatic_deployments?.length)
  const rules = build.data?.configuration_snapshot.automatic_deployments ?? []
  const environments = useQuery({ ...environmentsQuery(projectId ?? ''), enabled: automatic })
  const targets = useQuery({ ...targetsQuery(projectId ?? ''), enabled: automatic })
  const deployments = useQuery({
    ...deploymentsQuery(projectId ?? ''),
    enabled: automatic,
    refetchInterval: (query) => {
      const matches = destinationRuns(buildId ?? '', rules, query.state.data ?? [])
      const recovering = query.state.data?.some(r => r.operation === 'rollback' && matches.some(d => d && d.id === r.source_deployment_id) && !['succeeded', 'failed', 'canceled'].includes(r.status))
      if (recovering || matches.some(d => d && ['failed', 'canceled'].includes(d.status) && Date.now() - Date.parse(d.updated_at ?? d.created_at) < 120000)) return 5000
      return matches.some(d => !d || !['succeeded','failed','canceled'].includes(d.status)) ? 5000 : false
    },
  })
  const runs = destinationRuns(buildId ?? '', rules, deployments.data ?? [])
  const linked = runs.flatMap(d => d ? [d] : [])
  const approve = useMutation({
    mutationFn: () => approveBuild(projectId ?? '',buildId ?? ''),
    onSuccess: () => build.refetch(),
    onError: error => void message.error(error.message),
  })
  const cancel = useMutation({ mutationFn: () => cancelBuild(projectId ?? '', buildId ?? ''), async onSuccess() { await queryClient.invalidateQueries({ queryKey: ['build', projectId, buildId] }); void message.success(english ? 'Cancellation requested' : '已请求取消') }, onError(error) { void message.error(error.message) } })
  const retry = useMutation({ mutationFn: () => retryBuild(projectId ?? '', buildId ?? ''), onSuccess(item) { void navigate(`/projects/${projectId}/builds/${item.id}${search}`) }, onError(error) { void message.error(error.message) } })
  const exportCheck = useMutation({
    mutationFn: async (check: string) => {
      const lines: string[] = []
      let cursor: string | undefined
      for (;;) {
        const page = await readBuildLogs(projectId ?? '', buildId ?? '',cursor,check)
        for (const row of page.items) lines.push(row.created_at+' '+row.message+'\n')
        if (page.complete || !page.items.length || page.next_cursor === cursor) break
        cursor = page.next_cursor
      }
      const url = URL.createObjectURL(new Blob(lines,{type:'text/plain;charset=utf-8'}))
      const link = document.createElement('a')
      link.href=url
      link.download=String(buildId)+'-'+check+'.log'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url),1000)
    },
    onError: error => void message.error(error.message),
  })
  const logs = useInfiniteQuery({
    queryKey: ['build-logs', projectId, buildId],
    initialPageParam: '',
    queryFn: ({ pageParam }) => readBuildLogs(projectId ?? '', buildId ?? '', pageParam || undefined),
    getNextPageParam: (last, _pages, lastPageParam) => last.complete || last.next_cursor === lastPageParam ? undefined : last.next_cursor,
    enabled: Boolean(projectId && buildId),
    refetchInterval: (query) => query.state.data?.pages.at(-1)?.complete ? false : 2_000,
  })
  const entries = useMemo(() => {
    const values = logs.data?.pages.flatMap((page) => page.items) ?? []
    return [...new Map(values.map((entry) => [entry.sequence, entry])).values()].sort((left, right) => left.sequence - right.sequence)
  }, [logs.data])
  const activity = useMemo(() => stageActivity(entries), [entries])
  const stages = english ? { system: 'System', checkout: 'Checkout', check: 'Checks', build: 'Build', push: 'Push', release: 'Release' } : { system: '系统', checkout: '拉取代码', check: '流水线检查', build: '构建镜像', push: '推送镜像', release: '发布' }
  const needle = keyword.trim().toLowerCase()
  const visible = entries.filter(e => (!stage || e.stage === stage || (e.stage === 'check' && stage.startsWith('check:') &&
    (e.message.startsWith('['+stage.slice(6)+'] ') || e.message.startsWith('check '+stage.slice(6)+' ')))) && (!needle || e.message.toLowerCase().includes(needle))).slice(-2000)
  const tail = visible.at(-1)?.sequence
  useEffect(()=>{
    const node=output.current
    if (node && follow) node.scrollTop=node.scrollHeight
  },[follow,tail,wrapLines,stage,keyword])
  const lastLogPage = logs.data?.pages.at(-1)
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = logs
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [fetchNextPage, hasNextPage, isFetchingNextPage])
  if (!projectId || !buildId) return <Navigate to="/projects" replace />
  const item = build.data
  const canOperate = access.canDevelop
  const active = item && ['queued', 'checking_out', 'building', 'pushing'].includes(item.status)
  const pipeline = item?.configuration_snapshot.pipeline
  const advice = item?.status === 'failed' && buildAdvice(item.failure_category,english)
  const interrupted = linked.filter(d=>d.status==='failed' || d.status==='canceled').length
  const steps = item ? pipelineStages(item.status, item.failure_category, item.configuration_snapshot.automatic_deployments?.length ?? 0, linked.map(d => d.status), english, item.configuration_snapshot.pipeline?.checks, entries.filter(e => e.stage === 'check').map(e => e.message)) : []
  const buildIndex = steps.length - (item?.configuration_snapshot.automatic_deployments?.length ? 3 : 2)
  const keys = ['system', 'checkout', ...(pipeline?.checks ?? []).map(name => 'check:' + name)]
  // A check summary can precede the build until individual log records arrive.
  while (keys.length < buildIndex) keys.push('check')
  keys.push('build', 'push', 'release')
  const labels = {
    wait: english ? 'Waiting' : '等待中', process: english ? 'Running' : '进行中',
    finish: english ? 'Completed' : '已完成', error: english ? 'Failed' : '失败',
  }
  function selectStage(key: string) {
    setStage(key)
    setKeyword('')
    const destination = key === 'release' && automatic ? 'delivery-runs' : 'pipeline-logs'
    document.getElementById(destination)?.scrollIntoView({block:'start'})
  }
  return <div className="page-stack build-detail"><header className="page-heading"><div><Button type="link" icon={<ArrowLeft size={15} />} onClick={() => void navigate(`/projects/${projectId}/builds${search}`)}>{english ? 'Builds' : '构建'}</Button><p className="page-kicker">{english ? 'Build details' : '构建详情'}</p><Typography.Title>{buildId.slice(0, 16)}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'View build settings, source revision, and logs.' : '查看构建设置、代码版本和日志。'}</Typography.Paragraph></div><Space><Button icon={<RefreshCw size={15} />} loading={build.isFetching || logs.isFetching} onClick={() => void Promise.all([build.refetch(), logs.refetch(), ...(automatic ? [deployments.refetch()] : [])])}>{english ? 'Refresh' : '刷新'}</Button>{canOperate && active && <Button danger loading={cancel.isPending} onClick={() => modal.confirm({ title: english ? 'Cancel this Build?' : '取消此构建？', content: english ? 'The build will stop and clean up.' : '构建会停止并清理现场。', okButtonProps: { danger: true }, onOk: async () => { await cancel.mutateAsync() } })}>{english ? 'Cancel' : '取消'}</Button>}{canOperate && item?.status === 'failed' && <Button type="primary" loading={retry.isPending} onClick={() => modal.confirm({ title: english ? 'Retry this Build?' : '重试此构建？', content: english ? 'A new build will use the same settings and source revision.' : '新构建会使用相同的设置和代码版本。', onOk: () => retry.mutateAsync() })}>{english ? 'Retry' : '重试'}</Button>}</Space></header>
    {item && <Card title={english ? 'Pipeline' : '流水线进度'}>
      {advice && <Alert type="warning" showIcon title={advice} style={{marginBottom:16}}/>}
      {item.configuration_snapshot.pipeline?.approval && <Space wrap style={{marginBottom:16}}>
        <Tag color={item.approved_by ? 'green' : 'orange'}>{item.approved_by ? (english ? 'Approved' : '已批准') : item.status === 'queued' ? (english ? 'Awaiting approval' : '等待审批') : (english ? 'Not approved' : '未批准')}</Tag>
        <Typography.Text code>{item.revision.ref} · {item.revision.commit_sha.slice(0,12)}</Typography.Text>
        {item.approved_by && access.canMaintain && <Link to={`/audit-events?project_id=${projectId}&resource_id=${buildId}&action=build.approved`}>{english ? 'Approval record' : '查看审批记录'}</Link>}
        {!item.approved_by && item.status === 'queued' && access.canMaintain &&
          <Button type="primary" loading={approve.isPending} onClick={() => modal.confirm({
            title:english ? 'Approve this build?' : '批准本次构建？',
            content:item.revision.ref+' · '+item.revision.commit_sha,
            onOk:() => approve.mutateAsync(),
          })}>{english ? 'Approve build' : '批准构建'}</Button>}
      </Space>}
      <div className="od-progress" aria-live="polite">
        <progress max={steps.length} value={steps.filter(s => s.status === 'finish').length} />
        <strong>{steps.filter(s => s.status === 'finish').length} / {steps.length}</strong>
        {steps.some(s => s.status === 'error' || s.status === 'process') &&
          <Button size="small" onClick={() => selectStage(keys[steps.findIndex(s => s.status === 'error' || s.status === 'process')]!)}>
            {english ? 'Inspect active or failed stage' : '定位当前或失败阶段'}
          </Button>}
      </div>
      <ol id="pipeline-map" tabIndex={-1} className="od-flow"  aria-label={english ? 'Pipeline stages' : '流水线阶段'}>
        {steps.map(({title, status}, index) => {
          const key = keys[index]!
          const summary = activity.get(key)
          const parallel = key.startsWith('check:') && pipeline?.rules?.[key.slice(6)]?.parallel
          return <li key={key} data-status={status}>
            <button type="button" aria-pressed={stage === key} onClick={() => selectStage(key)}>
              <span>{String(index + 1).padStart(2, '0')} · {labels[status]}{parallel && (english ? ' · Parallel' : ' · 并行')}</span>
              <strong>{title}</strong>
              <small>{key==='release' && automatic
                ? (english ? 'Deployed ' : '已部署 ') + linked.filter(d=>d.status==='succeeded').length+'/'+rules.length
                : summary ? <>{summary.count}{english?' logs':' 条日志'} · <time dateTime={summary.last}>{Number.isFinite(Date.parse(summary.last)) ? new Date(summary.last).toLocaleTimeString(english?'en-GB':'zh-CN',{hour12:false}) : '—'}</time></>
                : english ? 'No logs yet' : '暂无日志'}</small>
            </button>
          </li>
        })}
      </ol>
    </Card>}
    {build.isError ? <Card><Empty description={build.error.message} /></Card> : item && <Card><Descriptions column={{ xs: 1, md: 2 }} items={[
      { key: 'duration', label: english ? 'Build duration' : '构建耗时', children: buildDuration(item.started_at, item.finished_at) },
      { key: 'queue', label: english ? 'Queue time' : '排队耗时', children: buildDuration(item.created_at, item.started_at) },
      ...(item.source_build_id ? [{ key: 'source', label: english ? 'Retry of' : '原构建', children: <Link to={`/projects/${projectId}/builds/${item.source_build_id}${search}`}>{item.source_build_id.slice(0,12)}</Link> }] : []),
      { key: 'status', label: english ? 'Status' : '状态', children: <Tag color={statusColor(item.status)}>{enumLabel(item.status, english)}</Tag> }, { key: 'trigger', label: english ? 'Trigger' : '触发来源', children: enumLabel(item.trigger_source, english) }, { key: 'application', label: english ? 'Application' : '应用', children: applications.data?.find(a => a.id === item.application_id)?.name ?? item.application_id }, { key: 'revision', label: english ? 'Revision' : '代码版本', children: <Typography.Text code copyable>{item.revision.commit_sha}</Typography.Text> }, { key: 'ref', label: 'Git ref', children: item.revision.ref }, { key: 'image', label: english ? 'Image repository' : '镜像仓库', children: item.configuration_snapshot.image_repository }, { key: 'platform', label: english ? 'Platform' : '平台', children: item.configuration_snapshot.target_platform }, { key: 'failure', label: english ? 'Failure' : '失败原因', children: enumLabel(item.failure_category, english) }, { key: 'created', label: english ? 'Created' : '创建时间', children: formatAppDateTime(item.created_at) }, { key: 'artifact', label: english ? 'Artifact' : '制品', children: item.artifact_id ? <Link to={`/projects/${projectId}/artifacts/${item.artifact_id}`}>{english ? 'View image digest' : '查看镜像摘要'}</Link> : '—' },
    ]} /></Card>}
    {automatic && item && <Card id="delivery-runs" title={english ? 'Automatic deployment' : '自动部署'}
      extra={<Space><Link to={`/monitoring?project_id=${projectId}&application_id=${item.application_id}&range=1h`}>{english ? 'Traffic and errors' : '请求与错误率'}</Link><Link to={`/monitoring/services/${item.application_id}?project_id=${projectId}&range=1h`}>{english ? 'Service monitoring' : '服务监控'}</Link></Space>}>
      {deployments.isError ? <Typography.Text type="danger">{deployments.error.message}</Typography.Text> :
        <Typography.Text>{english ? 'Deployed' : '部署成功'} {linked.filter(d => d.status === 'succeeded').length}/{rules.length}</Typography.Text>}
       {deployments.isSuccess && <Space wrap aria-live="polite">
         {interrupted>0 && <Tag color="error">{english?'Failed or canceled':'失败或取消'} · {interrupted}</Tag>}
         {rules.length>linked.length && <Tag>{english?'No deployment record yet':'暂无部署记录'} · {rules.length-linked.length}</Tag>}
         {linked.some(d=>!['failed','canceled','succeeded'].includes(d.status)) &&
           <Tag color="processing">{english?'In progress':'处理中'} · {linked.length-interrupted-linked.filter(d=>d.status==='succeeded').length}</Tag>}
       </Space>}
       {rules.map((rule, i) => {
        const d = runs[i]
        const recovery = d && deployments.data?.filter(r => r.operation === 'rollback' && r.source_deployment_id === d.id).at(-1)
        const wave = rules.filter(r => r.environment_id === rule.environment_id)
        const ordinal = wave.indexOf(rule) + 1
        return <div key={rule.environment_id + '/' + rule.runtime_target_id}><Space wrap>
        {wave.length > 1 && <Tag>{english ? 'Rolling update' : '滚动发布'} {ordinal}/{wave.length}</Tag>}
        <strong>{environments.data?.find(e => e.id === rule.environment_id)?.name ?? (english ? 'Environment' : '环境')} · {targets.data?.find(t => t.id === rule.runtime_target_id)?.name ?? (english ? 'Target' : '运行目标')}</strong>
        {!d ? <Tag>{deployments.isError ? '—' : english ? 'Waiting for deployment' : '等待部署'}</Tag> : <>
        <Tag color={statusColor(d.status)}>{enumLabel(d.status, english)}</Tag>
        {recovery && <Link to={`/projects/${projectId}/deployments?deployment_id=${recovery.id}`}><Tag color={statusColor(recovery.status)}>{english ? 'Rollback' : '回滚'} · {enumLabel(recovery.status, english)}</Tag></Link>}
        <Typography.Text code>{formatReleaseReference(d.release_image_digest, english)}</Typography.Text>
        <Typography.Text>{formatAppDateTime(d.created_at)}</Typography.Text>
        {d.failure_category && <Typography.Text type="danger">{enumLabel(d.failure_category, english)}</Typography.Text>}
        <Link to={`/projects/${projectId}/deployments?deployment_id=${d.id}`}>{english ? 'View deployment' : '查看部署'}</Link>
        <Link to={`/logs?${new URLSearchParams({ project_id: projectId, application_id: item.application_id, deployment_id: d.id })}`}>{english ? 'Runtime logs' : '运行日志'}</Link>
      </>}</Space></div>})}
    </Card>}
    <Card id="pipeline-logs" title={english ? 'Redacted Build logs' : '脱敏构建日志'} extra={<Space wrap><Button size="small" aria-pressed={follow} type={follow?'primary':'default'} onClick={()=>setFollow(!follow)}>{english?'Follow latest':'跟随最新日志'}</Button><Button size="small" aria-pressed={wrapLines} type={wrapLines ? 'primary' : 'default'} onClick={() => setWrapLines(value => !value)}>{english ? 'Wrap lines' : '自动换行'}</Button><Tag>{visible.length} / {entries.length}</Tag>{lastLogPage?.complete && <Tag color="success">{english ? 'Complete' : '已完成'}</Tag>}{logs.data?.pages.some((page) => page.truncated) && <Tag color="warning">{english ? 'Truncated' : '已截断'}</Tag>}</Space>}>
      <Space wrap style={{ marginBottom: 12 }}>
        <Select searchable allowClear style={{ width: 160 }} aria-label={english ? 'Log stage' : '日志阶段'} placeholder={english ? 'All stages' : '全部阶段'} value={stage} onChange={setStage}
          options={[...Object.entries(stages).map(([value, label]) => ({ value, label })),
            ...(item?.configuration_snapshot.pipeline?.checks ?? []).map(name => ({value:'check:'+name,label:stages.check+' · '+name}))]} />
        {stage?.startsWith('check:') && <Button loading={exportCheck.isPending} onClick={() => exportCheck.mutate(stage.slice(6))}>{english ? 'Download check log' : '下载阶段日志'}</Button>}
        <Input allowClear aria-label={english ? 'Search logs' : '搜索日志'} placeholder={english ? 'Search loaded logs' : '搜索已加载的日志'} value={keyword} onChange={e => setKeyword(e.target.value)} />
        <Typography.Text type="secondary">{english ? 'Showing' : '当前显示'} {visible.length} / {entries.length}{english ? ' loaded lines · latest 2,000 matches' : ' 条已加载日志 · 最多显示最近 2000 条'}</Typography.Text>
        {(stage || keyword) && <Button size="small" onClick={()=>{setStage(undefined);setKeyword('')}}>{english?'All logs':'全部日志'}</Button>}
        {item && <Button size="small" onClick={()=>{
          const map=document.getElementById('pipeline-map')
          map?.focus({preventScroll:true})
          map?.scrollIntoView({block:'start'})
        }}>{english?'Back to stages':'返回流水线阶段'}</Button>}
      </Space>
      <div ref={output} onScroll={e=>{
        const node=e.currentTarget
        if (follow && node.scrollHeight-node.scrollTop-node.clientHeight>24) setFollow(false)
      }} className="build-log-output" tabIndex={0} role="region" aria-label={english ? 'Build log output' : '构建日志内容'} data-wrap={wrapLines}>{visible.map((entry) => <div key={entry.sequence}><Typography.Text className="log-prefix">{String(entry.sequence).padStart(5, '0')} [{stages[entry.stage]}]</Typography.Text> <span>{entry.message}</span></div>)}{!logs.isPending && visible.length === 0 && <Empty description={logs.isError ? logs.error.message : (english ? 'No matching logs' : '暂无匹配日志')} />}</div></Card>
  </div>
}

function statusColor(value: string) { return value === 'succeeded' ? 'success' : value === 'failed' ? 'error' : ['queued', 'checking_out', 'building', 'pushing', 'canceling'].includes(value) ? 'processing' : 'default' }
