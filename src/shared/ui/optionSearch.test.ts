import { describe, expect, it } from 'vitest'
import { matchOption } from './optionSearch'

describe('option search', () => {
  it('matches display names and IDs, trimming spaces without case sensitivity', () => {
    const option = { label: '生产环境 · Payments', value: 'env-123' }
    expect(matchOption('生产', option)).toBe(true)
    expect(matchOption(' PAYm ', option)).toBe(true)
    expect(matchOption('ENV-123', option)).toBe(true)
    expect(matchOption('   ', option)).toBe(true)
    expect(matchOption('staging', option)).toBe(false)
  })

  it('handles numeric and unlabeled options and ignores unrelated fields', () => {
    expect(matchOption('0', { value: 0 })).toBe(true)
    expect(matchOption('Data', { value: '/data' })).toBe(true)
    expect(matchOption('undefined', {})).toBe(false)
    const option = { label: 'Project', value: '1', description: 'private' }
    expect(matchOption('private', option)).toBe(false)
  })
})
