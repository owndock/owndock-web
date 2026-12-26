import type { Page } from '@playwright/test'

export const hermeticNow = '2026-10-02T08:00:00.000Z'

type HermeticFixtureOptions = {
  withBuildHistory?: boolean
  onMonitoringQuery?: (search: URLSearchParams) => void
  onServiceOverviewQuery?: (search: URLSearchParams) => void
  onLogQuery?: (search: URLSearchParams) => void
  onTraceQuery?: (search: URLSearchParams) => void
  onAlertQuery?: (search: URLSearchParams) => void
  alertIncidentPage?: (search: URLSearchParams) => unknown
  alertIncidentDetail?: unknown
  userRole?: 'owner' | 'maintainer' | 'developer' | 'viewer'
  projectRole?: 'maintainer' | 'developer' | 'viewer'
  advancedAnalysisURL?: string
  seedSession?: boolean
}

const project = {
  id: 'project-1', organization_id: 'organization-1', name: 'Payments API',
  created_by: 'user-owner-1', created_at: hermeticNow,
}

const application = {
  id: 'application-1', project_id: project.id, name: 'Payments API', created_by: 'user-owner-1', created_at: hermeticNow,
}

const environment = {
  id: 'environment-1', application_id: 'application-1', project_id: project.id, name: 'Production', stage: 'production', variable_keys: [], created_by: 'user-owner-1', created_at: hermeticNow,
}

const runtimeTarget = {
  id: 'target-1', project_id: project.id, environment_id: 'environment-1', managed_host_id: 'host-1',
  name: 'Primary target', connection_mode: 'agent', status: 'ready', version: 1,
  created_by: 'user-owner-1', created_at: hermeticNow, last_probed_at: hermeticNow,
}

const managedHost = {
  id: 'host-1', organization_id: project.organization_id, name: 'Primary host', connection_mode: 'agent',
  status: 'online', capabilities: [], version: 1, created_by: 'user-owner-1', created_at: hermeticNow, updated_at: hermeticNow,
}

const release = {
  id: 'release-1', project_id: project.id, application_id: application.id,
  image_digest: `registry.example.test/payments/api@sha256:${'a'.repeat(64)}`, runtime_spec: {}, created_by: 'user-owner-1', created_at: hermeticNow,
}

const sourceRepository = {
  id: 'repository-1', project_id: project.id, name: 'Payments source', repository_url: 'https://git.example.test/payments/api.git',
  protocol: 'https', default_branch: 'main', status: 'ready', last_probed_at: hermeticNow,
  created_by: 'user-owner-1', created_at: hermeticNow, updated_at: hermeticNow,
}

const buildConfiguration = {
  id: 'build-configuration-1', project_id: project.id, application_id: application.id, name: 'Payments image', source_repository_id: sourceRepository.id,
  dockerfile_path: 'Dockerfile', context_path: '.', allowed_refs: ['refs/heads/main'], registry_credential_id: 'registry-credential-1',
  image_repository: 'registry.example.test/payments/api', target_platform: 'linux/amd64', resources: { cpu_milli: 1000, memory_bytes: 1_073_741_824, disk_bytes: 10_737_418_240 },
  timeout_seconds: 1800, max_concurrency: 1, auto_create_release: true, release_runtime_spec: {}, automatic_deployments: [], version: 1,
  created_by: 'user-owner-1', updated_by: 'user-owner-1', created_at: hermeticNow, updated_at: hermeticNow,
}

const deployment = {
  id: 'deployment-1', project_id: project.id, release_id: release.id, application_id: application.id,
  release_image_digest: release.image_digest,
  environment_id: environment.id, runtime_target_id: runtimeTarget.id, operation: 'deploy', trigger_source: 'manual',
  status: 'succeeded', created_at: hermeticNow, updated_at: hermeticNow,
}

const applicationRoute = {
  id: 'route-1', project_id: project.id, application_id: 'application-1', environment_id: 'environment-1',
  runtime_target_id: runtimeTarget.id, hostname: 'edge.example.test', tls_mode: 'automatic', port_name: 'http',
  status: 'ready', version: 1, created_by: 'user-owner-1', created_at: hermeticNow, updated_at: hermeticNow,
}

const serviceLevelObjective = {
  id: 'slo-1', project_id: project.id, name: 'Payments availability', description: 'Customer payment request success target',
  enabled: true, indicator: 'availability', objective_percent: 99.9, window: '7d',
  application_id: application.id, environment_id: environment.id, version: 1,
  created_by: 'user-owner-1', updated_by: 'user-owner-1', created_at: hermeticNow, updated_at: hermeticNow,
}

