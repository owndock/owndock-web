import { useQuery } from '@tanstack/react-query'

import type { ProjectMemberRole } from './api'
import { projectMembersQuery } from './queries'
import { useAuth } from '../identity/AuthContext'

export function useProjectAccess(projectId: string) {
  const { user } = useAuth()
  const memberships = useQuery({ ...projectMembersQuery(projectId), enabled: projectId.length > 0 })
  const explicit = memberships.data?.find((item) => item.user_id === user?.id)?.role
  type EffectiveRole = ProjectMemberRole | 'owner'
  const roles: EffectiveRole[] = [user?.role, explicit].filter((value): value is EffectiveRole => Boolean(value))
  const rank: Record<EffectiveRole, number> = { viewer: 1, developer: 2, maintainer: 3, owner: 4 }
  const effective = roles.sort((left, right) => rank[right] - rank[left])[0] ?? 'viewer'
  return { role: effective, canDevelop: rank[effective] >= rank.developer, canMaintain: rank[effective] >= rank.maintainer, isPending: memberships.isPending, isError: memberships.isError }
}
