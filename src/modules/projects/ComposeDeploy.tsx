import { Link } from 'react-router-dom'
import { useProjectAccess } from './access'
import { Alert, Button, Input, Modal, Popconfirm, Space, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { listReleases, type CreateProjectDeploymentRequest } from './api'
import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import { applicationsQuery, environmentsQuery, targetsQuery, deploymentsQuery } from './queries'
import { mergeBindings, parseCompose } from './compose'

type Step = { createVolumes: string[]; createNetworks: string[]; name: string; image: string; request: CreateProjectDeploymentRequest }

export function ComposeDeploy({ projectId, english }: { projectId: string; english: boolean }) {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState('')
  const [env, setEnv] = useState<string>()
  const [target, setTarget] = useState<string>()
  const [plan, setPlan] = useState<Step[]>([])
  const [events, setEvents] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [key,setKey] = useState('')
  const [pages,setPages] = useState<string[]>([])
  const before = pages.at(-1) ?? ''
  const access = useProjectAccess(projectId)
  async function follow(id:string,action:'retry'|'rollback'){
    setBusy(true)
    reset()
    try {
      const {data,error,response} = await apiClient.POST('/api/v1/projects/{project_id}/deployments/compose/actions',{
        params:{path:{project_id:projectId},header:{'Idempotency-Key':crypto.randomUUID()}},body:{id,action},
      })
      if (!data) throw createApiError(error,response)
      setPages([])
      await client.invalidateQueries({queryKey:['compose-jobs',projectId]})
    } catch(e){setError(e instanceof Error ? e.message : (english ? 'Request failed' : '操作失败'))}
    finally{setBusy(false)}
  }
  const jobs = useQuery({
    enabled: open,
    queryKey: ['compose-jobs', projectId, before],
    refetchInterval: q => q.state.data?.some(j => j.status === 'running') ? 3000 : 30000,
    queryFn: async () => {
      const {data,error,response} = await apiClient.GET('/api/v1/projects/{project_id}/deployments/compose',{params:{path:{project_id:projectId},query:{before}}})
      if (!data) throw createApiError(error,response)
      return data.items
    },
  })
  const client = useQueryClient()
  const apps = useQuery(applicationsQuery(projectId)).data ?? []
  const environments = useQuery(environmentsQuery(projectId)).data ?? []
  const targets = useQuery(targetsQuery(projectId)).data ?? []
  const history = useQuery(deploymentsQuery(projectId))
  const deployments = history.data ?? []
  function reset() { setPlan([]); setError(''); setEvents([]) }
  async function preview() {
    if (!env || !target) return
    reset()
    setBusy(true)
    try {
      const steps: Step[] = []
      for (const service of parseCompose(source)) {
        const app = apps.find(a => a.name === service.name)
        if (!app) throw Error(service.name)
        const matches = (await listReleases(projectId, app.id)).filter(r => r.image_digest === service.image && (!service.release || service.release === r.id))
        if (matches.length !== 1 || !matches[0]) throw Error(service.name + ' · image')
        const release = matches[0]
        const environment = environments.find(e => e.application_id === app.id && e.name === env)
        if (!environment || environment.stage !== 'development' || release.runtime_spec.environment_keys.some(k => !environment.variable_keys.includes(k))) throw Error(service.name + ' · environment')
        const previous = deployments.filter(d => d.application_id === app.id && d.environment_id === environment.id && d.runtime_target_id === target && d.status === 'succeeded').sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]
        steps.push({ createVolumes:service.createVolumes,createNetworks:service.createNetworks,name: service.name, image: service.image, request: { application_id: app.id, environment_id: environment.id, runtime_target_id: target, release_id: release.id, bindings:mergeBindings(previous?.bindings,service.bindings) } })
      }
      setKey(crypto.randomUUID())
      setPlan(steps)
    } catch (e) {
      setError((english ? 'Check the service name, unique release digest, variables and supported fields. ' : '请检查应用名、唯一版本摘要、环境变量和支持的字段。') + (e instanceof Error ? e.message.split('\n')[0]?.slice(0, 100) : ''))
    } finally { setBusy(false) }
  }
  async function run() {
    setBusy(true)
    setError('')
    try {
      if (!env || !target) return
      const { data,error,response } = await apiClient.POST('/api/v1/projects/{project_id}/deployments/compose',{
        params:{path:{project_id:projectId},header:{'Idempotency-Key':key}},
        body:{environment_id:plan[0]!.request.environment_id,runtime_target_id:target,
          create_volumes:[...new Set(plan.flatMap(s=>s.createVolumes))],
          create_networks:[...new Set(plan.flatMap(s=>s.createNetworks))],
          steps:plan.map(({request:r})=>({ application_id:r.application_id,environment_id:r.environment_id,release_id:r.release_id,bindings:r.bindings ?? {} }))},
      })
      if (!data) throw createApiError(error,response)
      setPlan([])
      setEvents([english ? 'Running in background. You can close this page.' : '已在后台执行，可以关闭页面。'])
      void jobs.refetch()
      void client.invalidateQueries({queryKey:deploymentsQuery(projectId).queryKey})
    } catch (e) { setError(e instanceof Error ? e.message : (english ? 'Submission failed' : '提交失败')) }
    finally { setBusy(false) }
  }
  const locked = busy || !!plan.length
  return <>
    <Button onClick={() => { reset(); setOpen(true) }}>{english ? 'Compose deployment' : '多服务部署'}</Button>
    <Modal title={english ? 'Compose deployment' : '多服务部署'} open={open} width={720} closable={!busy} mask={{ closable: !busy }} keyboard={!busy} onCancel={() => setOpen(false)}
      footer={plan.length ? <Space wrap><Button disabled={busy} onClick={reset}>{english ? 'Edit' : '返回编辑'}</Button><Button type="primary" loading={busy} onClick={run}>{english ? 'Deploy in order' : '按顺序部署'}</Button></Space> :
        <Button type="primary" loading={busy} disabled={!env || !target || !source || !history.isSuccess || !apps.length} onClick={preview}>{english ? 'Preview order' : '预览部署顺序'}</Button>}>
      <Space orientation="vertical" style={{ width: '100%' }}>
        {jobs.isError && <Alert type="error" title={jobs.error.message} />}
        <strong>{english ? 'Run history' : '编排历史'}</strong>
        <div className="compose-history">
          {jobs.data?.map(j => <details key={j.id} style={{paddingBlock:6}}>
            <summary style={{cursor:'pointer'}}>{new Date(j.started).toLocaleString(english ? 'en-US' : 'zh-CN')} · {english ? j.action || 'deploy' : j.action==='retry' ? '重试' : j.action==='rollback' ? '整体回滚' : '部署'} · {english ? j.status : j.status==='running' ? '执行中' : j.status==='failed' ? '失败' : '完成'} · {j.completed}/{j.plan.steps.length}</summary>
            <div>{j.id.slice(0,8)} {j.parent && ' ← '+j.parent.slice(0,8)} · {environments.find(e=>e.id===j.plan.environment_id)?.name} / {targets.find(t=>t.id===j.plan.runtime_target_id)?.name}</div>
            {j.failure && <Alert type="warning" title={english ? j.failure : j.failure==='permission' ? '权限已变更' : j.failure==='superseded' ? '已有更新部署' : j.failure==='resource' ? '资源准备失败' : '部署未完成，请检查部署详情'} />}
            {j.plan.steps.map((step,i)=><div key={step.application_id}>{i+1}. {apps.find(a=>a.id===step.application_id)?.name ?? step.application_id.slice(0,8)} · {step.release_id.slice(0,8)} {j.deployments[i] && <Link to={'/projects/'+projectId+'/deployments?deployment_id='+j.deployments[i]}>{english ? 'View deployment' : '查看部署'}</Link>}</div>)}
            {j.can_retry && <Button disabled={busy} onClick={()=>void follow(j.id,'retry')}>{english ? 'Resume from failure' : '从失败处重试'}</Button>}
            {j.can_rollback && access.canMaintain && <Popconfirm title={english ? 'Restore prior releases and mounts in reverse order? Volume data stays unchanged.' : '按逆序恢复此前的版本和挂载？卷内数据不会回退。'} onConfirm={()=>follow(j.id,'rollback')}>
              <Button danger disabled={busy}>{english ? 'Roll back run' : '整体回滚'}</Button>
            </Popconfirm>}
          </details>)}
        </div>
        <Space>
          {!!before && <Button onClick={()=>setPages(old=>old.slice(0,-1))}>{english ? 'Newer' : '上一页'}</Button>}
          {jobs.data?.length===20 && <Button onClick={()=>setPages(old=>[...old,jobs.data?.at(-1)?.id ?? before])}>{english ? 'Older' : '下一页'}</Button>}
        </Space>
        <Typography.Text>{english ? 'Declare named volumes and networks at the top level. Use external: true for existing resources. Mount under /data or /mnt with :ro or :rw.' : '在顶层声明卷和网络。已有资源请设置 external: true。卷可挂到 /data 或 /mnt 下，支持 :ro 和 :rw。'}</Typography.Text>
        <Typography.Text>{english ? 'Development only. Use existing app names, immutable image digests and optional depends_on lists. Use x-owndock-release for duplicate digests. Reuses the last successful volume and network bindings.' : '仅限开发环境。服务名使用已有应用名，image 填写版本的完整镜像摘要，可用 depends_on 列出依赖。摘要重复时用 x-owndock-release 指定版本 ID。沿用上次成功部署的卷和网络。'}</Typography.Text>
        <div className="compose-targets">
          <Select remote={{ kind: 'environments', project: projectId }} eligibility="compose" aria-label={english ? 'Development environment' : '开发环境'} disabled={locked} placeholder={english ? 'Development environment' : '开发环境'} value={env} onChange={setEnv} options={[...new Set(environments.filter(e => e.stage === 'development').map(e => e.name))].map(name => ({ value:name,label:name }))} />
          <Select remote={{ kind: 'targets', project: projectId }} eligibility="ready" aria-label={english ? 'Target' : '部署目标'} disabled={locked} placeholder={english ? 'Target' : '部署目标'} value={target} onChange={setTarget} options={targets.filter(t => t.status === 'ready').map(t => ({ value:t.id,label:t.name }))} />
        </div>
        <Input.TextArea className="code-editor" aria-label={english ? 'Compose configuration' : 'Compose 配置'} spellCheck={false} rows={8} maxLength={32768} disabled={locked} value={source} onChange={e => { reset(); setSource(e.target.value) }} placeholder={'services:\n  api:\n    image: registry.example.com/team/api@sha256:…\n  web:\n    image: registry.example.com/team/web@sha256:…\n    depends_on: [api]'} />
        {plan.map((s,i) => <div key={s.name}>{i+1}. {s.name} · {s.image.slice(-12)}<br/>{[...(s.request.bindings?.networks ?? []),...(s.request.bindings?.volumes ?? []).map(v=>v.volume+' → '+v.path+(v.read_only?' (ro)':''))].join(' · ')}</div>)}
        {!!plan.length && <Alert type="warning" title={english ? 'Runs in background. On failure, earlier deployments stay active.' : '任务在后台运行。中途失败会停止后续部署，之前成功的服务会继续运行。'} />}
        {events.map((s,i) => <div key={i}>{s}</div>)}
        {error && <Alert type="error" title={error} />}
      </Space>
    </Modal>
  </>
}
