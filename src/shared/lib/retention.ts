export function formatRetention(seconds: number, english: boolean) {
  if (!Number.isFinite(seconds) || seconds <= 0) return english ? 'unknown' : '未知'
  const hours = Math.round(seconds / 3600)
  if (hours % 24 === 0) {
    const days = hours / 24
    return english ? `${days} ${days === 1 ? 'day' : 'days'}` : `${days} 天`
  }
  return english ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : `${hours} 小时`
}

export function appendRetention(detail: string | undefined, seconds: number | undefined, english: boolean) {
  if (!seconds) return detail
  const note = english ? `Retention: ${formatRetention(seconds, true)}.` : `保留期：${formatRetention(seconds, false)}。`
  return detail ? `${detail} ${note}` : note
}
