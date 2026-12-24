import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import { getApiLanguage } from '../../shared/config/i18n'
import type { components } from '../../shared/api/generated/schema'
import { clearSession, getSession } from '../identity/session'

export type Project = components['schemas']['Project']
export type ProductApplication = components['schemas']['ProductApplication']
export type ProjectEnvironment = components['schemas']['ProjectEnvironment']
export type RuntimeTarget = components['schemas']['RuntimeTarget']
export type ProjectDeployment = components['schemas']['ProjectDeployment']
export type ApplicationRoute = components['schemas']['ApplicationRoute']
export type ProjectMember = components['schemas']['ProjectMember']
export type ProjectMemberRole = components['schemas']['ProjectMemberRole']
export type Release = components['schemas']['Release']
export type SourceRepository = components['schemas']['SourceRepository']
export type Build = components['schemas']['Build']
export type BuildConfiguration = components['schemas']['BuildConfiguration']
export type BuildTrigger = components['schemas']['BuildTrigger']
export type BuildTriggerCredential = components['schemas']['BuildTriggerCredential']
export type BuildHook = components['schemas']['BuildHook']
export type Artifact = components['schemas']['Artifact']
export type RegistryCredential = components['schemas']['RegistryCredential']
export type RepositoryCredential = components['schemas']['RepositoryCredential']
export type BuildLogPage = components['schemas']['BuildLogPage']
export type ArtifactEvidence = components['schemas']['ArtifactEvidence']
export type EvidenceVerification = components['schemas']['EvidenceVerification']
export type VulnerabilityObservation = components['schemas']['VulnerabilityObservation']
export type RuntimeInventoryState = components['schemas']['RuntimeInventoryState']
export type RuntimeContainerState = 'created' | 'running' | 'paused' | 'restarting' | 'removing' | 'exited' | 'dead'
export type RuntimeContainerHealth = 'healthy' | 'unhealthy' | 'starting' | 'none'
export type InternalRegistryInfo = components['schemas']['InternalRegistryInfo']
export type InternalRegistryCredential = components['schemas']['InternalRegistryCredential']
export type InternalRegistryImage = components['schemas']['InternalRegistryImage']
export type IssueInternalRegistryCredentialRequest = components['schemas']['IssueInternalRegistryCredentialRequest']
export type ImportInternalRegistryImageRequest = components['schemas']['ImportInternalRegistryImageRequest']
export type CreateArtifactReleaseRequest = components['schemas']['CreateArtifactReleaseRequest']
export type CreateProductApplicationRequest = components['schemas']['CreateProductApplicationRequest']
export type CreateProjectEnvironmentRequest = components['schemas']['CreateProjectEnvironmentRequest']
export type CreateRuntimeTargetRequest = components['schemas']['CreateRuntimeTargetRequest']
export type CreateReleaseRequest = components['schemas']['CreateReleaseRequest']
export type CreateProjectDeploymentRequest = components['schemas']['CreateProjectDeploymentRequest']
export type CreateRegistryCredentialRequest = components['schemas']['CreateRegistryCredentialRequest']
export type CreateRepositoryCredentialRequest = components['schemas']['CreateRepositoryCredentialRequest']
export type CreateSourceRepositoryRequest = components['schemas']['CreateSourceRepositoryRequest']
export type CreateBuildConfigurationRequest = components['schemas']['CreateBuildConfigurationRequest']
export type PatchBuildConfigurationRequest = components['schemas']['PatchBuildConfigurationRequest']
export type TriggerManualBuildRequest = components['schemas']['TriggerManualBuildRequest']
export type RegisterExternalArtifactRequest = components['schemas']['RegisterExternalArtifactRequest']
export type CreateBuildTriggerRequest = components['schemas']['CreateBuildTriggerRequest']
export type CreateBuildHookRequest = components['schemas']['CreateBuildHookRequest']
export type ApplicationRouteRequest = components['schemas']['ApplicationRouteRequest']
export type UpdateApplicationRouteRequest = components['schemas']['UpdateApplicationRouteRequest']

