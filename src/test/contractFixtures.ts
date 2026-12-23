import { HttpResponse, http } from 'msw'

import type { components } from '../shared/api/generated/schema'

const apiUrl = (path: string) => new URL(path, globalThis.location?.origin ?? 'http://localhost').toString()

export const identityFixture: components['schemas']['IdentityUser'] = {
  id: 'user-owner-1',
  organization_id: 'organization-1',
  display_name: 'Owner Operator',
  email: 'owner@example.test',
  role: 'owner',
}

export const projectFixture: components['schemas']['Project'] = {
  id: 'project-1',
  organization_id: 'organization-1',
  name: 'Payments API',
  created_by: identityFixture.id,
  created_at: '2026-10-02T08:00:00Z',
}

export const projectMemberFixture: components['schemas']['ProjectMember'] = {
  project_id: projectFixture.id,
  user_id: 'user-member-2',
  email: 'developer@example.test',
  role: 'developer',
  version: 2,
  created_by: identityFixture.id,
  created_at: '2026-10-02T08:00:00Z',
  updated_by: identityFixture.id,
  updated_at: '2026-10-02T08:30:00Z',
}

export const externalArtifactFixture: components['schemas']['Artifact'] = {
  id: 'artifact-external-1',
  project_id: projectFixture.id,
  application_id: 'application-1',
  origin: 'external',
  producer: 'github-actions/team/service',
  producer_verification: 'declared',
  registry_credential_id: 'registry-1',
  image_repository: 'registry.example.com/team/service',
  image_digest: `registry.example.com/team/service@sha256:${'b'.repeat(64)}`,
  target_platform: 'linux/amd64',
  release_runtime_spec: { ports: [], environment_keys: [], resources: { cpu_milli: 500, memory_bytes: 268435456 } },
  automatic_deployments: [],
  release_status: 'available',
  version: 1,
  created_at: '2026-10-02T09:00:00Z',
}

export const sessionFixture: components['schemas']['SessionSummary'] = {
  id: 'session-current-1',
  created_at: '2026-10-02T08:00:00Z',
  expires_at: '2026-10-03T08:00:00Z',
  current: true,
}

export const organizationUserFixture: components['schemas']['OrganizationUser'] = {
  id: 'user-member-2',
  organization_id: 'organization-1',
  display_name: 'Team Member',
  email: 'member@example.test',
  role: 'viewer',
  status: 'active',
  created_at: '2026-10-02T08:00:00Z',
}

export const alertRuleFixture: components['schemas']['AlertRule'] = {
  id: 'alert-rule-1', organization_id: 'organization-1', project_id: projectFixture.id,
  name: 'High error rate', description: 'Error budget signal', enabled: true, severity: 'critical',
  metric: 'error_rate', comparator: 'gte', threshold: 0.05, for: '5m', no_data_state: 'alerting', version: 3,
  created_by: identityFixture.id, updated_by: identityFixture.id,
  created_at: '2026-10-02T08:00:00Z', updated_at: '2026-10-02T08:30:00Z',
}

