import { describe, expect, it } from 'vitest'

import type { RuntimeInventoryState } from './api'
import { countInventory, inventoryDetail } from './format'

function item(overrides: Partial<RuntimeInventoryState>): RuntimeInventoryState {
  return {
    observation_id: 'obs-1', organization_id: 'org-1', managed_host_id: 'host-1', runtime_target_id: 'target-1',
    kind: 'container', runtime_id: 'runtime-1', name: 'api', managed: true, ports: [], mounts: [], networks: [],
    observed_at: '2026-10-02T00:00:00Z', schema_version: 1, presence: 'present', first_seen_at: '2026-10-02T00:00:00Z',
    last_seen_at: '2026-10-02T00:00:00Z', reconciled_at: '2026-10-02T00:00:00Z', generation: 1,
    ...overrides,
  }
}

describe('host runtime inventory formatting', () => {
  it('counts only resources currently present', () => {
    expect(countInventory([
      item({ kind: 'container' }),
      item({ kind: 'image', presence: 'absent' }),
      item({ kind: 'network' }),
    ])).toEqual({ container: 1, image: 0, network: 1, volume: 0 })
  })

  it('uses the safe container summary for the detail label', () => {
    expect(inventoryDetail(item({ container: { state: 'running', health: 'healthy', image_reference: 'acme/api:1', exit_code: 0, oom_killed: false } })))
      .toBe('Running · Healthy · acme/api:1')
  })
})
