import type { ApplicationTemplate } from './api'
import type { AppLocale } from '../../shared/config/i18n'

export function templateText(value: ApplicationTemplate['name'], locale: AppLocale) {
  return value[locale]
}

export function formatBytes(value: number) {
  if (value >= 1024 ** 3) return `${stripZero(value / 1024 ** 3)} GiB`
  return `${stripZero(value / 1024 ** 2)} MiB`
}

function stripZero(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}
