import type { components } from './generated/schema'

type ErrorResponse = components['schemas']['ErrorResponse']

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId: string | undefined
  readonly retryAfter: number | undefined

  constructor(options: {
    status: number
    code: string
    message: string
    requestId?: string | undefined
    retryAfter?: number | undefined
  }) {
    super(options.message)
    this.name = 'ApiError'
    this.status = options.status
    this.code = options.code
    this.requestId = options.requestId
    this.retryAfter = options.retryAfter
  }
}

function isErrorResponse(value: unknown): value is ErrorResponse {
  if (!value || typeof value !== 'object' || !('error' in value)) return false
  const detail = value.error
  return (
    detail !== null &&
    typeof detail === 'object' &&
    'code' in detail &&
    typeof detail.code === 'string' &&
    'message' in detail &&
    typeof detail.message === 'string'
  )
}

export function createApiError(error: unknown, response: Response) {
  const requestId = response.headers.get('X-Request-ID') ?? undefined
  const retryHeader = response.headers.get('Retry-After')
  const retryAfter = retryHeader && /^(0|[1-9][0-9]*)$/.test(retryHeader)
    ? Number.parseInt(retryHeader, 10)
    : undefined

  if (isErrorResponse(error)) {
    return new ApiError({
      status: response.status,
      code: error.error.code,
      message: error.error.message,
      ...(error.error.request_id || requestId
        ? { requestId: error.error.request_id ?? requestId }
        : {}),
      ...(retryAfter !== undefined && Number.isSafeInteger(retryAfter) ? { retryAfter } : {}),
    })
  }

  return new ApiError({
    status: response.status,
    code: 'unexpected_response',
    message: response.statusText || 'OwnDock API request failed',
    ...(requestId ? { requestId } : {}),
    ...(retryAfter !== undefined && Number.isSafeInteger(retryAfter) ? { retryAfter } : {}),
  })
}
