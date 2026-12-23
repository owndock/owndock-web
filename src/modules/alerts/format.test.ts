import { describe, expect, it } from 'vitest'

import { alertScope, formatAlertValue } from './format'

describe('alert formatting', () => {
  it('formats ratios and byte metrics without inventing units', () => {
    expect(formatAlertValue('error_rate', 0.0084)).toBe('0.84%')
    expect(formatAlertValue('memory_usage', 1024 * 1024)).toBe('1.0 MiB')
    expect(formatAlertValue('slo_burn_rate', 14.4)).toBe('14.40×')
  })

  it('renders authorized resource names and a concise immutable release label', () => {
    expect(alertScope({
      application_id: 'app-1', application_name: 'Payments API',
      environment_id: 'env-1', environment_name: 'Production',
      release_id: 'release-1', release_image_digest: `registry.example.test/payments/api@sha256:${'a'.repeat(64)}`,
      runtime_target_id: 'target-1', runtime_target_name: 'Primary target', instance_id: 'api-1',
    }, true)).toBe('Payments API / Production / payments/api@aaaaaaaaaaaa / Primary target / api-1')
  })

  it('does not expose internal IDs when a scoped resource is unavailable', () => {
    expect(alertScope({ application_id: 'app-secret', release_id: 'release-secret' }, false)).toBe('应用不可用 / 发布版本不可用')
    expect(alertScope({}, false)).toBe('整个项目')
  })
})
