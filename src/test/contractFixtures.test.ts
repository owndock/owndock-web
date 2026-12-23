// @vitest-environment node

import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { acceptInvitation, changePassword, getCurrentIdentity, listCurrentUserSessions, login, revokeCurrentUserSession, updateCurrentIdentity } from '../modules/identity/api'
import { getSession, setSession } from '../modules/identity/session'
import { disableOrganizationUser, enableOrganizationUser, listOrganizationUsers, listUserSessions, revokeAllUserSessions, revokeUserSession } from '../modules/governance/api'
import { getAlertRule, updateAlertRule } from '../modules/alerts/api'
import { deleteProjectMember, getInternalRegistry, importInternalRegistryImage, issueInternalRegistryCredential, listInternalRegistryImages, listProjectRuntimeInventory, listProjects, registerExternalArtifact, scheduleArtifactSignatureVerification, scheduleArtifactVulnerabilityScan } from '../modules/projects/api'
import type { ApiError } from '../shared/api/errors'
import { alertRuleFixture, apiErrorFixture, externalArtifactFixture, happyContractHandlers, identityFixture, importedInternalRegistryImageFixture, internalRegistryCredentialFixture, internalRegistryImageFixture, internalRegistryInfoFixture, organizationUserFixture, permissionDeniedHandler, projectFixture, projectMemberFixture, rateLimitedHandler, revokedSessionHandler, runtimeInventoryFixture, sessionFixture } from './contractFixtures'

const server = setupServer(...happyContractHandlers)
const memory = new Map<string, string>()

beforeAll(() => {
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { clear: () => memory.clear(), getItem: (key: string) => memory.get(key) ?? null, removeItem: (key: string) => memory.delete(key), setItem: (key: string, value: string) => memory.set(key, value) } })
  server.listen({ onUnhandledFrame: 'error' })
})
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function authenticate() {
  setSession({ accessToken: 'session-fixture-token', expiresAt: '2099-01-01T00:00:00Z' })
}

