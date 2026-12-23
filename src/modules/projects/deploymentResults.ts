import type { ProjectDeployment } from './api'

type Result = Pick<ProjectDeployment, 'id' | 'status' | 'project_id'>

export function deploymentResults(project: string) {
  const known = new Map<string, Result['status']>()
  const final = new Set(['succeeded', 'failed', 'canceled'])
  let initialized = false
  return (rows: Result[], list: boolean) => {
    const changes = new Set<string>()
    for (const row of rows) {
      if (row.project_id !== project) continue
      const before = known.get(row.id)
      if (before && final.has(before)) continue
      if ((before || (list && initialized)) && final.has(row.status)) changes.add(row.id)
      known.set(row.id, row.status)
    }
    if (list) initialized = true
    return changes
  }
}
