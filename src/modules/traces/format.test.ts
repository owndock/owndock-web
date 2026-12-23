import { describe, expect, it } from 'vitest'

import { formatDuration } from './format'

describe('formatDuration', () => {
  it('keeps sub-millisecond and millisecond evidence precise', () => {
    expect(formatDuration(0.125)).toBe('0.13 ms')
    expect(formatDuration(12.5)).toBe('12.5 ms')
  })

  it('switches to seconds for long spans', () => {
    expect(formatDuration(1250)).toBe('1.25 s')
  })
})
