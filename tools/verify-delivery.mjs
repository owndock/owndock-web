// Read-only verification of two Git releases and the rollback that follows them.
import assert from 'node:assert/strict'
import process from 'node:process'

function required(key) {
  const value = process.env[key]
  assert(value, 'Missing ' + key)
  return value
}
const origin = new URL(required('OWNDOCK_API_URL'))
assert(!origin.username && !origin.password && (origin.protocol === 'https:' ||
  (origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname))))
const project = required('OWNDOCK_PROJECT_ID')
const prefix = '/projects/' + encodeURIComponent(project)
const token = required('OWNDOCK_ACCESS_TOKEN')
async function get(path) {
  const response = await fetch(new URL('/api/v1' + path, origin), {
    redirect: 'error', headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000),
  })
  assert(response.ok, path.split('?')[0] + ' returned ' + response.status)
  return response.json()
}
async function deployment(key) {
  const d = await get(prefix + '/deployments/' + encodeURIComponent(required(key)))
  assert.equal(d.project_id, project)
  assert.equal(d.status, 'succeeded')
  assert.match(d.release_image_digest, /@sha256:[a-f0-9]{64}$/)
  return d
}
const stable = await deployment('OWNDOCK_STABLE_DEPLOYMENT')
const fault = await deployment('OWNDOCK_FAULT_DEPLOYMENT')
const rollback = await deployment('OWNDOCK_ROLLBACK_DEPLOYMENT')
for (const d of [fault, rollback]) {
  for (const key of ['application_id', 'environment_id', 'runtime_target_id']) assert.equal(d[key], stable[key])
}
assert.notEqual(stable.release_image_digest, fault.release_image_digest)
assert.equal(rollback.operation, 'rollback')
assert.equal(rollback.source_deployment_id, fault.id)
assert.equal(rollback.release_id, stable.release_id)
assert.equal(rollback.release_image_digest, stable.release_image_digest)
const scope = new URLSearchParams({
  project_id: project, application_id: stable.application_id, environment_id: stable.environment_id,
  from: stable.created_at, to: required('OWNDOCK_WINDOW_END'),
})
const commits = new Set()
const releases = []
for (const d of [stable, fault, rollback]) {
  const logs = await get('/logs?' + scope + '&limit=5&deployment_id=' + encodeURIComponent(d.id))
  assert(logs.events.some(e => e.deployment_id === d.id), 'Missing scoped runtime logs')
  const row = { deployment: d.id, digest: d.release_image_digest, operation: d.operation }
  if (d !== rollback) {
    assert.equal(d.trigger_source, 'automatic')
    const path = prefix + '/builds/' + encodeURIComponent(d.source_build_id)
    const b = await get(path)
    assert.equal(b.status, 'succeeded')
    assert.equal(b.trigger_source, 'webhook')
    assert(b.artifact_id)
    assert.equal(b.artifact_id, d.source_artifact_id)
    const artifact = await get(prefix + '/artifacts/' + encodeURIComponent(b.artifact_id))
    assert.equal(artifact.build_id, b.id)
    assert.equal(artifact.origin, 'owndock_build')
    assert.equal(artifact.image_digest, d.release_image_digest)
    assert.equal(artifact.release_id, d.release_id)
    assert.equal(b.application_id, stable.application_id)
    assert.equal(b.configuration_snapshot.image_repository, d.release_image_digest.split('@')[0])
    assert((await get(path + '/logs?limit=200')).items.length > 0)
    row.commit = b.revision.commit_sha
    commits.add(row.commit)
  }
  releases.push(row)
}
assert.equal(commits.size, 2)
const route = (await get(prefix + '/application-routes')).items.find(r =>
  r.application_id === stable.application_id && r.observation?.deployment_id === rollback.id && r.status === 'ready')
assert(route, 'Rollback is not the active domain route')
const metrics = await get('/monitoring/query?' + scope + '&step=15s')
assert(metrics.summary?.request_count > 0 && metrics.summary?.error_count > 0)
for (const metric of ['request_rate', 'error_rate', 'latency_p95', 'cpu_usage', 'memory_usage']) {
  assert(metrics.series.some(s => s.metric === metric && s.points.length), 'Missing ' + metric)
}
const incident = '/alerts/' + encodeURIComponent(required('OWNDOCK_INCIDENT_ID'))
const alert = await get(incident)
assert.equal(alert.project_id, project)
assert.equal(alert.application_id, stable.application_id)
assert.equal(alert.environment_id, stable.environment_id)
assert.equal(alert.evidence.metric, 'error_rate')
assert(Date.parse(alert.opened_at) >= Date.parse(fault.created_at))
assert(Date.parse(alert.opened_at) <= Date.parse(rollback.created_at))
assert.equal(alert.status, 'resolved')
const deliveries = (await get(incident + '/deliveries')).items
for (const event of ['opened', 'recovered']) {
  assert(deliveries.some(d => d.event === event && d.status === 'delivered'), 'Missing notification ' + event)
}
console.log(JSON.stringify({ releases, hostname: route.hostname, metrics: metrics.summary, incident: alert.id }, null, 2))
