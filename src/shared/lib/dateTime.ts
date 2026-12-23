import i18n from '../config/i18n'

export function appLocale() {
  return i18n.resolvedLanguage === 'en-US' ? 'en-US' : 'zh-CN'
}

export function formatAppDateTime(value: string | number | Date) {
  return new Intl.DateTimeFormat(appLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export function formatAppTime(value: string | number | Date) {
  return new Intl.DateTimeFormat(appLocale(), { timeStyle: 'medium' }).format(new Date(value))
}

export function formatAppPreciseTime(value: string | number | Date) {
  return new Intl.DateTimeFormat(appLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 }).format(new Date(value))
}

export function formatOptionalDateTime(value?: string) {
  return value ? formatAppDateTime(value) : '—'
}
