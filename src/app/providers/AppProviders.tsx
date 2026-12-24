import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App as AntApp, ConfigProvider } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import type { PropsWithChildren } from 'react'
import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { consoleTheme } from '../../design-system/theme'
import { colors } from '../../design-system/tokens.json'
import { ThemeContext } from '../../shared/ui/ThemeToggle'
import { AuthProvider } from '../../modules/identity/AuthContext'
import { ApiError } from '../../shared/api/errors'

const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
function subscribeMotion(callback: () => void) {
  motion?.addEventListener('change', callback)
  return () => motion?.removeEventListener('change', callback)
}

export function AppProviders({ children }: PropsWithChildren) {
  const { i18n } = useTranslation()
  const reduced = useSyncExternalStore(subscribeMotion, () => motion?.matches ?? false)
  const [queryClient] = useState(createQueryClient)

  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('owndock.theme') !== 'light' } catch { return true }
  })
  useLayoutEffect(() => {
    const mode = dark ? 'dark' : 'light'
    document.documentElement.dataset.theme = mode
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors[mode].canvas)
    try { localStorage.setItem('owndock.theme', mode) } catch { /* Storage is optional. */ }
  }, [dark])

  return (
    <ConfigProvider
      locale={i18n.resolvedLanguage === 'en-US' ? enUS : zhCN}
      form={{ labelWrap: true, scrollToFirstError: { block: 'center', focus: true } }}
      theme={consoleTheme(dark, reduced)}
    >
      <AntApp>
        <QueryClientProvider client={queryClient}>
          <ThemeContext.Provider value={{ dark, toggle: () => setDark((current) => !current) }}>
            <AuthProvider>{children}</AuthProvider>
          </ThemeContext.Provider>
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  )
}

function createQueryClient() {
  const queryClient = new QueryClient({
    mutationCache: new MutationCache({
      onError(error) {
        if (error instanceof ApiError && error.status === 409) void queryClient.invalidateQueries({ type: 'active' })
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => failureCount < 2 && (!(error instanceof ApiError) || error.status >= 500),
      },
      mutations: { retry: false },
    },
  })
  return queryClient
}
