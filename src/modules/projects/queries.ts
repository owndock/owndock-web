import { fetchOptions } from '../../shared/ui/resourcePages'
import { queryOptions } from '@tanstack/react-query'

import { getApplicationRoute, getArtifact, getArtifactEvidence, getBuild, getBuildConfiguration, getDeployment, getInternalRegistry, getSourceRepository, getVulnerabilityObservation, listApplicationRoutes, listApplications, listArtifactEvidence, listArtifacts, listArtifactVerifications, listBuildConfigurations, listBuilds, listDeployments, listEnvironments, listInternalRegistryImages, listProjectMembers, listProjectRuntimeInventory, listProjects, listRegistryCredentials, listReleases, listRepositoryCredentials, listRuntimeTargets, listSourceRepositories, type RuntimeContainerHealth, type RuntimeContainerState } from './api'

export const projectKeys = {
  all: ['projects'] as const,
  detail: (projectId: string) => ['projects', projectId] as const,
  overview: (projectId: string, resource: string) => ['projects', projectId, resource] as const,
}

export const projectsQuery = () => queryOptions({ queryKey: projectKeys.all, queryFn: listProjects })
export const applicationsQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'applications'), queryFn: () => listApplications(id) })
export const releasesQuery = (projectId: string, applicationId: string) => queryOptions({ queryKey: ['projects', projectId, 'applications', applicationId, 'releases'], queryFn: () => listReleases(projectId, applicationId), enabled: Boolean(projectId && applicationId) })
export const environmentsQuery = (id: string, applicationId = '') => queryOptions({
  queryKey: [...projectKeys.overview(id, 'environments'), applicationId],
  queryFn: () => listEnvironments(id, applicationId),
})
export const targetsQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'targets'), queryFn: () => listRuntimeTargets(id) })
export const runtimeInventoryQuery = (projectId: string, runtimeTargetId: string, includeAbsent: boolean, cursor: string, state: RuntimeContainerState | '', health: RuntimeContainerHealth | '') => queryOptions({ queryKey: ['projects', projectId, 'containers', runtimeTargetId, includeAbsent, state, health, cursor], queryFn: () => listProjectRuntimeInventory(projectId, runtimeTargetId, includeAbsent, cursor, state, health) })
export const internalRegistryQuery = (projectId: string) => queryOptions({ queryKey: ['projects', projectId, 'internal-registry'], queryFn: () => getInternalRegistry(projectId) })
export const internalRegistryImagesQuery = (projectId: string) => queryOptions({ queryKey: ['projects', projectId, 'internal-registry', 'images'], queryFn: () => listInternalRegistryImages(projectId), refetchInterval: 15_000 })
export const deploymentsQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'deployments'), queryFn: () => listDeployments(id), refetchInterval: 15_000 })
export const deploymentQuery = (projectId: string, deploymentId: string) => queryOptions({ queryKey: ['projects', projectId, 'deployments', deploymentId], queryFn: () => getDeployment(projectId, deploymentId), enabled: Boolean(projectId && deploymentId), refetchInterval: (query) => query.state.data && ['pending_approval', 'queued', 'preparing', 'deploying', 'committing', 'canceling'].includes(query.state.data.status) ? 5_000
  : query.state.data?.status === 'succeeded' && query.state.data.rollout?.watch && !['requested', 'superseded'].includes(query.state.data.report?.state ?? '') ? 15_000 : false })
export const routesQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'routes'), queryFn: () => listApplicationRoutes(id) })
export const routeQuery = (projectId: string, routeId: string) => queryOptions({ queryKey: ['projects', projectId, 'routes', routeId], queryFn: () => getApplicationRoute(projectId, routeId), enabled: Boolean(projectId && routeId) })
export const projectMembersQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'members'), queryFn: () => listProjectMembers(id) })
export const repositoriesQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'repositories'), queryFn: () => listSourceRepositories(id) })
export const repositoryQuery = (projectId: string, repositoryId: string) => queryOptions({ queryKey: ['projects', projectId, 'repositories', repositoryId], queryFn: () => getSourceRepository(projectId, repositoryId), enabled: Boolean(projectId && repositoryId) })
export const buildConfigurationsQuery = (projectId: string, applicationId: string) => queryOptions({ queryKey: ['projects', projectId, 'applications', applicationId, 'build-configurations'], queryFn: () => listBuildConfigurations(projectId, applicationId), enabled: Boolean(projectId && applicationId) })
export const buildConfigurationQuery = (projectId: string, applicationId: string, configurationId: string) => queryOptions({ queryKey: ['projects', projectId, 'applications', applicationId, 'build-configurations', configurationId], queryFn: () => getBuildConfiguration(projectId, applicationId, configurationId), enabled: Boolean(projectId && applicationId && configurationId), refetchInterval: query => query.state.data?.schedule ? 30_000 : false })
export const buildsQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'builds'), queryFn: () => listBuilds(id), refetchInterval: 15_000 })
export const artifactsQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'artifacts'), queryFn: () => listArtifacts(id) })
export const registryCredentialsQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'registry-credentials'), queryFn: () => listRegistryCredentials(id) })
export const repositoryCredentialsQuery = (id: string) => queryOptions({ queryKey: projectKeys.overview(id, 'repository-credentials'), queryFn: () => listRepositoryCredentials(id) })
export const buildQuery = (projectId: string, buildId: string) => queryOptions({ queryKey: ['build', projectId, buildId], queryFn: () => getBuild(projectId, buildId), refetchInterval: (query) => query.state.data && ['queued', 'checking_out', 'building', 'pushing', 'canceling'].includes(query.state.data.status) ? 5_000 : false })
export const artifactQuery = (projectId: string, artifactId: string) => queryOptions({ queryKey: ['artifact', projectId, artifactId], queryFn: () => getArtifact(projectId, artifactId) })
export const artifactEvidenceQuery = (projectId: string, artifactId: string) => queryOptions({ queryKey: ['artifact-evidence', projectId, artifactId], queryFn: () => listArtifactEvidence(projectId, artifactId) })
export const artifactEvidenceDetailQuery = (projectId: string, artifactId: string, evidenceId: string) => queryOptions({ queryKey: ['artifact-evidence', projectId, artifactId, evidenceId], queryFn: () => getArtifactEvidence(projectId, artifactId, evidenceId), enabled: Boolean(projectId && artifactId && evidenceId) })
export const artifactVerificationsQuery = (projectId: string, artifactId: string) => queryOptions({ queryKey: ['artifact-verifications', projectId, artifactId], queryFn: () => listArtifactVerifications(projectId, artifactId) })
export const vulnerabilityObservationQuery = (projectId: string, artifactId: string) => queryOptions({ queryKey: ['artifact-vulnerability', projectId, artifactId], queryFn: () => getVulnerabilityObservation(projectId, artifactId), retry: false })

// Default selection and empty states only need a bounded first page.
export const projectChoicesQuery = () => queryOptions({
  queryKey: [...projectKeys.all, 'picker-first-page'],
  queryFn: async ({ signal }) => {
    const page = await fetchOptions({ kind: 'projects' }, signal)
    return page.items.flatMap(row => 'name' in row ? [{ id: row.id, name: row.name }] : [])
  },
})
