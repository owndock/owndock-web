import { describe, expect, it } from 'vitest'

import i18n from './i18n'

function leafKeys(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object') return [prefix]
  return Object.entries(value).flatMap(([key, child]) => leafKeys(child, prefix ? `${prefix}.${key}` : key))
}

describe('frontend locale catalog', () => {
  it('keeps zh-CN and en-US translation keys in parity', () => {
    const chinese = i18n.getResourceBundle('zh-CN', 'translation') as unknown
    const english = i18n.getResourceBundle('en-US', 'translation') as unknown

    expect(leafKeys(chinese).sort()).toEqual(leafKeys(english).sort())
  })
})
