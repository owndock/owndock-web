import { Navigate, useParams } from 'react-router-dom'

import { Repositories, BuildConfigurations, Builds, Artifacts } from './BuildResources'
import { InternalRegistry, Credentials } from './RegistryResources'
import { Applications, Releases, Environments } from './ApplicationResources'
import { Targets, ProjectContainers } from './RuntimeResources'
import { Deployments, Routes } from './DeploymentResources'
import { ProjectMembers } from './ProjectMembers'

export function ProjectResourcesPage() {
  const { projectId, module } = useParams()
  if (!projectId || !module) return <Navigate to="/projects" replace />
  if (module === 'runtime-inventory') return <Navigate to={`/projects/${projectId}/containers`} replace />
  if (module === 'applications') return <Applications projectId={projectId} />
  if (module === 'releases') return <Releases projectId={projectId} />
  if (module === 'repositories') return <Repositories projectId={projectId} />
  if (module === 'build-configurations') return <BuildConfigurations projectId={projectId} />
  if (module === 'builds') return <Builds projectId={projectId} />
  if (module === 'artifacts') return <Artifacts projectId={projectId} />
  if (module === 'registry') return <InternalRegistry projectId={projectId} />
  if (module === 'credentials') return <Credentials projectId={projectId} />
  if (module === 'environments') return <Environments projectId={projectId} />
  if (module === 'runtime-targets') return <Targets projectId={projectId} />
  if (module === 'containers') return <ProjectContainers projectId={projectId} />
  if (module === 'deployments') return <Deployments projectId={projectId} />
  if (module === 'project-members') return <ProjectMembers projectId={projectId} />
  if (module === 'application-routes') return <Routes projectId={projectId} />
  return <Navigate to={`/projects/${projectId}`} replace />
}
