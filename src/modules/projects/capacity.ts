type Resources = { cpu_milli: number; memory_bytes: number }
type Sample = Resources & { disk_bytes: number; online: boolean; updated: number }

export function rankHosts<T extends { managed_host_id?: string }>(
  agents: T[], samples?: Record<string, Sample>, request?: Resources, now = Date.now() / 1000,
) {
  const seen = new Set<string>()
  if (!samples || !request || !(request.cpu_milli > 0 && request.memory_bytes > 0)) return []
  return agents.flatMap(target => {
    const host = target.managed_host_id
    if (!host || seen.has(host)) return []
    seen.add(host)
    const s = samples[host]
    if (!s?.online || now - s.updated > 30 || s.updated > now + 2) return []
    const score = Math.min(s.cpu_milli / request.cpu_milli, s.memory_bytes / request.memory_bytes, s.disk_bytes / (512 * 1024 ** 2))
    return score >= 1 ? [{ target, score }] : []
  }).sort((a, b) => b.score - a.score).slice(0, 8).map(item => item.target)
}
