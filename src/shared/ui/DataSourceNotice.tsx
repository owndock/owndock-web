import { Database, FlaskConical, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type DataSourceKind = 'live' | 'demo' | 'partial' | 'unavailable'

interface DataSourceNoticeProps {
  kind: DataSourceKind
  compact?: boolean
  title?: ReactNode
  detail?: ReactNode
  children?: ReactNode
}

const labels: Record<DataSourceKind, { zh: string; en: string }> = {
  live: { zh: '实时数据', en: 'Live data' },
  demo: { zh: '演示数据', en: 'Demo data' },
  partial: { zh: '部分真实数据', en: 'Partial live data' },
  unavailable: { zh: '数据不可用', en: 'Data unavailable' },
}

const defaults: Record<DataSourceKind, { zh: string; en: string }> = {
  live: { zh: '数据已从 OwnDock 加载。', en: 'Data loaded from OwnDock.' },
  demo: { zh: '这是演示数据，不代表真实运行状态。', en: 'Demo data; it does not represent live systems.' },
  partial: { zh: '本页同时包含实时数据和演示数据。', en: 'This page contains both live and demo data.' },
  unavailable: { zh: '暂时无法读取数据。', en: 'Data is temporarily unavailable.' },
}

export function DataSourceNotice({ kind, compact = false, title, detail, children }: DataSourceNoticeProps) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const label = english ? labels[kind].en : labels[kind].zh
  const description = detail ?? children ?? (english ? defaults[kind].en : defaults[kind].zh)
  const Icon = kind === 'live' ? Database : kind === 'demo' ? FlaskConical : TriangleAlert

  return (
    <div className={`data-source-notice ${kind} ${compact ? 'compact' : ''}`} role={kind === 'unavailable' ? 'alert' : 'status'}>
      <Icon aria-hidden="true" />
      <span><strong>{title ?? label}</strong>{compact ? null : <small>{description}</small>}</span>
    </div>
  )
}
