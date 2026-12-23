import { useQuery } from '@tanstack/react-query'
import { AppWindow, FolderKanban, HardDrive, Layers3, Search, Server } from 'lucide-react'
import { Alert, Button, Empty, Input, Modal, Space, Spin, Tag, Typography } from 'antd'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { enumLabel } from '../../shared/ui/enumLabel'
import { searchOrganizationResources, type OrganizationSearchItem } from './api'

const resourceIcons = {
  project: <FolderKanban size={17} />,
  application: <AppWindow size={17} />,
  environment: <Layers3 size={17} />,
  runtime_target: <Server size={17} />,
  managed_host: <HardDrive size={17} />,
} satisfies Record<OrganizationSearchItem['type'], ReactNode>

export function searchResultPath(item: OrganizationSearchItem) {
  const id = encodeURIComponent(item.id)
  const projectId = encodeURIComponent(item.project_id ?? '')
  switch (item.type) {
    case 'project': return `/projects/${id}`
    case 'application': return `/projects/${projectId}/applications?application_id=${id}`
    case 'environment': return `/projects/${projectId}/environments?environment_id=${id}`
    case 'runtime_target': return `/projects/${projectId}/runtime-targets?runtime_target_id=${id}`
    case 'managed_host': return `/managed-hosts/${id}`
  }
}

export function GlobalSearch() {
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !typing) {
        event.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(value.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [value])

  const search = useQuery({
    queryKey: ['organization-search', query],
    queryFn: () => searchOrganizationResources(query),
    enabled: open && query.length >= 2,
    staleTime: 15_000,
  })
  const typeLabels = useMemo<Record<OrganizationSearchItem['type'], string>>(() => ({
    project: t('search.types.project'),
    application: t('search.types.application'),
    environment: t('search.types.environment'),
    runtime_target: t('search.types.runtimeTarget'),
    managed_host: t('search.types.managedHost'),
  }), [t])

  const close = () => {
    setOpen(false)
    setValue('')
    setQuery('')
  }
  const select = (item: OrganizationSearchItem) => {
    close()
    void navigate(searchResultPath(item))
  }

  return <>
    <Button icon={<Search size={16} />} onClick={() => setOpen(true)} aria-label={t('search.open')}>
      <span className="global-search-label">{t('search.open')}</span>
      <Typography.Text keyboard className="global-search-shortcut">⌘K</Typography.Text>
    </Button>
    <Modal
      open={open}
      footer={null}
      width={680}
      title={t('search.title')}
      onCancel={close}
      afterOpenChange={(visible) => { if (visible) window.setTimeout(() => document.getElementById('global-resource-search')?.focus(), 0) }}
      destroyOnHidden
    >
      <Input
        id="global-resource-search"
        size="large"
        prefix={<Search size={18} />}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={t('search.placeholder')}
        allowClear
      />
      <div className="global-search-results" aria-live="polite">
        {value.trim().length < 2 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('search.minimum')} /> : null}
        {search.isError ? <Alert type="error" showIcon title={search.error.message} /> : null}
        {query.length >= 2 && !search.isError ? search.isPending
          ? <div className="global-search-loading"><Spin /></div>
          : (search.data?.items.length ?? 0) === 0
            ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('search.empty')} />
            : <>
              <div role="list">
                {(search.data?.items ?? []).map((item) => <button key={`${item.type}:${item.id}`} type="button" role="listitem" className="global-search-result" onClick={() => select(item)}>
                  <span className="global-search-result-icon">{resourceIcons[item.type]}</span>
                  <span className="global-search-result-copy">
                    <Space size="small"><strong>{item.name}</strong><Tag>{typeLabels[item.type]}</Tag>{item.status ? <Tag>{enumLabel(item.status, english)}</Tag> : null}</Space>
                    {item.project_name && item.type !== 'project' ? <small>{t('search.project')}: {item.project_name}</small> : null}
                  </span>
                </button>)}
              </div>
              {search.data?.truncated ? <Typography.Text type="secondary">{t('search.truncated')}</Typography.Text> : null}
            </>
          : null}
      </div>
    </Modal>
  </>
}