const diagnosticJob = {
  id: 'diagnostic-1', project_id: project.id, route_id: applicationRoute.id, application_id: applicationRoute.application_id,
  environment_id: applicationRoute.environment_id, runtime_target_id: runtimeTarget.id, managed_host_id: runtimeTarget.managed_host_id,
  hostname: applicationRoute.hostname, port: 443, use_tls: true, status: 'succeeded', resolved_addresses: ['203.0.113.10'],
  steps: [
    { name: 'dns', status: 'succeeded', duration_milliseconds: 8 },
    { name: 'tcp', status: 'succeeded', duration_milliseconds: 14 },
    { name: 'tls', status: 'succeeded', duration_milliseconds: 21, tls_version: 'TLS 1.3', certificate_not_after: '2027-10-02T08:00:00.000Z' },
    { name: 'http', status: 'succeeded', duration_milliseconds: 32, http_status: 200 },
  ],
  created_by: 'user-owner-1', created_at: hermeticNow, completed_at: hermeticNow,
}

const vulnerabilityWaivers = [{
  id: 'waiver-1', organization_id: project.organization_id, project_id: project.id, scope: 'project',
  vulnerability_id: 'CVE-2026-10001', reason: 'Temporary compatibility exception', approved_by: 'user-owner-1',
  expires_at: '2026-10-20T08:00:00.000Z', status: 'active', version: 1, created_at: hermeticNow,
}, {
  id: 'waiver-2', organization_id: project.organization_id, project_id: project.id, scope: 'artifact', artifact_id: 'artifact-1',
  subject_digest: `sha256:${'b'.repeat(64)}`, vulnerability_id: 'CVE-2026-10002', reason: 'Replacement image is being validated', approved_by: 'user-owner-1',
  expires_at: '2026-10-21T08:00:00.000Z', status: 'active', version: 1, created_at: hermeticNow,
}]

const logExport = {
  id: 'log-export-1', project_id: project.id,
  query: { from: '2026-10-02T07:00:00.000Z', to: hermeticNow, project_id: project.id },
  status: 'ready', record_count: 42, uncompressed_size: 4096, compressed_size: 1024,
  sha256: 'c'.repeat(64), created_by: 'user-owner-1', created_at: hermeticNow,
  completed_at: hermeticNow, expires_at: '2026-10-03T08:00:00.000Z',
}

const artifact = {
  id: 'artifact-1', project_id: project.id, application_id: application.id, origin: 'owndock_build', producer: 'owndock-build-worker', producer_verification: 'verified',
  build_id: 'build-1', build_configuration_id: 'build-configuration-1', registry_credential_id: 'registry-credential-1', image_repository: 'registry.example.test/payments-api',
  image_digest: `sha256:${'b'.repeat(64)}`, target_platform: 'linux/amd64', release_runtime_spec: {}, automatic_deployments: [], release_status: 'available', version: 1, created_at: hermeticNow,
}

const artifactEvidence = {
  id: 'evidence-1', organization_id: project.organization_id, project_id: project.id, artifact_id: artifact.id, subject_digest: artifact.image_digest,
  kind: 'sbom', media_type: 'application/vnd.cyclonedx+json', format_version: '1.6', producer: 'owndock-evidence-worker',
  registry_repository: 'registry.example.test/payments-api-evidence', descriptor_digest: `sha256:${'d'.repeat(64)}`, verification_status: 'verified', created_at: hermeticNow,
}

const deploymentPolicy = {
  id: 'deployment-policy-1', organization_id: project.organization_id, project_id: project.id, name: 'Production evidence', scope: 'project', mode: 'enforced',
  requirements: { require_sbom: true, require_provenance: true, allowed_signature_policy_ids: ['trust-policy-1'], maximum_vulnerability_severity: 'high', maximum_scan_age_seconds: 86400 },
  enabled: true, version: 1, created_by: 'user-owner-1', updated_by: 'user-owner-1', created_at: hermeticNow, updated_at: hermeticNow,
}

const signatureTrustPolicy = {
  id: 'trust-policy-1', organization_id: project.organization_id, project_id: project.id, name: 'Release signer', mode: 'public_key',
  public_key_fingerprint: `SHA256:${'e'.repeat(43)}`, enabled: true, version: 1, created_at: hermeticNow, updated_at: hermeticNow,
}

const signatureSigningProfile = {
  id: 'signing-profile-1', organization_id: project.organization_id, project_id: project.id, name: 'Production KMS', provider: 'aws_kms',
  key_reference_fingerprint: `SHA256:${'f'.repeat(43)}`, trust_policy_id: signatureTrustPolicy.id, enabled: true, version: 1, created_at: hermeticNow, updated_at: hermeticNow,
}

const serviceTraceId = '0123456789abcdef'

