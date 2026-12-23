import { describe, expect, it } from 'vitest'

import { booleanLabel, enumLabel } from './enumLabel'

describe('enum labels', () => {
  it('shows plain Chinese labels for API status values', () => {
    expect(enumLabel('enrolling', false)).toBe('等待 Agent 接入')
    expect(enumLabel('online', false)).toBe('在线')
    expect(enumLabel('production', false)).toBe('生产')
  })

  it('keeps readable English labels in the English locale', () => {
    expect(enumLabel('enrolling', true)).toBe('Waiting for Agent')
    expect(enumLabel('checking_out', true)).toBe('Checking out')
  })

  it('formats booleans for both locales', () => {
    expect(booleanLabel(true, false)).toBe('是')
    expect(booleanLabel(false, true)).toBe('No')
  })
})
