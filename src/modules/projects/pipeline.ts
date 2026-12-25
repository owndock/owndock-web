import type { components } from '../../shared/api/generated/schema'

type Build = components['schemas']['Build']
type State = 'wait' | 'process' | 'finish' | 'error'

export function pipelineStages(status: Build['status'], failure: Build['failure_category'], expected: number, deployments: string[], english: boolean, checks: string[] = [], messages: string[] = []) {
  const titles = english ? ['Queue', 'Checkout', 'Build image', 'Push image'] : ['排队', '拉取代码', '构建镜像', '推送镜像']
  const active = ['queued', 'checking_out', 'building', 'pushing'].indexOf(status)
  const failed = failure?.startsWith('registry_') ? 3
    : failure?.startsWith('build_') ? 2
      : failure && ['checkout_failed', 'repository_authentication', 'repository_unreachable', 'revision_not_found'].includes(failure) ? 1 : -1
  const stages = titles.map((title, i): { title: string; status: State } => {
    if (status === 'succeeded') return { title, status: 'finish' }
    const current = status === 'failed' ? failed : active
    return { title, status: i < current ? 'finish' : i > current ? 'wait' : status === 'failed' ? 'error' : 'process' }
  })
  if (checks.length) {
    const results = new Map<string, string>()
    for (const message of messages) {
      const match = /^check ([a-z][a-z0-9_-]{0,62}) (started|passed|failed|skipped)$/.exec(message)
      if (match) results.set(match[1]!, match[2]!)
    }
    const checking = status === 'building' || status === 'pushing'
    const failedCheck = checks.some(name => results.get(name) === 'failed')
    const passed = status === 'succeeded' || checks.every(name => ['passed','skipped'].includes(results.get(name) ?? ''))
    if (failedCheck || failure === 'check_failed' || (checking && !passed)) {
      stages[0]!.status = stages[1]!.status = 'finish'
      stages[2]!.status = stages[3]!.status = 'wait'
    }
    const steps = checks.map((name): { title: string; status: State } => {
      const result = results.get(name)
      if (result === 'skipped') return {title:name + (english ? ' · Skipped' : ' · 已跳过'),status:'finish'}
      const state = passed || result === 'passed' ? 'finish' : result === 'failed' ? 'error'
        : result === 'started' && checking ? 'process' : 'wait'
      return { title: name, status: state }
    })
    if (!failedCheck && failure === 'check_failed') steps.push({ title: english ? 'Check failed' : '检查失败', status: 'error' })
    if (checking && !passed && !results.size) steps.push({ title: english ? 'Checks / build' : '检查与构建中', status: 'process' })
    stages.splice(2, 0, ...steps)
  }
  if (expected > 0) {
    const broken = deployments.some(value => value === 'failed' || value === 'canceled')
    const complete = deployments.length >= expected && deployments.every(value => value === 'succeeded')
    stages.push({ title: english ? 'Deploy' : '自动部署', status: status !== 'succeeded' ? 'wait' : broken ? 'error' : complete ? 'finish' : deployments.length ? 'process' : 'wait' })
  }
  return stages
}

type Deployment = components['schemas']['ProjectDeployment']
type Target = Pick<Deployment, 'environment_id' | 'runtime_target_id'>

// Count each configured destination once, even if the API returns a retry.
export function destinationRuns<T extends Target & Pick<Deployment, 'source_build_id' | 'created_at' | 'status'>>(
  buildId: string, rules: Target[], records: T[],
) {
  const latest = new Map<string, T>()
  const key = (target: Target) => JSON.stringify([target.environment_id, target.runtime_target_id])
  for (const record of records) {
    if (record.source_build_id !== buildId) continue
    const previous = latest.get(key(record))
    if (!previous || Date.parse(previous.created_at) < Date.parse(record.created_at)) latest.set(key(record), record)
  }
  return rules.map(rule => latest.get(key(rule)))
}

export function historyRows<T extends Pick<Build, 'id' | 'application_id' | 'status' | 'trigger_source' | 'revision' | 'created_at'>>(
  builds: T[], filters: URLSearchParams,
) {
  const term = filters.get('q')?.trim().toLowerCase()
  return builds.filter(b => {
    for (const field of ['application_id', 'status', 'trigger_source'] as const) {
      if (filters.get(field) && filters.get(field) !== b[field]) return false
    }
    return !term || [b.id, b.revision.commit_sha, b.revision.ref].some(value => value.toLowerCase().includes(term))
  }).sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at))
}

export function buildDuration(start?: string, end?: string) {
  if (!start || !end) return '—'
  const seconds = Math.round((Date.parse(end) - Date.parse(start)) / 1000)
  if (!Number.isFinite(seconds) || seconds < 0) return '—'
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2,'0')).join(':')
}

type LogLine = Pick<components['schemas']['BuildLogEntry'], 'stage'|'message'|'created_at'>

export function stageActivity(entries: LogLine[]) {
  const counts = new Map<string, {count:number;last:string}>()
  for (const entry of entries) {
    const add = (key:string) => counts.set(key,{count:(counts.get(key)?.count ?? 0)+1,last:entry.created_at})
    add(entry.stage)
    if (entry.stage === 'check') {
      const match = /^(?:\[([^\]]+)\]|check ([^ ]+)) /.exec(entry.message)
      if (match) add('check:'+(match[1] ?? match[2]))
    }
  }
  return counts
}
