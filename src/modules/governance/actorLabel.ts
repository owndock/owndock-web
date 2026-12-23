type ActorIdentity = { id: string; email: string; display_name?: string }

export function actorLabel(actorId: string, identities: ActorIdentity[] | undefined, current: ActorIdentity | null | undefined, english: boolean) {
  if (actorId === 'system') return english ? 'System' : '系统'
  if (actorId === 'system:operator-recovery') return english ? 'Installation operator recovery' : '系统运维恢复'
  if (actorId.startsWith('system:')) return english ? 'Automated task' : '自动任务'
  const identity = current?.id === actorId ? current : identities?.find((item) => item.id === actorId)
  if (identity) return identity.display_name?.trim() || identity.email
  const shortId = actorId.length > 12 ? `${actorId.slice(0, 8)}…` : actorId
  return english ? `Unknown user · ${shortId}` : `未知用户 · ${shortId}`
}