const serviceOverview = {
  generated_at: hermeticNow,
  from: '2026-10-02T07:00:00.000Z',
  to: hermeticNow,
  step_seconds: 60,
  application: { id: 'application-1', project_id: project.id, name: 'Payments API', status: 'active', created_at: hermeticNow },
  releases: [{ id: 'release-1', image_digest: release.image_digest, created_at: hermeticNow }],
  environments: [
    { id: 'environment-1', name: 'Production', stage: 'production', status: 'active' },
    { id: 'environment-2', name: 'Test', stage: 'development', status: 'active' },
  ],
  runtime_targets: [{ id: runtimeTarget.id, name: runtimeTarget.name, managed_host_id: runtimeTarget.managed_host_id, status: runtimeTarget.status, last_probed_at: hermeticNow }],
  deployments: [{ id: 'deployment-1', release_id: 'release-1', environment_id: 'environment-1', runtime_target_id: runtimeTarget.id, operation: 'deploy', status: 'succeeded', created_at: hermeticNow, updated_at: hermeticNow }],
  endpoints: [{ id: 'endpoint-1', environment_id: 'environment-1', runtime_target_id: runtimeTarget.id, hostname: 'edge.example.test', tls_mode: 'automatic', status: 'ready', deployment_id: 'deployment-1', observed_at: hermeticNow }],
  instances: [{ runtime_id: 'instance-1', name: 'payments-api-1', deployment_id: 'deployment-1', runtime_target_id: runtimeTarget.id, managed_host_id: runtimeTarget.managed_host_id, state: 'running', health: 'healthy', image_digest: `sha256:${'a'.repeat(64)}`, observed_at: hermeticNow }],
  metrics: {
    status: 'available', truncated: false,
    series: [
      { metric: 'cpu_usage', unit: 'percent', instance_id: 'instance-1', points: [{ timestamp: hermeticNow, value: 24.5 }] },
      { metric: 'memory_usage', unit: 'bytes', instance_id: 'instance-1', points: [{ timestamp: hermeticNow, value: 268_435_456 }] },
      { metric: 'network_receive_bytes', unit: 'bytes_per_second', instance_id: 'instance-1', points: [{ timestamp: hermeticNow, value: 4096 }] },
      { metric: 'network_transmit_bytes', unit: 'bytes_per_second', instance_id: 'instance-1', points: [{ timestamp: hermeticNow, value: 2048 }] },
    ],
  },
  logs: {
    status: 'available', from: '2026-10-02T07:15:00.000Z', to: '2026-10-02T07:45:00.000Z', truncated: false,
    events: [{ id: 'log-1', timestamp: '2026-10-02T07:30:00.000Z', level: 'ERROR', message: 'Payment provider timeout', environment_id: 'environment-1', runtime_target_id: runtimeTarget.id, instance_id: 'instance-1', deployment_id: 'deployment-1', trace_id: serviceTraceId, fields: { component: 'checkout' } }],
  },
  truncated: false,
}

const alertIncident = {
  id: 'incident-1', organization_id: 'organization-1', project_id: project.id, rule_id: 'rule-1', rule_name: 'Payment error rate',
  severity: 'critical', status: 'open', application_id: 'application-1', application_name: 'Payments API',
  environment_id: 'environment-1', environment_name: 'Production', release_id: 'release-1', release_image_digest: release.image_digest,
  runtime_target_id: runtimeTarget.id, runtime_target_name: runtimeTarget.name, instance_id: 'instance-1', version: 1, opened_at: '2026-10-02T07:25:00.000Z', updated_at: '2026-10-02T07:30:00.000Z',
  evidence: {
    captured_at: '2026-10-02T07:30:00.000Z', window_from: '2026-10-02T07:25:00.000Z', window_to: '2026-10-02T07:30:00.000Z',
    metric: 'error_rate', observed: 0.12, threshold: 0.05, points: [{ timestamp: '2026-10-02T07:30:00.000Z', value: 0.12 }],
  },
  timeline: [{ id: 'timeline-1', action: 'opened', actor_id: 'system', created_at: '2026-10-02T07:30:00.000Z' }],
}

