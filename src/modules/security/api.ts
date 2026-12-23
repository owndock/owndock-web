import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type DeploymentPolicy = components['schemas']['DeploymentPolicy']
export type DeploymentPolicyRequest = components['schemas']['DeploymentPolicyRequest']
export type UpdateDeploymentPolicyRequest = components['schemas']['UpdateDeploymentPolicyRequest']
export type SignatureTrustPolicy = components['schemas']['SignatureTrustPolicy']
export type SignatureTrustPolicyRequest = components['schemas']['SignatureTrustPolicyRequest']
export type UpdateSignatureTrustPolicyRequest = components['schemas']['UpdateSignatureTrustPolicyRequest']
export type SignatureSigningProfile = components['schemas']['SignatureSigningProfile']
export type SignatureSigningProfileRequest = components['schemas']['SignatureSigningProfileRequest']
export type UpdateSignatureSigningProfileRequest = components['schemas']['UpdateSignatureSigningProfileRequest']
export type VulnerabilityWaiver = components['schemas']['VulnerabilityWaiver']
export type VulnerabilityWaiverRequest = components['schemas']['VulnerabilityWaiverRequest']
export type VulnerabilityWaiverPage = { items: VulnerabilityWaiver[]; next_cursor: string }

export async function listDeploymentPolicies(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/deployment-policies', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getDeploymentPolicy(projectId: string, policyId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/deployment-policies/{policy_id}', { params: { path: { project_id: projectId, policy_id: policyId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createDeploymentPolicy(projectId: string, body: DeploymentPolicyRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/deployment-policies', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateDeploymentPolicy(projectId: string, policy: DeploymentPolicy, body: Omit<DeploymentPolicyRequest, 'scope' | 'environment_id'>) {
  const request: UpdateDeploymentPolicyRequest = { ...body, scope: policy.scope, ...(policy.environment_id ? { environment_id: policy.environment_id } : {}), expected_version: policy.version }
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/deployment-policies/{policy_id}', { params: { path: { project_id: projectId, policy_id: policy.id } }, body: request })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listSignatureTrustPolicies(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/signature-trust-policies', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getSignatureTrustPolicy(projectId: string, policyId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/signature-trust-policies/{policy_id}', { params: { path: { project_id: projectId, policy_id: policyId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createSignatureTrustPolicy(projectId: string, body: SignatureTrustPolicyRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/signature-trust-policies', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateSignatureTrustPolicy(projectId: string, policyId: string, body: UpdateSignatureTrustPolicyRequest) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/signature-trust-policies/{policy_id}', { params: { path: { project_id: projectId, policy_id: policyId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listSignatureSigningProfiles(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/signature-signing-profiles', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getSignatureSigningProfile(projectId: string, profileId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/signature-signing-profiles/{profile_id}', { params: { path: { project_id: projectId, profile_id: profileId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createSignatureSigningProfile(projectId: string, body: SignatureSigningProfileRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/signature-signing-profiles', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateSignatureSigningProfile(projectId: string, profileId: string, body: UpdateSignatureSigningProfileRequest) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/signature-signing-profiles/{profile_id}', { params: { path: { project_id: projectId, profile_id: profileId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listVulnerabilityWaivers(projectId: string, cursor?: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/vulnerability-waivers', { params: { path: { project_id: projectId }, query: { limit: 20, status: 'all', ...(cursor ? { cursor } : {}) } } })
  if (!data) throw createApiError(error, response)
  return data satisfies VulnerabilityWaiverPage
}

export async function getVulnerabilityWaiver(projectId: string, waiverId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/vulnerability-waivers/{waiver_id}', { params: { path: { project_id: projectId, waiver_id: waiverId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createVulnerabilityWaiver(projectId: string, body: VulnerabilityWaiverRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/vulnerability-waivers', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function revokeVulnerabilityWaiver(projectId: string, waiver: VulnerabilityWaiver, reason: string) {
  if (waiver.version !== 1) throw new Error('Only an active waiver can be revoked')
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/vulnerability-waivers/{waiver_id}:revoke', { params: { path: { project_id: projectId, waiver_id: waiver.id } }, body: { reason, expected_version: waiver.version } })
  if (!data) throw createApiError(error, response)
  return data
}
