import { useQueryClient } from '@tanstack/react-query'
import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import { acceptInvitation as acceptInvitationRequest, bootstrap as bootstrapRequest, exchangeOIDCLogin, getCurrentIdentity, login as loginRequest, logout as logoutRequest, updateCurrentIdentity } from './api'
import type { AcceptUserInvitationRequest, BootstrapRequest, IdentityUser, LoginRequest } from './api'
import { clearSession, getSession, setSession, subscribeToSessionCleared } from './session'
import { changeAppLanguage, type AppLocale } from '../../shared/config/i18n'

type AuthStatus = 'initializing' | 'authenticated' | 'anonymous'

interface AuthContextValue {
  status: AuthStatus
  user: IdentityUser | null
  login: (request: LoginRequest) => Promise<void>
  loginWithOIDCExchange: (token: string) => Promise<void>
  bootstrap: (request: BootstrapRequest, bootstrapToken: string) => Promise<void>
  acceptInvitation: (request: AcceptUserInvitationRequest) => Promise<void>
  updateProfile: (displayName: string) => Promise<void>
  updateLocale: (locale: AppLocale) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>(() =>
    getSession() ? 'initializing' : 'anonymous',
  )
  const [user, setUser] = useState<IdentityUser | null>(null)
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!getSession()) return
    let active = true
    void getCurrentIdentity()
      .then((identity) => {
        if (!active) return
        setUser(identity)
        setStatus('authenticated')
        if (identity.locale) void changeAppLanguage(identity.locale)
      })
      .catch(() => {
        if (!active) return
        clearSession()
        setStatus('anonymous')
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(
    () =>
      subscribeToSessionCleared(() => {
        setUser(null)
        setStatus('anonymous')
        queryClient.clear()
      }),
    [queryClient],
  )

  const acceptCredentials = useCallback((credentials: Awaited<ReturnType<typeof loginRequest>>) => {
    setSession({ accessToken: credentials.access_token, expiresAt: credentials.expires_at })
    setUser(credentials.user)
    setStatus('authenticated')
    if (credentials.user.locale) void changeAppLanguage(credentials.user.locale)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      async login(request) {
        acceptCredentials(await loginRequest(request))
      },
      async loginWithOIDCExchange(token) {
        acceptCredentials(await exchangeOIDCLogin({ token }))
      },
      async bootstrap(request, bootstrapToken) {
        acceptCredentials(await bootstrapRequest(request, bootstrapToken))
      },
      async acceptInvitation(request) {
        acceptCredentials(await acceptInvitationRequest(request))
      },
      async updateProfile(displayName) {
        setUser(await updateCurrentIdentity({ display_name: displayName }))
      },
      async updateLocale(locale) {
        if (!user) return
        const identity = await updateCurrentIdentity({
          display_name: user.display_name || user.email,
          locale,
        })
        setUser(identity)
        await changeAppLanguage(locale)
      },
      async logout() {
        try {
          await logoutRequest()
        } finally {
          clearSession()
        }
      },
    }),
    [acceptCredentials, status, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
