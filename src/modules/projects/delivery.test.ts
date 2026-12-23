import { describe, expect, it } from 'vitest'
import { buildRequest, deliveryValues, type BuildForm } from './delivery'

const rule = { environment_id: 'dev', runtime_target_id: 'host' }
const form: BuildForm = {
  ...deliveryValues(),
  name: 'Web', source_repository_id: 'git', registry_credential_id: 'registry',
  image_repository: 'registry.example.com/team/web', context_path: '.', dockerfile_path: 'Dockerfile',
  target_platform: 'linux/arm64', timeout_seconds: 1800, max_concurrency: 1,
  allowed_refs: ' refs/heads/main,\nrefs/tags/v1 ', auto_create_release: true, automatic_deployments: [rule],
}

describe('Git delivery form', () => {
  it('sends selected targets with a release, without UI flags or an empty health check', () => {
    const body = buildRequest(form, true)
    expect(body.allowed_refs).toEqual(['refs/heads/main', 'refs/tags/v1'])
    expect(body.automatic_deployments).toEqual([rule])
    expect(body).not.toHaveProperty('checkHealth')
    expect(body.release_runtime_spec).not.toHaveProperty('health_check')
    expect(form.release_runtime_spec?.health_check).toBeDefined()
  })
  it('distinguishes removal from an update by a developer without maintenance rights', () => {
    expect(buildRequest({ ...form, auto_create_release: false }, true).automatic_deployments).toEqual([])
    expect(buildRequest({ ...form, automatic_deployments: [] }, true).automatic_deployments).toEqual([])
    expect(buildRequest(form, false)).not.toHaveProperty('automatic_deployments')
  })
  it('preserves argument boundaries, port protocol and exact memory bytes', () => {
    const spec = deliveryValues().release_runtime_spec
    spec.health_check.command = ['/srv', 'check', 'two words']
    spec.ports = [{ name: 'http', protocol: 'tcp', container_port: 8080 }]
    spec.resources.memory_bytes += 1
    expect(buildRequest({ ...form, checkHealth: true, release_runtime_spec: spec }, true).release_runtime_spec).toEqual(spec)
  })
})

it('keeps stage rules attached to names after moving a pair', () => {
  const checks = [{name:'lint',when:'tag' as const}, {name:'test',parallel:true,retries:2}]
  const body = buildRequest({...form,approval:true,checks},true)
  expect(body.pipeline?.checks).toEqual(['lint','test'])
  expect(body.pipeline?.rules?.test).toEqual({parallel:true,retries:2})
  const values = deliveryValues({release_runtime_spec:deliveryValues().release_runtime_spec,automatic_deployments:[],pipeline:body.pipeline!})
  expect(values.approval).toBe(true)
  expect(values.checks).toEqual(checks)
})

it('preserves a custom wave and combined trigger and name conditions', () => {
  const checks = [{name:'test',include:'main,qa/*',exclude:'qa/private/*',sources:'manual,webhook'}, {name:'lint',parallel:true}, {name:'docs',parallel:true}]
  const body = buildRequest({...form,checks,limit:3},true)
  const values = deliveryValues({release_runtime_spec:deliveryValues().release_runtime_spec,automatic_deployments:[],pipeline:body.pipeline!})
  expect(values.limit).toBe(3)
  expect(values.checks).toEqual(checks)
})
