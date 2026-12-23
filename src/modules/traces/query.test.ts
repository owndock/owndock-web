import { describe, expect, it } from 'vitest'

import { traceQueryFromSearch } from './TracesPage'

describe('trace search query model', () => {
  it('maps every bounded trace selector into a minute-aligned rolling window', () => {
    const search = new URLSearchParams([
      ['range', '6h'], ['application_id', 'application-1'], ['environment_id', 'environment-1'],
      ['deployment_id', 'deployment-1'], ['min_duration_ms', '25'], ['max_duration_ms', '750'],
    ])

    expect(traceQueryFromSearch(search, 'project-1', new Date('2026-10-03T08:42:51Z'))).toEqual({
      from: '2026-10-03T02:42:00.000Z', to: '2026-10-03T08:42:00.000Z', project_id: 'project-1', limit: 50,
      application_id: 'application-1', environment_id: 'environment-1', deployment_id: 'deployment-1',
      min_duration_ms: 25, max_duration_ms: 750,
    })
  })

  it('omits malformed and out-of-contract duration filters', () => {
    expect(traceQueryFromSearch(new URLSearchParams('min_duration_ms=-1&max_duration_ms=3600001'), 'project-1', new Date('2026-10-03T08:42:51Z'))).toEqual({
      from: '2026-10-03T07:42:00.000Z', to: '2026-10-03T08:42:00.000Z', project_id: 'project-1', limit: 50,
    })
  })

  it('keeps an explicit evidence window immutable', () => {
    const search = new URLSearchParams('range=custom&from=2026-10-03T07%3A15%3A00.000Z&to=2026-10-03T07%3A45%3A00.000Z&application_id=application-1')
    expect(traceQueryFromSearch(search, 'project-1', new Date('2026-10-03T12:00:00Z'))).toEqual({
      from: '2026-10-03T07:15:00.000Z', to: '2026-10-03T07:45:00.000Z', project_id: 'project-1', limit: 50,
      application_id: 'application-1',
    })
  })

  it('rejects invalid or over-24-hour custom windows and falls back to the rolling hour', () => {
    const search = new URLSearchParams('range=custom&from=2026-10-01T07%3A00%3A00.000Z&to=2026-10-03T07%3A00%3A00.000Z')
    expect(traceQueryFromSearch(search, 'project-1', new Date('2026-10-03T08:42:51Z'))).toEqual({
      from: '2026-10-03T07:42:00.000Z', to: '2026-10-03T08:42:00.000Z', project_id: 'project-1', limit: 50,
    })
  })
})
