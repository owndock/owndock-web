import { workspaceBase } from '../../shared/config/workspace'
const storageKey = 'owndock.session.v1' + workspaceBase
const sessionClearedListeners = new Set<() => void>()

export interface StoredSession {
  accessToken: string
  expiresAt: string
}

export function getSession(): StoredSession | null {
  const raw = sessionStorage.getItem(storageKey)
  if (!raw) return null

  try {
    const value = JSON.parse(raw) as Partial<StoredSession>
    if (!value.accessToken || !value.expiresAt || Date.parse(value.expiresAt) <= Date.now()) {
      clearSession()
      return null
    }
    return { accessToken: value.accessToken, expiresAt: value.expiresAt }
  } catch {
    clearSession()
    return null
  }
}

export function setSession(session: StoredSession) {
  sessionStorage.setItem(storageKey, JSON.stringify(session))
}

export function clearSession() {
  const hadSession = sessionStorage.getItem(storageKey) !== null
  sessionStorage.removeItem(storageKey)
  if (hadSession) sessionClearedListeners.forEach((listener) => listener())
}

export function subscribeToSessionCleared(listener: () => void) {
  sessionClearedListeners.add(listener)
  return () => {
    sessionClearedListeners.delete(listener)
  }
}
