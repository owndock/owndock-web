import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App as AntApp, ConfigProvider, theme } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import type { PropsWithChildren } from 'react'
import { useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ThemeContext } from '../../shared/ui/ThemeToggle'
import { AuthProvider } from '../../modules/identity/AuthContext'
import { ApiError } from '../../shared/api/errors'

export function AppProviders({ children }: PropsWithChildren) {
  const { i18n } = useTranslation()
  const [queryClient] = useState(createQueryClient)

  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('owndock.theme') !== 'light' } catch { return true }
  })
  useLayoutEffect(() => {
    const mode = dark ? 'dark' : 'light'
    document.documentElement.dataset.theme = mode
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a101c' : '#f3f6fb')
    try { localStorage.setItem('owndock.theme', mode) } catch { /* Storage is optional. */ }
  }, [dark])

  return (
    <ConfigProvider
      locale={i18n.resolvedLanguage === 'en-US' ? enUS : zhCN}
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: dark ? '#3986ff' : '#1762dc',
          colorInfo: dark ? '#3986ff' : '#1762dc',
          colorSuccess: '#17bf91',
          colorBgLayout: dark ? '#0a101c' : '#f3f6fb',
          colorBgContainer: dark ? '#111c2c' : '#ffffff',
          colorBgElevated: dark ? '#19263a' : '#ffffff',
          colorText: dark ? '#e7efff' : '#172941',
          colorTextSecondary: dark ? '#a3b4cd' : '#526682',
          colorTextPlaceholder: dark ? '#8b9fbf' : '#61748f',
          colorTextDisabled: dark ? '#8093b1' : '#677996',
          colorBorder: dark ? '#34455e' : '#cfdaeb',
          colorBorderSecondary: dark ? '#233249' : '#dde5f0',
          colorLink: dark ? '#70b2ff' : '#155ec7',
          borderRadius: 8,
          fontFamily: "Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        },
      }}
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
