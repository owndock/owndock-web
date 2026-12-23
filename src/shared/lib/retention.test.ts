import { describe, expect, it } from 'vitest'

import { appendRetention, formatRetention } from './retention'

describe('retention formatting', () => {
  it('uses concise localized days and hours', () => {
    expect(formatRetention(30 * 24 * 3600, false)).toBe('30 天')
    expect(formatRetention(3600, true)).toBe('1 hour')
    expect(formatRetention(7 * 3600, true)).toBe('7 hours')
  })

  it('adds the authoritative provider retention to an existing message', () => {
    expect(appendRetention('查询成功。', 24 * 3600, false)).toBe('查询成功。 保留期：1 天。')
  })
})
