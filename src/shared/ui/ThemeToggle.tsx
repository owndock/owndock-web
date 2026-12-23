import { Button } from 'antd'
import { Moon, Sun } from 'lucide-react'
import { createContext, useContext } from 'react'
import { useTranslation } from 'react-i18next'

export const ThemeContext = createContext({ dark: true, toggle: (): void => undefined })

export function ThemeToggle() {
  const { dark, toggle } = useContext(ThemeContext)
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const label = dark ? (english ? 'Use light mode' : '切换到浅色模式') : (english ? 'Use dark mode' : '切换到深色模式')
  return <Button type="text" title={label} aria-label={label} onClick={toggle} icon={dark ? <Sun size={18} /> : <Moon size={18} />} />
}
