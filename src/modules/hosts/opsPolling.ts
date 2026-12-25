export const activeTaskStates = ['running', 'queued', 'validating', 'prepared', 'stopped', 'copying', 'verified', 'starting']

type Activity = {
  moving?: boolean
  upgrade?: { state: string }
  tasks?: { state: string }[]
  jobs?: { state: string }[]
}

export function opsRefreshInterval(data?: Activity) {
  const active = (task: { state: string }) => activeTaskStates.includes(task.state)
  if (!data || data.moving || (data.upgrade && active(data.upgrade)) ||
      data.tasks?.some(active) || data.jobs?.some(active)) return 5000
  return 30000
}