export async function installAuthenticatedFixtures(page: Page, options: HermeticFixtureOptions = {}) {
  await page.clock.install({ time: new Date(hermeticNow) })
  await page.addInitScript((seedSession) => {
    if (seedSession && !sessionStorage.getItem('owndock.session.v1')) sessionStorage.setItem('owndock.session.v1', JSON.stringify({ accessToken: 'hermetic-token', expiresAt: '2099-01-01T00:00:00Z' }))
    if (!sessionStorage.getItem('owndock.locale')) sessionStorage.setItem('owndock.locale', 'zh-CN')
  }, options.seedSession !== false)
  const unexpected: string[] = []
  let channelVerified = false
  let channelVersion = 1
  let displayName = 'Owner Operator'
  let preferredLocale: 'zh-CN' | 'en-US' | undefined
  let organizationName = 'OwnDock Lab'
  let organizationVersion = 1
  let memberDisabled = false
  let customTemplate: Record<string, unknown> | undefined
  let maintenanceWindow: Record<string, unknown> | undefined
  const builtInTemplate = {
    id: 'http-service', version: 1, source: 'built_in',
    name: { 'en-US': 'HTTP service', 'zh-CN': 'HTTP 服务' },
    description: { 'en-US': 'Reviewed HTTP service defaults', 'zh-CN': '经过审查的 HTTP 服务默认配置' },
    preset: { dockerfile_path: 'Dockerfile', context_path: '.', runtime_spec: { ports: [{ name: 'http', container_port: 8080, protocol: 'tcp' }], environment_keys: [], resources: { cpu_milli: 500, memory_bytes: 536870912 } } },
  }
  const notificationChannel = () => ({
    id: 'channel-1', organization_id: 'organization-1', project_id: project.id,
    name: 'Primary incident webhook', kind: 'webhook', enabled: false,
    events: ['opened', 'recovered'], endpoint_configured: true, signing_secret_configured: true,
    verified: channelVerified, ...(channelVerified ? { verified_at: hermeticNow, verified_by: 'user-owner-1' } : {}),
    version: channelVersion, created_by: 'user-owner-1', updated_by: 'user-owner-1',
    created_at: hermeticNow, updated_at: hermeticNow,
  })
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname === '/api/v1/auth/me' && request.method() === 'GET') {
      await route.fulfill({ status: 200, json: { id: 'user-owner-1', organization_id: 'organization-1', display_name: displayName, email: 'owner@example.test', role: options.userRole ?? 'owner', ...(preferredLocale ? { locale: preferredLocale } : {}) }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/auth/me' && request.method() === 'PUT') {
      const input = request.postDataJSON() as { display_name: string; locale?: 'zh-CN' | 'en-US' }
      displayName = input.display_name
      if (input.locale) preferredLocale = input.locale
      await route.fulfill({ status: 200, json: { id: 'user-owner-1', organization_id: 'organization-1', display_name: displayName, email: 'owner@example.test', role: options.userRole ?? 'owner', ...(preferredLocale ? { locale: preferredLocale } : {}) }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/organization-settings' && request.method() === 'GET') {
      await route.fulfill({ status: 200, json: { id: 'organization-1', name: organizationName, version: organizationVersion, created_by: 'user-owner-1', updated_by: 'user-owner-1', created_at: hermeticNow, updated_at: hermeticNow }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/organization-settings' && request.method() === 'PATCH') {
      const input = request.postDataJSON() as { name: string; expected_version: number }
      if (input.expected_version !== organizationVersion) {
        await route.fulfill({ status: 409, json: { error: { code: 'version_conflict', message: 'Organization changed', request_id: 'hermetic' } } })
        return
      }
      organizationName = input.name
      organizationVersion += 1
      await route.fulfill({ status: 200, json: { id: 'organization-1', name: organizationName, version: organizationVersion, created_by: 'user-owner-1', updated_by: 'user-owner-1', created_at: hermeticNow, updated_at: hermeticNow }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/auth/invitations' && request.method() === 'GET') {
      await route.fulfill({ status: 200, json: { items: [] }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/auth/users' && request.method() === 'GET') {
      await route.fulfill({ status: 200, json: { items: [
        { id: 'user-owner-1', organization_id: 'organization-1', display_name: 'Owner Operator', email: 'owner@example.test', role: 'owner', status: 'active', created_at: hermeticNow },
        { id: 'user-member-2', organization_id: 'organization-1', display_name: 'Team Member', email: 'member@example.test', role: 'viewer', status: memberDisabled ? 'disabled' : 'active', ...(memberDisabled ? { disabled_by: 'user-owner-1', disabled_at: hermeticNow } : {}), created_at: hermeticNow },
      ] }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/auth/users/user-member-2:disable' && request.method() === 'POST') {
      memberDisabled = true
      await route.fulfill({ status: 200, json: { user: { id: 'user-member-2', organization_id: 'organization-1', display_name: 'Team Member', email: 'member@example.test', role: 'viewer', status: 'disabled', disabled_by: 'user-owner-1', disabled_at: hermeticNow, created_at: hermeticNow }, revoked_sessions: 2 }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/auth/users/user-member-2:enable' && request.method() === 'POST') {
      memberDisabled = false
      await route.fulfill({ status: 200, json: { user: { id: 'user-member-2', organization_id: 'organization-1', display_name: 'Team Member', email: 'member@example.test', role: 'viewer', status: 'active', created_at: hermeticNow }, revoked_sessions: 0 }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/auth/users/user-owner-1/password-resets' && request.method() === 'POST') {
      await route.fulfill({ status: 201, json: { id: 'password-reset-1', user_id: 'user-owner-1', token: 'reset-token-012345678901234567890123456789', expires_at: '2026-10-02T08:30:00.000Z' }, headers: { 'Cache-Control': 'no-store', 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/auth/password-resets:complete' && request.method() === 'POST') {
      await route.fulfill({ status: 200, json: { revoked_sessions: 2 }, headers: { 'Cache-Control': 'no-store', 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/terminal-totp') { await route.fulfill({ json: { bound: true } }); return }
    if (url.pathname === '/api/v1/terminal-policy' && request.method() === 'GET') {
      await route.fulfill({ status: 200, json: { scope: 'organization', enabled: true, allowed_roles: ['owner'], environment_stages: [], runtime_target_ids: [], managed_host_ids: [], idle_timeout: '15m', maximum_duration: '1h', maximum_per_user: 2, maximum_per_target: 4, revocation_grace_period: '30s', version: 1, updated_by: 'user-owner-1', updated_at: hermeticNow }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/monitoring/query') options.onMonitoringQuery?.(new URLSearchParams(url.search))
    if (url.pathname === `/api/v1/projects/${project.id}/services/application-1`) options.onServiceOverviewQuery?.(new URLSearchParams(url.search))
    if (url.pathname === '/api/v1/logs' && request.method() === 'GET') options.onLogQuery?.(new URLSearchParams(url.search))
    if (url.pathname === '/api/v1/traces' && request.method() === 'GET') options.onTraceQuery?.(new URLSearchParams(url.search))
    if (url.pathname === '/api/v1/alerts' && request.method() === 'GET') options.onAlertQuery?.(new URLSearchParams(url.search))
    if (url.pathname === '/api/v1/audit-events/export' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        body: `${JSON.stringify({ id: 'audit-1', action: 'project.updated', created_at: hermeticNow })}\n`,
        contentType: 'application/x-ndjson',
        headers: { 'Content-Disposition': 'attachment; filename="owndock-audit-events.ndjson"', 'X-Request-ID': 'hermetic-request' },
      })
      return
    }
    if (url.pathname === '/api/v1/templates' && request.method() === 'GET') {
      await route.fulfill({ status: 200, json: { items: [builtInTemplate, ...(customTemplate ? [customTemplate] : [])] }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/templates' && request.method() === 'POST') {
      customTemplate = { ...(request.postDataJSON() as Record<string, unknown>), version: 1, source: 'custom' }
      await route.fulfill({ status: 201, json: customTemplate, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname.startsWith('/api/v1/templates/') && request.method() === 'GET') {
      const id = decodeURIComponent(url.pathname.slice('/api/v1/templates/'.length))
      const item = id === builtInTemplate.id ? builtInTemplate : customTemplate?.id === id ? customTemplate : undefined
      await route.fulfill(item ? { status: 200, json: item, headers: { 'X-Request-ID': 'hermetic-request' } } : { status: 404, json: { error: { code: 'not_found', message: 'Template not found', request_id: 'hermetic' } } })
      return
    }
    if (url.pathname === `/api/v1/projects/${project.id}/alert-channels` && request.method() === 'GET') {
      await route.fulfill({ status: 200, json: { items: [notificationChannel()] }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === `/api/v1/projects/${project.id}/alert-maintenance-windows` && request.method() === 'GET') {
      await route.fulfill({ status: 200, json: { items: maintenanceWindow ? [maintenanceWindow] : [] }, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === `/api/v1/projects/${project.id}/alert-maintenance-windows` && request.method() === 'POST') {
      const input = request.postDataJSON() as Record<string, unknown>
      maintenanceWindow = {
        ...input, id: 'maintenance-window-1', organization_id: project.organization_id, project_id: project.id,
        status: maintenanceStatus(input, hermeticNow), version: 1, created_by: 'user-owner-1', updated_by: 'user-owner-1',
        created_at: hermeticNow, updated_at: hermeticNow,
      }
      await route.fulfill({ status: 201, json: maintenanceWindow, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === `/api/v1/projects/${project.id}/alert-maintenance-windows/maintenance-window-1` && request.method() === 'GET' && maintenanceWindow) {
      await route.fulfill({ status: 200, json: maintenanceWindow, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === `/api/v1/projects/${project.id}/alert-maintenance-windows/maintenance-window-1` && request.method() === 'PATCH' && maintenanceWindow) {
      const input = request.postDataJSON() as Record<string, unknown>
      maintenanceWindow = {
        ...maintenanceWindow, ...input, status: maintenanceStatus(input, hermeticNow),
        version: Number(maintenanceWindow.version) + 1, updated_at: hermeticNow,
      }
      delete maintenanceWindow.expected_version
      await route.fulfill({ status: 200, json: maintenanceWindow, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === `/api/v1/projects/${project.id}/alert-channels/channel-1:verify` && request.method() === 'POST') {
      const input = request.postDataJSON() as { expected_version?: number }
      if (input.expected_version !== channelVersion) {
        await route.fulfill({ status: 409, json: { error: { code: 'version_conflict', message: 'Channel changed', request_id: 'hermetic' } } })
        return
      }
      channelVerified = true
      channelVersion += 1
      await route.fulfill({ status: 200, json: notificationChannel(), headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === `/api/v1/projects/${project.id}/runtime-targets/${runtimeTarget.id}/probe` && request.method() === 'POST') {
      await route.fulfill({ status: 200, json: runtimeTarget, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === `/api/v1/projects/${project.id}/diagnostic-jobs` && request.method() === 'POST') {
      await route.fulfill({ status: 201, json: diagnosticJob, headers: { 'X-Request-ID': 'hermetic-request' } })
      return
    }
    if (url.pathname === '/api/v1/ops-center' && request.method() === 'GET' && (options.userRole ?? 'owner') === 'owner') {
      await route.fulfill({ json: { capacity: [], jobs: [], probes: {} } })
      return
    }
    const response = fixture(url.pathname, url.searchParams, options)
    if (!response) {
      unexpected.push(`${request.method()} ${url.pathname}`)
      await route.fulfill({ status: 501, json: { error: { code: 'fixture_missing', message: 'No hermetic fixture', request_id: 'hermetic' } } })
      return
    }
    await route.fulfill({ status: 200, json: response, headers: { 'X-Request-ID': 'hermetic-request' } })
  })
  return unexpected
}

function fixture(path: string, search: URLSearchParams, options: HermeticFixtureOptions): unknown {
  if (path === '/api/v1/meta/version') return { service: 'owndock-server', version: '0.1.0', commit: 'hermetic', build_time: hermeticNow, go_version: 'go1.26', api_contract_version: '1.20.0' }
  if (path === '/api/v1/auth/oidc') return { enabled: false }
  if (path === '/api/v1/auth/sessions') return { items: [{ id: 'session-hermetic-current', created_at: hermeticNow, expires_at: '2026-10-03T08:00:00.000Z', current: true }, { id: 'session-hermetic-other', created_at: '2026-10-02T07:00:00.000Z', expires_at: '2026-10-03T07:00:00.000Z', current: false }] }
  if (path === '/api/v1/search') return {
    query: search.get('q') ?? '',
    types: ['project', 'application', 'environment', 'runtime_target', 'managed_host'],
    truncated: false,
    items: [
      { type: 'project', id: project.id, name: project.name, project_id: project.id, project_name: project.name },
      { type: 'application', id: application.id, name: application.name, project_id: project.id, project_name: project.name, status: 'active' },
      { type: 'environment', id: environment.id, name: environment.name, project_id: project.id, project_name: project.name, status: 'active' },
      { type: 'runtime_target', id: runtimeTarget.id, name: runtimeTarget.name, project_id: project.id, project_name: project.name, status: runtimeTarget.status },
      { type: 'managed_host', id: managedHost.id, name: managedHost.name, status: managedHost.status },
    ].filter(item => !search.get('types') || search.get('types') === item.type),
  }
  if (path === '/api/v1/projects') return { items: [project] }
  if (path === `/api/v1/projects/${project.id}/applications`) return { items: [application] }
  if (path === `/api/v1/projects/${project.id}/slos`) return { items: [serviceLevelObjective] }
  if (path === `/api/v1/projects/${project.id}/slos/${serviceLevelObjective.id}`) return serviceLevelObjective
  if (path === `/api/v1/projects/${project.id}/slos/${serviceLevelObjective.id}/status`) return {
    status: 'available', indicator: 'availability', generated_at: hermeticNow, from: '2026-09-25T08:00:00.000Z', to: hermeticNow,
    request_count: 250_000, bad_event_count: 75, error_count: 75,
    observed_compliance_percent: 99.97, observed_availability_percent: 99.97,
    allowed_bad_event_percent: 0.1, allowed_error_percent: 0.1, error_budget_consumed_percent: 30,
    error_budget_remaining_percent: 70, burn_rate: 0.3, budget_exhausted: false,
  }
  if (path === `/api/v1/projects/${project.id}/applications/${application.id}/releases`) return { items: [release] }
  if (path === `/api/v1/projects/${project.id}/source-repositories`) return { items: [sourceRepository] }
  if (path === `/api/v1/projects/${project.id}/source-repositories/${sourceRepository.id}`) return sourceRepository
  if (path === `/api/v1/projects/${project.id}/repository-credentials`) return { items: [] }
  if (path === `/api/v1/projects/${project.id}/registry-credentials`) return { items: [] }
  if (path === `/api/v1/projects/${project.id}/applications/${application.id}/build-configurations`) return { items: [buildConfiguration] }
  if (path === `/api/v1/projects/${project.id}/applications/${application.id}/build-configurations/${buildConfiguration.id}`) {
    if (!options.withBuildHistory) return buildConfiguration
    return { ...buildConfiguration, version: 3, history: [2, 1].map(version => ({
      ...buildConfiguration, version, name: 'schedule-' + 'qa'.repeat(32), image_repository: 'registry.example.test/' + 'a'.repeat(90),
    })) }
  }
  if (path === `/api/v1/projects/${project.id}/builds`) return { items: [] }
  if (path === `/api/v1/projects/${project.id}/environments`) return { items: [environment] }
  if (path === `/api/v1/projects/${project.id}/members`) return { items: [{ project_id: project.id, user_id: 'user-owner-1', email: 'owner@example.test', role: options.projectRole ?? 'maintainer', version: 1, created_at: hermeticNow, updated_at: hermeticNow }] }
  if (path === `/api/v1/projects/${project.id}/runtime-targets`) return { items: [runtimeTarget] }
  if (path === `/api/v1/projects/${project.id}/deployments`) return { items: [deployment] }
  if (path === `/api/v1/projects/${project.id}/deployments/${deployment.id}`) return deployment
  if (path === `/api/v1/projects/${project.id}/deployment-policies`) return { items: [deploymentPolicy] }
  if (path === `/api/v1/projects/${project.id}/deployment-policies/${deploymentPolicy.id}`) return deploymentPolicy
  if (path === `/api/v1/projects/${project.id}/signature-trust-policies`) return { items: [signatureTrustPolicy] }
  if (path === `/api/v1/projects/${project.id}/signature-trust-policies/${signatureTrustPolicy.id}`) return signatureTrustPolicy
  if (path === `/api/v1/projects/${project.id}/signature-signing-profiles`) return { items: [signatureSigningProfile] }
  if (path === `/api/v1/projects/${project.id}/signature-signing-profiles/${signatureSigningProfile.id}`) return signatureSigningProfile
  if (path === `/api/v1/projects/${project.id}/vulnerability-waivers`) return search.get('cursor') === 'waiver-page-2'
    ? { items: [vulnerabilityWaivers[1]], next_cursor: '' }
    : { items: [vulnerabilityWaivers[0]], next_cursor: 'waiver-page-2' }
  if (path.startsWith(`/api/v1/projects/${project.id}/vulnerability-waivers/`)) return vulnerabilityWaivers.find((item) => path.endsWith(`/${item.id}`))
  if (path === `/api/v1/projects/${project.id}/artifacts`) return { items: [artifact] }
  if (path === `/api/v1/projects/${project.id}/artifacts/${artifact.id}`) return artifact
  if (path === `/api/v1/projects/${project.id}/artifacts/${artifact.id}/evidence`) return { items: [artifactEvidence] }
  if (path === `/api/v1/projects/${project.id}/artifacts/${artifact.id}/evidence/${artifactEvidence.id}`) return artifactEvidence
  if (path === `/api/v1/projects/${project.id}/artifacts/${artifact.id}/verifications`) return { items: [] }
  if (path === `/api/v1/projects/${project.id}/artifacts/${artifact.id}/vulnerability-observation`) return {
    id: 'vulnerability-observation-1', organization_id: project.organization_id, project_id: project.id, artifact_id: artifact.id,
    subject_digest: artifact.image_digest, evidence_id: artifactEvidence.id, descriptor_digest: artifactEvidence.descriptor_digest,
    highest_severity: 'none', counts: { unknown: 0, low: 0, medium: 0, high: 0, critical: 0, total: 0, fixable: 0 },
    stale: false, scanned_at: hermeticNow,
  }
  if (path === `/api/v1/projects/${project.id}/application-routes`) return { items: [applicationRoute] }
  if (path === `/api/v1/projects/${project.id}/application-routes/${applicationRoute.id}`) return applicationRoute
  if (path === `/api/v1/projects/${project.id}/diagnostic-jobs`) return { items: [diagnosticJob] }
  if (path === `/api/v1/projects/${project.id}/diagnostic-jobs/${diagnosticJob.id}`) return diagnosticJob
  if (path === `/api/v1/projects/${project.id}/internal-registry`) return {
    enabled: true, server: 'registry.example.test', namespace: `projects/${project.id}`,
    credential_ttl_seconds: 900, token_ttl_seconds: 300,
  }
  if (path === `/api/v1/projects/${project.id}/internal-registry/cleanup-schedule`) return { enabled: false, keep: 5, days: 30, hour_utc: 19, version: 0, result: '', deleted: 0, failed: 0 }
  if (path === `/api/v1/projects/${project.id}/internal-registry/images`) return {
    items: [{
      event_id: 'registry-event-1', repository: `projects/${project.id}/platform/a-very-long-service-repository-name`,
      digest: `sha256:${'a'.repeat(64)}`, media_type: 'application/vnd.oci.image.manifest.v1+json', tag: 'release-candidate',
      size: 1918, pushed_by: 'registry-grant-1', pushed_at: hermeticNow, received_at: hermeticNow,
    }],
  }
  if (path === `/api/v1/managed-hosts/${managedHost.id}/runtime-inventory`) return {
    items: [{
      observation_id: 'observation-1', organization_id: project.organization_id,
      managed_host_id: managedHost.id, runtime_target_id: runtimeTarget.id,
      runtime_target_name: runtimeTarget.name, kind: 'container', runtime_id: 'container-1',
      name: 'payments-api', managed: true, project_id: project.id, deployment_id: deployment.id,
      container: { image_reference: 'registry.example.test/payments/api:stable', state: 'running', health: 'healthy', exit_code: 0, oom_killed: false },
      ports: [], mounts: [{ name: 'ledger-data', type: 'volume', destination: '/data', read_only: true }],
      networks: [{ name: 'private-net', ip_address: '10.1.2.3' }], observed_at: hermeticNow, schema_version: 1,
      presence: 'present', first_seen_at: hermeticNow, last_seen_at: hermeticNow,
      reconciled_at: hermeticNow, generation: 1,
    }],
  }
  if (path === `/api/v1/managed-hosts/${managedHost.id}`) return managedHost
  if (path === '/api/v1/managed-hosts') return { items: [managedHost] }
  if (path === '/api/v1/audit-events') return { items: [{ id: 'audit-1', organization_id: project.organization_id, project_id: project.id, actor_id: 'user-owner-1', action: 'project.updated', resource_type: 'project', resource_id: project.id, request_id: 'request-1', created_at: hermeticNow }] }
  if (path === '/api/v1/overview') return {
    generated_at: hermeticNow, projects_included: 1, truncated: false,
    totals: { projects: 1, applications: 0, runtime_targets: 0, ready_runtime_targets: 0, deployments: 0, active_deployments: 0, successful_deployments: 0, failed_deployments: 0, managed_hosts_available: true, managed_hosts: 0, online_managed_hosts: 0, offline_managed_hosts: 0, containers_available: true, containers: 0, running_containers: 0, restarting_containers: 0, exited_containers: 0, healthy_containers: 0, unhealthy_containers: 0, starting_containers: 0, containers_without_healthcheck: 0 },
    projects: [{ project, applications: 0, runtime_targets: 0, deployments: 0, active_deployments: 0, failed_deployments: 0 }], recent_deployments: [],
  }
  if (path === '/api/v1/monitoring/query') return {
    status: 'no_data', generated_at: hermeticNow, from: search.get('from') ?? hermeticNow, to: search.get('to') ?? hermeticNow,
    step_seconds: Number(search.get('step') ?? 60), retention_seconds: 2_592_000, maximum_points: 2_000,
    maximum_series: 200, truncated: false, services: [], series: [],
  }
  if (path === `/api/v1/projects/${project.id}/services/application-1`) return serviceOverview
  if (path === '/api/v1/logs') return {
    status: 'no_data', generated_at: hermeticNow, from: search.get('from') ?? hermeticNow, to: search.get('to') ?? hermeticNow,
    retention_seconds: 1_209_600, truncated: false, events: [],
  }
  if (path === '/api/v1/logs/advanced-analysis') return options.advancedAnalysisURL
    ? { enabled: true, provider: 'grafana', url: options.advancedAnalysisURL }
    : { enabled: false }
  if (path === '/api/v1/traces') return {
    status: 'no_data', from: search.get('from') ?? hermeticNow, to: search.get('to') ?? hermeticNow,
    retention_seconds: 604_800, truncated: false, traces: [],
  }
  if (path === '/api/v1/log-exports') return { items: [] }
  if (path === `/api/v1/log-exports/${logExport.id}`) return logExport
  if (path === '/api/v1/alerts') return options.alertIncidentPage?.(new URLSearchParams(search)) ?? { items: [], next_cursor: '' }
  if (path === `/api/v1/alerts/${alertIncident.id}`) return options.alertIncidentDetail ?? alertIncident
  if (path === `/api/v1/alerts/${alertIncident.id}/deliveries`) return { items: [] }
  if (path === `/api/v1/projects/${project.id}/alert-rules`) return { items: [] }
  return undefined
}

function maintenanceStatus(input: Record<string, unknown>, now: string) {
  if (input.enabled === false) return 'disabled'
  if (String(input.ends_at) <= now) return 'expired'
  if (String(input.starts_at) <= now) return 'active'
  return 'scheduled'
}
