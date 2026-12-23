import { describe, expect, it } from 'vitest'

import { formatBytes, templateText } from './format'

describe('template formatting', () => {
  it('selects localized template text without translating resource values', () => {
    const value = { 'zh-CN': 'Go 服务', 'en-US': 'Go service' }
    expect(templateText(value, 'zh-CN')).toBe('Go 服务')
    expect(templateText(value, 'en-US')).toBe('Go service')
  })

  it('formats runtime memory in bounded binary units', () => {
    expect(formatBytes(512 * 1024 ** 2)).toBe('512 MiB')
    expect(formatBytes(1536 * 1024 ** 2)).toBe('1.5 GiB')
  })
})
