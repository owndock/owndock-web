import { workspaceBase } from '../../shared/config/workspace'
import createClient, { type Middleware } from 'openapi-fetch'

import { clearSession, getSession } from '../../modules/identity/session'
import { getApiLanguage } from '../config/i18n'
import type { paths } from './generated/schema'

const requestMiddleware: Middleware = {
  onRequest({ request }) {
    const session = getSession()
    request.headers.set('Accept-Language', getApiLanguage())
    request.headers.set('X-Request-ID', crypto.randomUUID())
    if (session) request.headers.set('Authorization', `Bearer ${session.accessToken}`)
    return request
  },
  onResponse({ response }) {
    if (response.status === 401 && getSession()) clearSession()
    return response
  },
}

const sameOriginFetch: typeof fetch = (input, init) => globalThis.fetch(input, init)

export const apiClient = createClient<paths>({ baseUrl: (globalThis.location?.origin ?? 'http://localhost') + workspaceBase, fetch: sameOriginFetch })
apiClient.use(requestMiddleware)
