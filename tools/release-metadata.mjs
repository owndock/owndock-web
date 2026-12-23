const semverPattern = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-((?:0|[1-9][0-9]*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/
const utcDateTimePattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?Z$/

export const isSemVer = (value) => typeof value === 'string' && semverPattern.test(value)

export const isReleaseCommit = (value) => typeof value === 'string' && /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(value)

export const isOpenAPIDigest = (value) => typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value)

export const isUTCDateTime = (value) => {
  if (typeof value !== 'string') return false
  const match = utcDateTimePattern.exec(value)
  if (!match) return false
  const parsed = Date.parse(value)
  if (Number.isNaN(parsed)) return false
  const date = new Date(parsed)
  return date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() + 1 === Number(match[2]) &&
    date.getUTCDate() === Number(match[3]) &&
    date.getUTCHours() === Number(match[4]) &&
    date.getUTCMinutes() === Number(match[5]) &&
    date.getUTCSeconds() === Number(match[6])
}
