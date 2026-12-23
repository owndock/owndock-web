import { describe, expect, it } from 'vitest'

import { ApiError, createApiError } from './errors'

describe('API errors', () => {
  it('preserves stable code, localized message, request id, and retry delay', () => {
    const response = new Response(null, {
      status: 429,
      headers: { 'X-Request-ID': 'request-1', 'Retry-After': '12' },
    })
    const result = createApiError({ error: { code: 'rate_limited', message: '请求过于频繁' } }, response)
    expect(result).toBeInstanceOf(ApiError)
    expect(result).toMatchObject({ code: 'rate_limited', requestId: 'request-1', retryAfter: 12 })
  })

  it('uses a safe fallback for malformed responses', () => {
    const result = createApiError('not-json', new Response(null, { status: 503, statusText: 'Unavailable' }))
    expect(result).toMatchObject({ code: 'unexpected_response', status: 503, message: 'Unavailable' })
  })

  it('rejects malformed or unsafe Retry-After values', () => {
    for (const value of ['-1', '1.5', '12seconds', '999999999999999999999']) {
      const response = new Response(null, { status: 503, headers: { 'Retry-After': value } })
      expect(createApiError('not-json', response).retryAfter, value).toBeUndefined()
    }
  })
})
