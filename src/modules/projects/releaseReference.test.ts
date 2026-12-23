import { describe, expect, it } from 'vitest'

import { formatReleaseReference, shortReleaseID } from './releaseReference'

describe('releaseReference', () => {
  it('uses the immutable image repository and a short digest as the readable label', () => {
    expect(formatReleaseReference(`registry.example.test/payments/api@sha256:${'a'.repeat(64)}`, false))
      .toBe('payments/api@aaaaaaaaaaaa')
  })

  it('does not expose an internal id as the fallback label', () => {
    expect(formatReleaseReference(undefined, false)).toBe('发布版本信息不可用')
    expect(formatReleaseReference('release-1', true)).toBe('Release information unavailable')
  })

  it('keeps a shortened technical id for troubleshooting', () => {
    expect(shortReleaseID('release-0123456789abcdef')).toBe('release-01234567…')
    expect(shortReleaseID('release-1')).toBe('release-1')
  })
})
