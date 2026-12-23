type ReleaseReferenceProps = {
  image?: string | undefined
  id: string
  english: boolean
  technicalId?: boolean
}

export function formatReleaseReference(image: string | undefined, english: boolean): string {
  const value = image?.trim() ?? ''
  const marker = '@sha256:'
  const markerIndex = value.lastIndexOf(marker)
  if (markerIndex <= 0) return english ? 'Release information unavailable' : '发布版本信息不可用'
  const repository = value.slice(0, markerIndex)
  const digest = value.slice(markerIndex + marker.length)
  if (!/^[a-f0-9]{64}$/.test(digest)) return english ? 'Release information unavailable' : '发布版本信息不可用'
  const segments = repository.split('/').filter(Boolean)
  const readableRepository = segments.length > 2 ? segments.slice(-2).join('/') : repository
  return `${readableRepository}@${digest.slice(0, 12)}`
}

export function shortReleaseID(id: string): string {
  return id.length > 16 ? `${id.slice(0, 16)}…` : id
}

export function ReleaseReference({ image, id, english, technicalId = true }: ReleaseReferenceProps) {
  return <span className="alert-name" title={image}><strong>{formatReleaseReference(image, english)}</strong>{technicalId ? <small>Release ID · {shortReleaseID(id)}</small> : null}</span>
}
