import { expect, it } from 'vitest'
import { buildAdvice, buildDuration, destinationRuns, historyRows, pipelineStages, stageActivity } from './pipeline'

it('does not report deployment success until every target succeeds', () => {
  for (const [states, result] of [
    [[], 'wait'], [['succeeded'], 'process'], [['succeeded','failed'], 'error'], [['succeeded','succeeded'], 'finish'],
  ] as const) expect(pipelineStages('succeeded', undefined, 2, [...states], false).at(-1)?.status).toBe(result)
})
it('distinguishes checkout from registry failures and leaves skipped steps waiting', () => {
  expect(pipelineStages('failed', 'repository_authentication', 1, [], true).map(s => s.status)).toEqual(['finish','error','wait','wait','wait'])
  expect(pipelineStages('failed', 'registry_push', 0, [], true).map(s => s.status)).toEqual(['finish','finish','finish','error'])
})

it('keeps missing destinations pending and ignores unrelated builds and stale attempts', () => {
  const rule = { environment_id: 'dev', runtime_target_id: 'one' }
  const run = { ...rule, source_build_id: 'a', created_at: '2026-01-01', status: 'failed' as const }
  const newer = { ...run, created_at: '2026-01-02', status: 'succeeded' as const }
  expect(destinationRuns('a', [rule, {...rule, runtime_target_id: 'two'}], [
    newer, run, {...newer, runtime_target_id: 'two', source_build_id: 'b'},
  ])).toEqual([newer, undefined])
})
it('combines Git search and filters without mutating cached history', () => {
  const first = { id: '1', application_id: 'app', status: 'failed' as const, trigger_source: 'webhook' as const,
    revision: { ref: 'refs/heads/Main', commit_sha: 'abc', source_repository_id: 'repo' }, created_at: '2026-01-01' }
  const rows = [first, {...first, id:'2', created_at:'2026-01-02'}]
  expect(historyRows(rows,new URLSearchParams('q=main&application_id=app&trigger_source=webhook&status=failed')).map(b=>b.id)).toEqual(['2','1'])
  expect(historyRows(rows,new URLSearchParams('q=ABC&status=succeeded'))).toEqual([])
  expect(rows[0]).toBe(first)
})
it('formats elapsed time and avoids negative or missing durations', () => {
  expect(buildDuration('2026-01-01T01:00:00Z','2026-01-01T02:00:03Z')).toBe('01:00:03')
  expect(buildDuration('2026-01-02','2026-01-01')).toBe('—')
  expect(buildDuration()).toBe('—')
})

it('stops at the failing Dockerfile check and leaves push and deployment pending', () => {
  const steps = pipelineStages('failed', 'check_failed', 1, [], false, ['lint', 'test'], ['check lint passed', 'check test failed'])
  expect(steps.map(s => s.status)).toEqual(['finish', 'finish', 'finish', 'error', 'wait', 'wait', 'wait'])
})

it('marks skipped conditions separately and tracks interleaved check outcomes', () => {
  const rows = pipelineStages('succeeded', undefined, 0, [], true, ['lint','test','docs'],
    ['check lint started','check test started','check test passed','check lint retry 1','check lint passed','check docs skipped'])
  expect(rows[4]).toEqual({title:'docs · Skipped',status:'finish'})
})

it('keeps parallel check activity and build output separate',()=>{
  const activity=stageActivity([
    {stage:'check',message:'check test started',created_at:'a'},
    {stage:'check',message:'[test] output',created_at:'b'},
    {stage:'check',message:'[test2] output',created_at:'c'},
    {stage:'build',message:'[test] image',created_at:'d'},
  ])
  expect(activity.get('check:test')).toEqual({count:2,last:'b'})
  expect(activity.get('check')?.count).toBe(3)
  expect(activity.get('build')?.count).toBe(1)
})

it('distinguishes push permission issues from Git access without guessing unknown errors',()=>{
  expect(buildAdvice('registry_authentication',false)).toContain('推送权限')
  expect(buildAdvice('repository_authentication',true)).toContain('Git')
  expect(buildAdvice('unknown',true)).toBeUndefined()
})