export const runtimeInventoryFixture: components['schemas']['RuntimeInventoryState'] = {
  observation_id: 'observation-1', organization_id: 'organization-1', managed_host_id: 'host-1', runtime_target_id: 'target-1',
  kind: 'container', runtime_id: 'container-1', name: 'payments-api', managed: true, project_id: projectFixture.id, deployment_id: 'deployment-1',
  container: { image_digest: 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', state: 'running', health: 'healthy', exit_code: 0, oom_killed: false },
  ports: [], mounts: [], networks: [], observed_at: '2026-10-02T09:00:00Z', schema_version: 1, presence: 'present',
  first_seen_at: '2026-10-02T08:00:00Z', last_seen_at: '2026-10-02T09:00:00Z', reconciled_at: '2026-10-02T09:00:00Z', generation: 2,
}

export const internalRegistryInfoFixture: components['schemas']['InternalRegistryInfo'] = {
  enabled: true,
  server: 'registry.example.com',
  namespace: `projects/${projectFixture.id}`,
  credential_ttl_seconds: 900,
  token_ttl_seconds: 300,
}

export const internalRegistryCredentialFixture: components['schemas']['InternalRegistryCredential'] = {
  server: 'registry.example.com',
  namespace: `projects/${projectFixture.id}`,
  repository: `projects/${projectFixture.id}/team/api`,
  username: 'owndock_grant-1',
  password: 'temporary-registry-password-000000000000',
  actions: ['pull', 'push'],
  expires_at: '2026-10-03T01:15:00Z',
}

export const internalRegistryImageFixture: components['schemas']['InternalRegistryImage'] = {
  event_id: 'registry-event-1',
  repository: `projects/${projectFixture.id}/team/api`,
  digest: 'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
  media_type: 'application/vnd.oci.image.manifest.v1+json',
  tag: 'release-1',
  size: 512,
  pushed_by: 'owndock_grant-1',
  pushed_at: '2026-10-03T01:59:59Z',
  received_at: '2026-10-03T02:00:00Z',
}

export const importedInternalRegistryImageFixture: components['schemas']['InternalRegistryImage'] = {
  ...internalRegistryImageFixture,
  application_id: 'application-1',
  artifact_id: 'artifact-1',
  imported_at: '2026-10-03T02:01:00Z',
}

export function apiErrorFixture(code: string, message: string, requestId = 'request-fixture-1'): components['schemas']['ErrorResponse'] {
  return { error: { code, message, request_id: requestId } }
}

export const happyContractHandlers = [
  http.get(apiUrl('/api/v1/auth/me'), ({ request }) => {
    if (request.headers.get('Authorization') !== 'Bearer session-fixture-token') return HttpResponse.json(apiErrorFixture('unauthenticated', 'Authentication required'), { status: 401 })
    return HttpResponse.json(identityFixture, { headers: { 'X-Request-ID': 'identity-request-1' } })
  }),
  http.put(apiUrl('/api/v1/auth/me'), async ({ request }) => {
    const body = await request.json() as components['schemas']['UpdateIdentityProfileRequest']
    return HttpResponse.json({ ...identityFixture, display_name: body.display_name, ...(body.locale ? { locale: body.locale } : {}) }, { headers: { 'X-Request-ID': 'profile-request-1' } })
  }),
  http.get(apiUrl('/api/v1/projects'), () => HttpResponse.json({ items: [projectFixture] })),
  http.delete(apiUrl('/api/v1/projects/:projectId/members/:userId'), ({ params, request }) => {
    const expectedVersion = new URL(request.url).searchParams.get('expected_version')
    return params.projectId === projectFixture.id && params.userId === projectMemberFixture.user_id && expectedVersion === String(projectMemberFixture.version)
      ? new HttpResponse(null, { status: 204 })
      : HttpResponse.json(apiErrorFixture('version_conflict', 'Project member changed'), { status: 409 })
  }),
  http.post(apiUrl('/api/v1/projects/:projectId/artifacts'), async ({ params, request }) => {
    const body = await request.json() as components['schemas']['RegisterExternalArtifactRequest']
    return params.projectId === projectFixture.id && request.headers.get('Idempotency-Key') && body.image_digest === externalArtifactFixture.image_digest
      ? HttpResponse.json(externalArtifactFixture, { status: 201 })
      : HttpResponse.json(apiErrorFixture('invalid_request', 'Invalid external Artifact'), { status: 400 })
  }),
  http.get(apiUrl('/api/v1/auth/sessions'), () => HttpResponse.json({ items: [sessionFixture] }, { headers: { 'Cache-Control': 'no-store' } })),
  http.put(apiUrl('/api/v1/auth/password'), async ({ request }) => {
    const body = await request.json() as components['schemas']['PasswordChangeRequest']
    if (body.current_password !== 'current-password-1' || body.new_password !== 'replacement-password-2') {
      return HttpResponse.json(apiErrorFixture('invalid_credentials', 'Current password is incorrect'), { status: 401 })
    }
    return HttpResponse.json({ revoked_sessions: 2 }, { headers: { 'Cache-Control': 'no-store' } })
  }),
  http.post(apiUrl('/api/v1/auth/invitations:accept'), async ({ request }) => {
    const body = await request.json() as components['schemas']['AcceptUserInvitationRequest']
    if (body.token !== 'invitation-token-fixture-1234567890' || body.display_name !== 'Viewer User' || body.password !== 'replacement-password-2') {
      return HttpResponse.json(apiErrorFixture('invitation_invalid', 'Invitation is invalid'), { status: 401 })
    }
    return HttpResponse.json({ access_token: 'viewer-session-fixture-token', token_type: 'Bearer' as const, expires_at: '2099-01-01T00:00:00Z', user: { ...identityFixture, id: 'user-viewer-2', display_name: body.display_name, email: 'viewer@example.test', role: 'viewer' as const } }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  }),
  http.delete(apiUrl('/api/v1/auth/sessions/:sessionId'), ({ params }) => params.sessionId === 'session-other-2'
    ? new HttpResponse(null, { status: 204 })
    : HttpResponse.json(apiErrorFixture('not_found', 'Session not found'), { status: 404 })),
  http.get(apiUrl('/api/v1/auth/users/:userId/sessions'), ({ params }) => params.userId === 'user-member-2'
    ? HttpResponse.json({ items: [{ ...sessionFixture, id: 'member-session-1', current: false }] })
    : HttpResponse.json(apiErrorFixture('not_found', 'User not found'), { status: 404 })),
  http.delete(apiUrl('/api/v1/auth/users/:userId/sessions/:sessionId'), ({ params }) => params.userId === 'user-member-2' && params.sessionId === 'member-session-1'
    ? new HttpResponse(null, { status: 204 })
    : HttpResponse.json(apiErrorFixture('not_found', 'Session not found'), { status: 404 })),
  http.delete(apiUrl('/api/v1/auth/users/:userId/sessions'), ({ params }) => params.userId === 'user-member-2'
    ? HttpResponse.json({ revoked_sessions: 1 })
    : HttpResponse.json(apiErrorFixture('not_found', 'User not found'), { status: 404 })),
  http.get(apiUrl('/api/v1/auth/users'), () => HttpResponse.json({ items: [organizationUserFixture] })),
  http.post(/\/api\/v1\/auth\/users\/[^/]+:disable$/, ({ request }) => new URL(request.url).pathname.endsWith(`/auth/users/${organizationUserFixture.id}:disable`)
    ? HttpResponse.json({ user: { ...organizationUserFixture, status: 'disabled', disabled_by: identityFixture.id, disabled_at: '2026-10-02T09:00:00Z' }, revoked_sessions: 1 })
    : HttpResponse.json(apiErrorFixture('not_found', 'User not found'), { status: 404 })),
  http.post(/\/api\/v1\/auth\/users\/[^/]+:enable$/, ({ request }) => new URL(request.url).pathname.endsWith(`/auth/users/${organizationUserFixture.id}:enable`)
    ? HttpResponse.json({ user: organizationUserFixture, revoked_sessions: 0 })
    : HttpResponse.json(apiErrorFixture('not_found', 'User not found'), { status: 404 })),
  http.get(apiUrl('/api/v1/projects/:projectId/alert-rules/:ruleId'), ({ params }) => params.projectId === projectFixture.id && params.ruleId === alertRuleFixture.id
    ? HttpResponse.json(alertRuleFixture)
    : HttpResponse.json(apiErrorFixture('not_found', 'Alert rule not found'), { status: 404 })),
  http.patch(apiUrl('/api/v1/projects/:projectId/alert-rules/:ruleId'), async ({ params, request }) => {
    if (params.projectId !== projectFixture.id || params.ruleId !== alertRuleFixture.id) return HttpResponse.json(apiErrorFixture('not_found', 'Alert rule not found'), { status: 404 })
    const body = await request.json() as components['schemas']['AlertRuleUpdateInput']
    if (body.expected_version !== alertRuleFixture.version) return HttpResponse.json(apiErrorFixture('version_conflict', 'Alert rule changed'), { status: 409 })
    return HttpResponse.json({ ...alertRuleFixture, ...body, version: alertRuleFixture.version + 1, updated_at: '2026-10-02T09:00:00Z' })
  }),
  http.post(apiUrl('/api/v1/projects/:projectId/artifacts/:artifactId/vulnerability-scans'), ({ params, request }) => request.headers.get('Idempotency-Key') && params.projectId === projectFixture.id && params.artifactId === 'artifact-1'
    ? HttpResponse.json({ job_id: 'scan-job-1', scheduled: true }, { status: 202 })
    : HttpResponse.json(apiErrorFixture('invalid_request', 'Invalid scan request'), { status: 400 })),
  http.post(apiUrl('/api/v1/projects/:projectId/artifacts/:artifactId/signature-verifications'), async ({ params, request }) => {
    const body = await request.json() as { policy_id: string }
    return request.headers.get('Idempotency-Key') && params.projectId === projectFixture.id && params.artifactId === 'artifact-1' && body.policy_id === 'trust-policy-1'
      ? HttpResponse.json({ job_id: 'verification-job-1', policy_id: body.policy_id, policy_version: 2, scheduled: true }, { status: 202 })
      : HttpResponse.json(apiErrorFixture('invalid_request', 'Invalid verification request'), { status: 400 })
  }),
  http.get(apiUrl('/api/v1/projects/:projectId/runtime-inventory'), ({ params, request }) => {
    const query = new URL(request.url).searchParams
    return params.projectId === projectFixture.id && query.get('kind') === 'container' && query.get('runtime_target_id') === 'target-1' && query.get('include_absent') === 'false'
      ? HttpResponse.json({ items: [runtimeInventoryFixture] })
      : HttpResponse.json(apiErrorFixture('invalid_request', 'Invalid inventory query'), { status: 422 })
  }),
  http.get(apiUrl('/api/v1/projects/:projectId/internal-registry'), ({ params }) => params.projectId === projectFixture.id
    ? HttpResponse.json(internalRegistryInfoFixture)
    : HttpResponse.json(apiErrorFixture('not_found', 'Project not found'), { status: 404 })),
  http.post(apiUrl('/api/v1/projects/:projectId/internal-registry/credentials'), async ({ params, request }) => {
    const body = await request.json() as { repository: string; actions: string[] }
    return params.projectId === projectFixture.id && body.repository === 'team/api' && body.actions.join(',') === 'pull,push'
      ? HttpResponse.json(internalRegistryCredentialFixture, { status: 201, headers: { 'Cache-Control': 'no-store' } })
      : HttpResponse.json(apiErrorFixture('invalid_internal_registry_request', 'Invalid Registry request'), { status: 422 })
  }),
  http.get(apiUrl('/api/v1/projects/:projectId/internal-registry/images'), ({ params }) => params.projectId === projectFixture.id
    ? HttpResponse.json({ items: [internalRegistryImageFixture] })
    : HttpResponse.json(apiErrorFixture('not_found', 'Project not found'), { status: 404 })),
  http.post(apiUrl('/api/v1/projects/:projectId/internal-registry/images/:eventId:import'), async ({ params, request }) => {
    const body = await request.json() as components['schemas']['ImportInternalRegistryImageRequest']
    return params.projectId === projectFixture.id && body.application_id === 'application-1'
      ? HttpResponse.json(importedInternalRegistryImageFixture, { status: 201 })
      : HttpResponse.json(apiErrorFixture('internal_registry_image_not_found', 'Image not found'), { status: 404 })
  }),
]

export const permissionDeniedHandler = http.get(apiUrl('/api/v1/projects'), () => HttpResponse.json(apiErrorFixture('permission_denied', 'Project membership is required'), { status: 403 }))
export const rateLimitedHandler = http.get(apiUrl('/api/v1/projects'), () => HttpResponse.json(apiErrorFixture('rate_limited', 'Too many requests'), { status: 429, headers: { 'Retry-After': '17' } }))
export const revokedSessionHandler = http.get(apiUrl('/api/v1/auth/me'), () => HttpResponse.json(apiErrorFixture('session_revoked', 'Session revoked'), { status: 401 }))