export async function listProjects() {
  const { data, error, response } = await apiClient.GET('/api/v1/projects')
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createProject(name: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects', { body: { name } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listApplications(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/applications', {
    params: { path: { project_id: projectId } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createApplication(projectId: string, body: CreateProductApplicationRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/applications', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function deleteApplication(projectId: string, applicationId: string) {
  const { error, response } = await apiClient.DELETE('/api/v1/projects/{project_id}/applications/{application_id}', { params: { path: { project_id: projectId, application_id: applicationId } } })
  if (!response.ok) throw createApiError(error, response)
}

export async function listReleases(projectId: string, applicationId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/applications/{application_id}/releases', { params: { path: { project_id: projectId, application_id: applicationId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createRelease(projectId: string, applicationId: string, body: CreateReleaseRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/applications/{application_id}/releases', { params: { path: { project_id: projectId, application_id: applicationId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listEnvironments(projectId: string, applicationId?: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/environments', {
    params: { path: { project_id: projectId }, query: applicationId ? { application_id: applicationId } : {} },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createEnvironment(projectId: string, body: CreateProjectEnvironmentRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/environments', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function deleteEnvironment(projectId: string, environmentId: string) {
  const { error, response } = await apiClient.DELETE('/api/v1/projects/{project_id}/environments/{environment_id}', { params: { path: { project_id: projectId, environment_id: environmentId } } })
  if (!response.ok) throw createApiError(error, response)
}

export async function listRuntimeTargets(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/runtime-targets', {
    params: { path: { project_id: projectId } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function listProjectRuntimeInventory(projectId: string, runtimeTargetId: string, includeAbsent: boolean, cursor: string, state: RuntimeContainerState | '' = '', health: RuntimeContainerHealth | '' = '') {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/runtime-inventory', {
    params: { path: { project_id: projectId }, query: { kind: 'container', limit: 100, include_absent: includeAbsent, ...(runtimeTargetId ? { runtime_target_id: runtimeTargetId } : {}), ...(state ? { state } : {}), ...(health ? { health } : {}), ...(cursor ? { cursor } : {}) } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getInternalRegistry(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/internal-registry', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function issueInternalRegistryCredential(projectId: string, body: IssueInternalRegistryCredentialRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/internal-registry/credentials', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listInternalRegistryImages(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/internal-registry/images', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function importInternalRegistryImage(projectId: string, eventId: string, body: ImportInternalRegistryImageRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/internal-registry/images/{event_id}:import', {
    params: { path: { project_id: projectId, event_id: eventId } },
    body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createRuntimeTarget(projectId: string, body: CreateRuntimeTargetRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/runtime-targets', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function deleteRuntimeTarget(projectId: string, runtimeTargetId: string) {
  const { error, response } = await apiClient.DELETE('/api/v1/projects/{project_id}/runtime-targets/{runtime_target_id}', { params: { path: { project_id: projectId, runtime_target_id: runtimeTargetId } } })
  if (!response.ok) throw createApiError(error, response)
}

export async function probeRuntimeTarget(projectId: string, runtimeTargetId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/runtime-targets/{runtime_target_id}/probe', {
    params: { path: { project_id: projectId, runtime_target_id: runtimeTargetId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listDeployments(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/deployments', {
    params: { path: { project_id: projectId }, query: {} },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getDeployment(projectId: string, deploymentId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/deployments/{deployment_id}', {
    params: { path: { project_id: projectId, deployment_id: deploymentId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createDeployment(projectId: string, body: CreateProjectDeploymentRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/deployments', { params: { path: { project_id: projectId }, header: { 'Idempotency-Key': crypto.randomUUID() } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function approveDeployment(projectId: string, deploymentId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/deployments/{deployment_id}/approve', { params: { path: { project_id: projectId, deployment_id: deploymentId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function rejectDeployment(projectId: string, deploymentId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/deployments/{deployment_id}/reject', { params: { path: { project_id: projectId, deployment_id: deploymentId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function cancelDeployment(projectId: string, deploymentId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/deployments/{deployment_id}/cancel', { params: { path: { project_id: projectId, deployment_id: deploymentId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function retryDeployment(projectId: string, deploymentId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/deployments/{deployment_id}/retry', { params: { path: { project_id: projectId, deployment_id: deploymentId }, header: { 'Idempotency-Key': crypto.randomUUID() } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function rollbackDeployment(projectId: string, deploymentId: string, releaseId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/deployments/{deployment_id}/rollback', { params: { path: { project_id: projectId, deployment_id: deploymentId }, header: { 'Idempotency-Key': crypto.randomUUID() } }, body: { release_id: releaseId } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listApplicationRoutes(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/application-routes', {
    params: { path: { project_id: projectId } },
  })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getApplicationRoute(projectId: string, applicationRouteId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/application-routes/{application_route_id}', { params: { path: { project_id: projectId, application_route_id: applicationRouteId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createApplicationRoute(projectId: string, body: ApplicationRouteRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/application-routes', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateApplicationRoute(projectId: string, applicationRouteId: string, body: UpdateApplicationRouteRequest) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/application-routes/{application_route_id}', { params: { path: { project_id: projectId, application_route_id: applicationRouteId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function deleteApplicationRoute(projectId: string, applicationRouteId: string) {
  const { error, response } = await apiClient.DELETE('/api/v1/projects/{project_id}/application-routes/{application_route_id}', { params: { path: { project_id: projectId, application_route_id: applicationRouteId } } })
  if (!response.ok) throw createApiError(error, response)
}

export async function listProjectMembers(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/members', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createProjectMember(projectId: string, email: string, role: ProjectMemberRole) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/members', { params: { path: { project_id: projectId } }, body: { email, role } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateProjectMember(projectId: string, item: ProjectMember, role: ProjectMemberRole) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/members/{user_id}', { params: { path: { project_id: projectId, user_id: item.user_id } }, body: { role, expected_version: item.version } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function deleteProjectMember(projectId: string, item: ProjectMember) {
  const { error, response } = await apiClient.DELETE('/api/v1/projects/{project_id}/members/{user_id}', {
    params: { path: { project_id: projectId, user_id: item.user_id }, query: { expected_version: item.version } },
  })
  if (!response.ok) throw createApiError(error, response)
}

export async function listSourceRepositories(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/source-repositories', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getSourceRepository(projectId: string, sourceRepositoryId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/source-repositories/{source_repository_id}', { params: { path: { project_id: projectId, source_repository_id: sourceRepositoryId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createSourceRepository(projectId: string, body: CreateSourceRepositoryRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/source-repositories', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function probeSourceRepository(projectId: string, sourceRepositoryId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/source-repositories/{source_repository_id}/probe', { params: { path: { project_id: projectId, source_repository_id: sourceRepositoryId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listBuildConfigurations(projectId: string, applicationId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations', { params: { path: { project_id: projectId, application_id: applicationId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getBuildConfiguration(projectId: string, applicationId: string, buildConfigurationId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations/{build_configuration_id}', { params: { path: { project_id: projectId, application_id: applicationId, build_configuration_id: buildConfigurationId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createBuildConfiguration(projectId: string, applicationId: string, body: CreateBuildConfigurationRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations', { params: { path: { project_id: projectId, application_id: applicationId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateBuildConfiguration(projectId: string, applicationId: string, buildConfigurationId: string, body: PatchBuildConfigurationRequest) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations/{build_configuration_id}', { params: { path: { project_id: projectId, application_id: applicationId, build_configuration_id: buildConfigurationId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listBuildTriggers(projectId: string, applicationId: string, buildConfigurationId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations/{build_configuration_id}/triggers', { params: { path: { project_id: projectId, application_id: applicationId, build_configuration_id: buildConfigurationId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createBuildTrigger(projectId: string, applicationId: string, buildConfigurationId: string, body: CreateBuildTriggerRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations/{build_configuration_id}/triggers', { params: { path: { project_id: projectId, application_id: applicationId, build_configuration_id: buildConfigurationId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function revokeBuildTrigger(projectId: string, applicationId: string, buildConfigurationId: string, buildTriggerId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations/{build_configuration_id}/triggers/{build_trigger_id}:revoke', { params: { path: { project_id: projectId, application_id: applicationId, build_configuration_id: buildConfigurationId, build_trigger_id: buildTriggerId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listBuildHooks(projectId: string, applicationId: string, buildConfigurationId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations/{build_configuration_id}/hooks', { params: { path: { project_id: projectId, application_id: applicationId, build_configuration_id: buildConfigurationId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createBuildHook(projectId: string, applicationId: string, buildConfigurationId: string, body: CreateBuildHookRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations/{build_configuration_id}/hooks', { params: { path: { project_id: projectId, application_id: applicationId, build_configuration_id: buildConfigurationId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function revokeBuildHook(projectId: string, applicationId: string, buildConfigurationId: string, buildHookId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/applications/{application_id}/build-configurations/{build_configuration_id}/hooks/{build_hook_id}:revoke', { params: { path: { project_id: projectId, application_id: applicationId, build_configuration_id: buildConfigurationId, build_hook_id: buildHookId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function triggerManualBuild(projectId: string, body: TriggerManualBuildRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/builds', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listBuilds(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/builds', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function listArtifacts(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/artifacts', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function registerExternalArtifact(projectId: string, body: RegisterExternalArtifactRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/artifacts', {
    params: { path: { project_id: projectId }, header: { 'Idempotency-Key': crypto.randomUUID() } },
    body,
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listRegistryCredentials(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/registry-credentials', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createRegistryCredential(projectId: string, body: CreateRegistryCredentialRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/registry-credentials', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listRepositoryCredentials(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/repository-credentials', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function createRepositoryCredential(projectId: string, body: CreateRepositoryCredentialRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/repository-credentials', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getBuild(projectId: string, buildId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/builds/{build_id}', { params: { path: { project_id: projectId, build_id: buildId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function readBuildLogs(projectId: string, buildId: string, cursor?: string, check?: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/builds/{build_id}/logs', { params: { path: { project_id: projectId, build_id: buildId }, query: { limit: 200, ...(check ? {check} : {}), ...(cursor ? { cursor } : {}) } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function approveBuild(projectId: string, buildId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/builds/{build_id}:approve', { params: { path: { project_id: projectId, build_id: buildId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function cancelBuild(projectId: string, buildId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/builds/{build_id}:cancel', { params: { path: { project_id: projectId, build_id: buildId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function retryBuild(projectId: string, buildId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/builds/{build_id}:retry', { params: { path: { project_id: projectId, build_id: buildId } }, body: { idempotency_key: crypto.randomUUID() } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function getArtifact(projectId: string, artifactId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/artifacts/{artifact_id}', { params: { path: { project_id: projectId, artifact_id: artifactId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createReleaseFromArtifact(projectId: string, artifactId: string, body: CreateArtifactReleaseRequest = {}) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/artifacts/{artifact_id}:create-release', { params: { path: { project_id: projectId, artifact_id: artifactId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listArtifactEvidence(projectId: string, artifactId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/artifacts/{artifact_id}/evidence', { params: { path: { project_id: projectId, artifact_id: artifactId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getArtifactEvidence(projectId: string, artifactId: string, evidenceId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/artifacts/{artifact_id}/evidence/{evidence_id}', { params: { path: { project_id: projectId, artifact_id: artifactId, evidence_id: evidenceId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function listArtifactVerifications(projectId: string, artifactId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/artifacts/{artifact_id}/verifications', { params: { path: { project_id: projectId, artifact_id: artifactId } } })
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getVulnerabilityObservation(projectId: string, artifactId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/artifacts/{artifact_id}/vulnerability-observation', { params: { path: { project_id: projectId, artifact_id: artifactId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function scheduleArtifactVulnerabilityScan(projectId: string, artifactId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/artifacts/{artifact_id}/vulnerability-scans', {
    params: { path: { project_id: projectId, artifact_id: artifactId }, header: { 'Idempotency-Key': crypto.randomUUID() } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function scheduleArtifactSignatureVerification(projectId: string, artifactId: string, policyId: string) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/artifacts/{artifact_id}/signature-verifications', {
    params: { path: { project_id: projectId, artifact_id: artifactId }, header: { 'Idempotency-Key': crypto.randomUUID() } },
    body: { policy_id: policyId },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function downloadArtifactEvidence(projectId: string, artifactId: string, evidence: ArtifactEvidence) {
  const session = getSession()
  const response = await fetch(`/api/v1/projects/${encodeURIComponent(projectId)}/artifacts/${encodeURIComponent(artifactId)}/evidence/${encodeURIComponent(evidence.id)}:download`, {
    headers: { Accept: 'application/json', 'Accept-Language': getApiLanguage(), 'X-Request-ID': crypto.randomUUID(), ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}) },
    cache: 'no-store', credentials: 'same-origin',
  })
  if (!response.ok) {
    if (response.status === 401 && session) clearSession()
    const error: unknown = await response.json().catch(() => undefined)
    throw createApiError(error, response)
  }
  const blob = await response.blob()
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? `${evidence.kind}-${evidence.id}.json`
  return { blob, filename }
}

export async function listTargetResources(project: string, target: string, kind: 'network' | 'volume', cursor = '') {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/runtime-inventory', {
    params: { path: { project_id: project }, query: { kind, runtime_target_id: target, limit: 100, ...(cursor ? { cursor } : {}) } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export type ResourceAction = 'volume_create' | 'volume_delete' | 'network_create' | 'network_delete' | 'network_connect' | 'network_disconnect'
export async function changeResource(projectId: string, target: string, name: string, action: ResourceAction, container?: string) {
  const { error, response } = await apiClient.POST('/api/v1/projects/{project_id}/runtime-inventory', {
    params: { path: { project_id: projectId } },
    body: { ...(container ? { runtime_id: container } : {}), runtime_target_id: target, name, action },
  })
  if (!response.ok) throw createApiError(error, response)
}

export async function changeContainer(projectId: string, item: RuntimeInventoryState, action: 'start' | 'stop' | 'restart') {
  const { error, response } = await apiClient.POST('/api/v1/projects/{project_id}/runtime-inventory', {
    params: { path: { project_id: projectId } },
    body: { runtime_id: item.runtime_id, runtime_target_id: item.runtime_target_id, action },
  })
  if (!response.ok) throw createApiError(error, response)
}

export type RegistryCleanupItem = components['schemas']['RegistryCleanupItem']
export async function cleanupTags(projectId: string, body: components['schemas']['RegistryCleanupRequest']) {
  const { data, error, response } = await apiClient.POST('/api/v1/projects/{project_id}/internal-registry/cleanup', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data.items
}

export type RegistrySchedule = components['schemas']['RegistrySchedule']
export type RegistryScheduleRequest = components['schemas']['RegistryScheduleRequest']

export async function getRegistrySchedule(projectId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/projects/{project_id}/internal-registry/cleanup-schedule', { params: { path: { project_id: projectId } } })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateRegistrySchedule(projectId: string, body: RegistryScheduleRequest) {
  const { data, error, response } = await apiClient.PUT('/api/v1/projects/{project_id}/internal-registry/cleanup-schedule', { params: { path: { project_id: projectId } }, body })
  if (!data) throw createApiError(error, response)
  return data
}
