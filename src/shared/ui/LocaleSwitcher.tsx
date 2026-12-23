import { Select } from 'antd'
import { Languages } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { changeAppLanguage, type AppLocale } from '../config/i18n'
import { useAuth } from '../../modules/identity/AuthContext'

export function LocaleSwitcher({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const { status, updateLocale } = useAuth()
  const [saveFailed, setSaveFailed] = useState(false)
  const locale: AppLocale = i18n.resolvedLanguage === 'en-US' ? 'en-US' : 'zh-CN'

  async function selectLocale(value: AppLocale) {
    try {
      setSaveFailed(false)
      if (status === 'authenticated') await updateLocale(value)
      else await changeAppLanguage(value)
    } catch {
      setSaveFailed(true)
    }
  }

  return (
    <Select<AppLocale>
      className={compact ? 'locale-switcher compact' : 'locale-switcher'}
      aria-label={t('locale.label')}
      {...(saveFailed ? { title: t('locale.saveFailed'), status: 'error' as const } : {})}
      value={locale}
      suffixIcon={<Languages size={14} />}
      onChange={(value) => void selectLocale(value)}
      options={[
        { value: 'zh-CN', label: t('locale.chinese') },
        { value: 'en-US', label: t('locale.english') },
      ]}
    />
  )
}
