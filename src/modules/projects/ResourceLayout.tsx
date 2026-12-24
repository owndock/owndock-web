import { Button, Card, Empty, Space, Typography } from 'antd'
import { RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'

export type ResourceQuery = { isPending: boolean; isError: boolean; error: Error | null; refetch: () => Promise<unknown> }

type ResourceTitleKey =
  | 'nav.repositories'
  | 'nav.pipelines'
  | 'nav.builds'
  | 'nav.artifacts'
  | 'nav.deployments'
  | 'nav.routes'
  | 'nav.registry'
  | 'nav.credentials'
  | 'nav.targets'
  | 'nav.containerHealth'
  | 'nav.applications'
  | 'nav.releases'
  | 'nav.environments'

export function ResourceLayout({ titleKey, description, zhDescription, query, actions, refreshing, onRefresh, children }: { titleKey: ResourceTitleKey; description: string; zhDescription: string; query: ResourceQuery; actions?: React.ReactNode; refreshing?: boolean; onRefresh?: () => Promise<unknown>; children: React.ReactNode }) {
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const { projectId } = useParams()
  return <div className="page-stack resource-page">
    <header className="page-heading"><div><Typography.Title>{t(titleKey)}</Typography.Title><Typography.Paragraph type="secondary">{english ? description : zhDescription}</Typography.Paragraph></div><Space wrap>{actions}{projectId && <Button onClick={() => void navigate(`/audit-events?project_id=${encodeURIComponent(projectId)}`)}>{english ? 'Audit history' : '审计历史'}</Button>}<Button icon={<RefreshCw size={15} />} loading={refreshing ?? query.isPending} onClick={() => void (onRefresh ?? query.refetch)()}>{english ? 'Refresh' : '刷新'}</Button></Space></header>
    <Card>{query.isError ? <Empty description={query.error?.message ?? (english ? 'Request failed' : '请求失败')}><Button onClick={() => void query.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty> : children}</Card>
  </div>
}
