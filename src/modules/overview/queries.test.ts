import { describe, expect, it } from 'vitest'

import { overviewMetricsParameters } from './queries'

describe('overview metrics window', () => {
  it('uses a stable bounded 24-hour organization query', () => {
    expect(overviewMetricsParameters(new Date('2026-10-03T12:34:56Z'))).toEqual({
      from: '2026-10-02T12:34:00.000Z',
      to: '2026-10-03T12:34:00.000Z',
      step: '5m',
    })
  })
})
