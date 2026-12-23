import { queryOptions } from '@tanstack/react-query'

import { getDeploymentPolicy, getSignatureSigningProfile, getSignatureTrustPolicy, getVulnerabilityWaiver, listDeploymentPolicies, listSignatureSigningProfiles, listSignatureTrustPolicies, listVulnerabilityWaivers } from './api'

export const securityKeys = {
  deployment: (projectId: string) => ['projects', projectId, 'deployment-policies'] as const,
  trust: (projectId: string) => ['projects', projectId, 'signature-trust-policies'] as const,
  signing: (projectId: string) => ['projects', projectId, 'signature-signing-profiles'] as const,
  deploymentDetail: (projectId: string, policyId: string) => ['projects', projectId, 'deployment-policies', 'detail', policyId] as const,
  trustDetail: (projectId: string, policyId: string) => ['projects', projectId, 'signature-trust-policies', 'detail', policyId] as const,
  signingDetail: (projectId: string, profileId: string) => ['projects', projectId, 'signature-signing-profiles', 'detail', profileId] as const,
  waivers: (projectId: string) => ['projects', projectId, 'vulnerability-waivers'] as const,
  waiver: (projectId: string, waiverId: string) => ['projects', projectId, 'vulnerability-waivers', 'detail', waiverId] as const,
}

export const deploymentPoliciesQuery = (projectId: string) => queryOptions({ queryKey: securityKeys.deployment(projectId), queryFn: () => listDeploymentPolicies(projectId) })
export const signatureTrustPoliciesQuery = (projectId: string) => queryOptions({ queryKey: securityKeys.trust(projectId), queryFn: () => listSignatureTrustPolicies(projectId) })
export const signatureSigningProfilesQuery = (projectId: string) => queryOptions({ queryKey: securityKeys.signing(projectId), queryFn: () => listSignatureSigningProfiles(projectId) })
export const deploymentPolicyQuery = (projectId: string, policyId: string) => queryOptions({ queryKey: securityKeys.deploymentDetail(projectId, policyId), queryFn: () => getDeploymentPolicy(projectId, policyId), enabled: Boolean(projectId && policyId) })
export const signatureTrustPolicyQuery = (projectId: string, policyId: string) => queryOptions({ queryKey: securityKeys.trustDetail(projectId, policyId), queryFn: () => getSignatureTrustPolicy(projectId, policyId), enabled: Boolean(projectId && policyId) })
export const signatureSigningProfileQuery = (projectId: string, profileId: string) => queryOptions({ queryKey: securityKeys.signingDetail(projectId, profileId), queryFn: () => getSignatureSigningProfile(projectId, profileId), enabled: Boolean(projectId && profileId) })
export const vulnerabilityWaiversQuery = (projectId: string, cursor?: string) => queryOptions({ queryKey: [...securityKeys.waivers(projectId), cursor ?? ''], queryFn: () => listVulnerabilityWaivers(projectId, cursor) })
export const vulnerabilityWaiverQuery = (projectId: string, waiverId: string) => queryOptions({ queryKey: securityKeys.waiver(projectId, waiverId), queryFn: () => getVulnerabilityWaiver(projectId, waiverId), enabled: Boolean(projectId && waiverId) })
