import { describe, expect, it } from 'vitest'

import { clearSession, getSession, setSession, subscribeToSessionCleared } from './session'

describe('session storage', () => {
  it('round-trips a live session', () => {
    const session = { accessToken: 'token-value', expiresAt: new Date(Date.now() + 60_000).toISOString() }
    setSession(session)
    expect(getSession()).toEqual(session)
  })

  it('removes expired and invalid sessions', () => {
    setSession({ accessToken: 'expired', expiresAt: new Date(Date.now() - 1_000).toISOString() })
    expect(getSession()).toBeNull()
    sessionStorage.setItem('owndock.session.v1', '{invalid')
    expect(getSession()).toBeNull()
    clearSession()
  })

  it('notifies the auth boundary when an active session is cleared', () => {
    let notifications = 0
    const unsubscribe = subscribeToSessionCleared(() => { notifications += 1 })
    setSession({ accessToken: 'revoked', expiresAt: new Date(Date.now() + 60_000).toISOString() })
    clearSession()
    clearSession()
    unsubscribe()
    expect(notifications).toBe(1)
  })
})
