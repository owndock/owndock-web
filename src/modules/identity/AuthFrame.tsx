import type { PropsWithChildren, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ThemeToggle } from '../../shared/ui/ThemeToggle'
import { LocaleSwitcher } from '../../shared/ui/LocaleSwitcher'

export function AuthFrame({ children, aside }: PropsWithChildren<{ aside: ReactNode }>) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="auth-brand"><img src="/favicon.svg" alt="" width="32" /> OwnDock</div>
        {aside}
        <footer>{english ? 'Own your apps. Run them anywhere.' : '自主管理应用，随处运行。'}</footer>
      </section>
      <section className="auth-panel">
        <div className="auth-locale"><ThemeToggle /><LocaleSwitcher compact /></div>
        {children}
      </section>
    </main>
  )
}
