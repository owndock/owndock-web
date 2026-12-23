import { describe, expect, it } from 'vitest'

import type { OrganizationSearchItem } from './api'
import { searchResultPath } from './GlobalSearch'

const item = (type: OrganizationSearchItem['type']): OrganizationSearchItem => ({
  type,
  id: 'resource/one',
  name: 'Resource one',
  project_id: 'project-1',
  project_name: 'Project one',
})

describe('searchResultPath', () => {
  it('opens every search resource in its authoritative page', () => {
    expect(searchResultPath(item('project'))).toBe('/projects/resource%2Fone')
    expect(searchResultPath(item('application'))).toBe('/projects/project-1/applications?application_id=resource%2Fone')
    expect(searchResultPath(item('environment'))).toBe('/projects/project-1/environments?environment_id=resource%2Fone')
    expect(searchResultPath(item('runtime_target'))).toBe('/projects/project-1/runtime-targets?runtime_target_id=resource%2Fone')
    expect(searchResultPath(item('managed_host'))).toBe('/managed-hosts/resource%2Fone')
  })
})