describe('reviewed API contract fixtures', () => {
  it('loads authenticated identity and projects from schema-shaped fixtures', async () => {
    authenticate()
    await expect(getCurrentIdentity()).resolves.toEqual(identityFixture)
    await expect(listProjects()).resolves.toEqual([projectFixture])
    await expect(updateCurrentIdentity({ display_name: 'Platform Owner', locale: 'zh-CN' })).resolves.toEqual({ ...identityFixture, display_name: 'Platform Owner', locale: 'zh-CN' })
  })

  it('changes a password and governs the current user sessions through typed endpoints', async () => {
    authenticate()
    await expect(listCurrentUserSessions()).resolves.toEqual([sessionFixture])
    await expect(changePassword({ current_password: 'current-password-1', new_password: 'replacement-password-2' })).resolves.toEqual({ revoked_sessions: 2 })
    await expect(revokeCurrentUserSession('session-other-2')).resolves.toBeUndefined()
    await expect(revokeCurrentUserSession('missing-session')).rejects.toMatchObject<Partial<ApiError>>({ status: 404, code: 'not_found' })
  })

  it('uses the Owner-only session governance endpoints without exposing credentials', async () => {
    authenticate()
    await expect(listUserSessions('user-member-2')).resolves.toEqual([{ ...sessionFixture, id: 'member-session-1', current: false }])
    await expect(revokeUserSession('user-member-2', 'member-session-1')).resolves.toBeUndefined()
    await expect(revokeAllUserSessions('user-member-2')).resolves.toEqual({ revoked_sessions: 1 })
  })

  it('disables and restores an Organization user through typed lifecycle endpoints', async () => {
    authenticate()
    await expect(listOrganizationUsers()).resolves.toEqual([organizationUserFixture])
    await expect(disableOrganizationUser(organizationUserFixture.id)).resolves.toMatchObject({ user: { status: 'disabled' }, revoked_sessions: 1 })
    await expect(enableOrganizationUser(organizationUserFixture.id)).resolves.toEqual({ user: organizationUserFixture, revoked_sessions: 0 })
  })

  it('accepts a one-time invitation through the anonymous typed endpoint', async () => {
    await expect(acceptInvitation({ token: 'invitation-token-fixture-1234567890', display_name: 'Viewer User', password: 'replacement-password-2' })).resolves.toMatchObject({ token_type: 'Bearer', user: { display_name: 'Viewer User', role: 'viewer' } })
    await expect(acceptInvitation({ token: 'invalid-invitation-token-123456789', display_name: 'Viewer User', password: 'replacement-password-2' })).rejects.toMatchObject<Partial<ApiError>>({ status: 401, code: 'invitation_invalid' })
  })

  it('retries login once only after a bounded ingress-protection response', async () => {
    let attempts = 0
    server.use(http.post('http://localhost/api/v1/auth/login', () => {
      attempts += 1
      if (attempts === 1) {
        return HttpResponse.json(apiErrorFixture('ingress_protection_unavailable', 'Request protection unavailable'), {
          status: 503,
          headers: { 'Retry-After': '0' },
        })
      }
      return HttpResponse.json({
        access_token: 'owner-session-token', token_type: 'Bearer' as const,
        expires_at: '2099-01-01T00:00:00Z', user: identityFixture,
      })
    }))
    await expect(login({ email: 'owner@example.test', password: 'current-password-1' })).resolves.toMatchObject({
      access_token: 'owner-session-token', user: identityFixture,
    })
    expect(attempts).toBe(2)
  })

  it('does not retry login when the protection delay is outside the safe bound', async () => {
    let attempts = 0
    server.use(http.post('http://localhost/api/v1/auth/login', () => {
      attempts += 1
      return HttpResponse.json(apiErrorFixture('ingress_protection_unavailable', 'Request protection unavailable'), {
        status: 503,
        headers: { 'Retry-After': '30' },
      })
    }))
    await expect(login({ email: 'owner@example.test', password: 'current-password-1' })).rejects.toMatchObject<Partial<ApiError>>({
      status: 503, code: 'ingress_protection_unavailable', retryAfter: 30,
    })
    expect(attempts).toBe(1)
  })

  it('loads and updates a versioned alert rule with optimistic concurrency', async () => {
    authenticate()
    await expect(getAlertRule(projectFixture.id, alertRuleFixture.id)).resolves.toEqual(alertRuleFixture)
    await expect(updateAlertRule(projectFixture.id, alertRuleFixture.id, { name: 'Updated error rate', description: 'Error budget signal', enabled: alertRuleFixture.enabled, severity: alertRuleFixture.severity, metric: alertRuleFixture.metric, comparator: alertRuleFixture.comparator, threshold: alertRuleFixture.threshold, for: alertRuleFixture.for, no_data_state: alertRuleFixture.no_data_state, expected_version: alertRuleFixture.version })).resolves.toMatchObject({ name: 'Updated error rate', version: alertRuleFixture.version + 1 })
  })

  it('schedules digest-bound Artifact revalidation with fresh idempotency keys', async () => {
    authenticate()
    await expect(scheduleArtifactVulnerabilityScan(projectFixture.id, 'artifact-1')).resolves.toEqual({ job_id: 'scan-job-1', scheduled: true })
    await expect(scheduleArtifactSignatureVerification(projectFixture.id, 'artifact-1', 'trust-policy-1')).resolves.toEqual({ job_id: 'verification-job-1', policy_id: 'trust-policy-1', policy_version: 2, scheduled: true })
  })

  it('registers immutable external Artifacts and removes members with optimistic concurrency', async () => {
    authenticate()
    await expect(registerExternalArtifact(projectFixture.id, {
      application_id: externalArtifactFixture.application_id,
      registry_credential_id: externalArtifactFixture.registry_credential_id,
      image_digest: externalArtifactFixture.image_digest,
      target_platform: externalArtifactFixture.target_platform,
      producer: externalArtifactFixture.producer,
    })).resolves.toEqual(externalArtifactFixture)
    await expect(deleteProjectMember(projectFixture.id, projectMemberFixture)).resolves.toBeUndefined()
  })

  it('lists only bounded verified Project runtime inventory', async () => {
    authenticate()
    await expect(listProjectRuntimeInventory(projectFixture.id, 'target-1', false, '')).resolves.toEqual({ items: [runtimeInventoryFixture] })
  })

  it('issues one-time Project-scoped internal Registry credentials', async () => {
    authenticate()
    await expect(getInternalRegistry(projectFixture.id)).resolves.toEqual(internalRegistryInfoFixture)
    await expect(issueInternalRegistryCredential(projectFixture.id, { repository: 'team/api', actions: ['pull', 'push'] })).resolves.toEqual(internalRegistryCredentialFixture)
    await expect(listInternalRegistryImages(projectFixture.id)).resolves.toEqual([internalRegistryImageFixture])
    await expect(importInternalRegistryImage(projectFixture.id, internalRegistryImageFixture.event_id, {
      application_id: 'application-1', target_platform: 'linux/amd64',
    })).resolves.toEqual(importedInternalRegistryImageFixture)
  })

  it('preserves permission-denied error codes and request IDs', async () => {
    authenticate()
    server.use(permissionDeniedHandler)
    await expect(listProjects()).rejects.toMatchObject<Partial<ApiError>>({ status: 403, code: 'permission_denied', requestId: 'request-fixture-1' })
  })

  it('preserves shared rate-limit retry metadata', async () => {
    authenticate()
    server.use(rateLimitedHandler)
    await expect(listProjects()).rejects.toMatchObject<Partial<ApiError>>({ status: 429, code: 'rate_limited', retryAfter: 17 })
  })

  it('clears the browser session after server-side revocation', async () => {
    authenticate()
    server.use(revokedSessionHandler)
    await expect(getCurrentIdentity()).rejects.toMatchObject<Partial<ApiError>>({ status: 401, code: 'session_revoked' })
    expect(getSession()).toBeNull()
  })
})
