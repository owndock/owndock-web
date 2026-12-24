import { useQuery } from '@tanstack/react-query'
import { AppWindow, FolderKanban, HardDrive, Layers3, Search, Server } from 'lucide-react'
import { Alert, Button, Empty, Input, Modal, Space, Spin, Tag, Typography } from 'antd'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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

type MenuEntry = { key: string; label: string; icon: ReactNode; onClick: () => void }
type Kind = OrganizationSearchItem['type'] | 'all' | 'menu'

export function GlobalSearch({scope, menus, recent}: {scope:string; menus:MenuEntry[]; recent:MenuEntry[]}) {
  const [kind, setKind] = useState<Kind>('all')
  const [active, setActive] = useState(-1)
  const results = useRef<HTMLDivElement>(null)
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

  const term = value.trim()
  const ready = term === query && Array.from(term).length >= 2 && kind !== 'menu'
  const search = useQuery({
    queryKey: ['organization-search', scope, query, kind],
    queryFn: ({signal}) => searchOrganizationResources(query, 50, kind === 'all' || kind === 'menu' ? undefined : kind, signal),
    enabled: open && ready,
    retry: false,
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
    setKind('all')
    setActive(-1)
  }
  const menuMatches = kind !== 'menu' && kind !== 'all' ? [] : term
    ? menus.filter(item => item.label.toLowerCase().includes(term.toLowerCase()))
    : kind === 'menu' || !recent.length ? menus : recent
  const matches = ready ? search.data?.items ?? [] : []
  const rows = [
    ...matches.map(item => ({
      key: item.type + ':' + item.id, icon: resourceIcons[item.type], label: item.name,
      group: typeLabels[item.type], detail: item.type === 'project' ? '' : item.project_name,
      status: item.status ? enumLabel(item.status, english) : '',
      run: () => void navigate(searchResultPath(item)),
    })),
    ...menuMatches.map(item => ({
      key: 'menu:' + item.key, icon: item.icon, label: item.label, group: english ? 'Menu' : '菜单',
      detail: '', status: '', run: item.onClick,
    })),
  ]
  const choose = (index: number) => {
    const row = rows[index]
    if (row) { close(); row.run() }
  }
  const loading = kind !== 'menu' && Array.from(term).length >= 2 && (!ready || search.isPending)
  const filters: Record<Kind,string> = {all: english ? 'All' : '全部', menu: english ? 'Menus' : '菜单', ...typeLabels}

  return <>
    <Button icon={<Search size={16} />} onClick={() => setOpen(true)} aria-label={t('search.open')}>
      <span className="global-search-label">{t('search.open')}</span>
      <Typography.Text keyboard className="global-search-shortcut">⌘K</Typography.Text>
    </Button>
    <Modal
      open={open}
      footer={null}
      width={720}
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
        aria-label={t('search.title')}
        maxLength={80}
        onChange={(event) => { setActive(-1); setValue(event.target.value) }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || !rows.length || loading) return
          if (event.key === 'Enter') { event.preventDefault(); choose(Math.max(0, active)); return }
          if (!['ArrowUp','ArrowDown'].includes(event.key)) return
          event.preventDefault()
          const next = event.key === 'ArrowDown' ? (active+1)%rows.length : (active<=0 ? rows.length-1 : active-1)
          setActive(next)
          results.current?.querySelectorAll('button')[next]?.scrollIntoView({block:'nearest'})
        }}
        placeholder={t('search.placeholder')}
        allowClear
      />
      <div className="od-search-filters">
        {(Object.keys(filters) as Kind[]).map(key => <button type="button" key={key}
          aria-pressed={key === kind} onClick={() => {
            setKind(key); setActive(-1)
            document.getElementById('global-resource-search')?.focus()
          }}>{filters[key]}</button>)}
      </div>
      <div className="global-search-results" ref={results} aria-live="polite">
        {!term && menuMatches.length>0 && <small>{kind === 'all' && recent.length ? (english ? 'Shortcuts' : '常用入口') : (english ? 'Go to' : '快速访问')}</small>}
        {ready && search.isError && <Alert type="error" showIcon title={search.error.message} />}
        {loading ? <div className="global-search-loading"><Spin /></div> : <>
          {!rows.length && !(ready && search.isError) && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={kind !== 'menu' && !ready ? t('search.minimum') : t('search.empty')} />}
          {rows.map((row,index) => <button key={row.key} type="button" className="global-search-result"
            data-active={index === active} onClick={() => choose(index)}>
            <span className="global-search-result-icon">{row.icon}</span>
            <span className="global-search-result-copy">
              <Space wrap size="small"><strong>{row.label}</strong><Tag>{row.group}</Tag>{row.status && <Tag>{row.status}</Tag>}</Space>
              {row.detail && <small>{t('search.project')} · {row.detail}</small>}
            </span>
          </button>)}
          {ready && search.data?.truncated && <Typography.Text type="secondary">{t('search.truncated')}</Typography.Text>}
        </>}
      </div>
      <div className="od-search-help">{english ? '↑ ↓ Navigate · Enter to open · Esc to close' : '↑ ↓ 选择 · 回车打开 · Esc 关闭'}</div>
    </Modal>
  </>
}
