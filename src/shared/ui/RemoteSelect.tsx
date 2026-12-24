import { Button, Select as AntSelect, Spin, type RefSelectProps, type SelectProps } from 'antd'
import type { DefaultOptionType } from 'antd/es/select'
import { useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { useResourcePages, useSelectedResource, type ResourceSource, type ResourceRow } from './resourcePages'
import { enumLabel } from './enumLabel'
import { formatReleaseReference } from '../../modules/projects/releaseReference'

export type Eligibility = 'online' | 'activeHost' | 'readyAgent' | 'ready' | 'readySource' | 'enabled' | 'development' | 'compose' | 'succeeded'

function permitted(row: ResourceRow, eligibility?: Eligibility) {
  const status: string | undefined = 'status' in row ? row.status : undefined
  switch (eligibility) {
    case 'online': return status === 'online'
    case 'activeHost': return status !== 'disabled'
    case 'readyAgent': return 'connection_mode' in row && row.connection_mode === 'agent' && row.status === 'ready'
    case 'readySource':
    case 'ready': return status === 'ready'
    case 'enabled': return 'enabled' in row && row.enabled
    case 'development':
    case 'compose': return 'stage' in row && row.stage === 'development'
    case 'succeeded': return status === 'succeeded'
    default: return true
  }
}

function rowLabel(row: ResourceRow, english: boolean) {
  const fallback = row.id
  if ('release_id' in row && 'status' in row) return row.id.slice(0, 12) + ' · ' + enumLabel(row.status, english)
  if ('stage' in row) return row.name + ' · ' + enumLabel(row.stage, english)
  if ('connection_mode' in row) return row.name + ' · ' + enumLabel(row.status, english)
  if ('name' in row) return row.name
  if ('hostname' in row) return row.hostname
  if ('image_digest' in row) return 'image_repository' in row ? row.image_repository : formatReleaseReference(row.image_digest, english)
  return fallback
}

type RemoteProps<Value, Option extends DefaultOptionType> = SelectProps<Value, Option> & {
  source: ResourceSource
  eligibility?: Eligibility | undefined
  ref?: Ref<RefSelectProps>
}

export function RemoteSelect<Value, Option extends DefaultOptionType>({ source, eligibility, ...props }: RemoteProps<Value, Option>) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const pages = useResourcePages({ ...source, eligibility: eligibility === 'compose' ? 'development' : eligibility }, search, open)
  const supplied = new Map(props.options?.map(option => [option.value, option]))
  const single = typeof props.value === 'string' ? props.value : ''
  const selected = useSelectedResource(source, single && !supplied.has(single) && eligibility !== 'compose' ? single : '')
  const options = new Map<string, DefaultOptionType>()
  if (!search && supplied.has('')) options.set('', supplied.get('')!)
  for (const row of pages.rows) {
    const value = eligibility === 'compose' && 'name' in row ? row.name : row.id
    const existing = supplied.get(value)
    if (!permitted(row, eligibility) && !(existing && (eligibility === 'readySource' || eligibility === 'enabled'))) continue
    options.set(value, existing ?? { value, label: rowLabel(row, english) })
  }
  const empty = pages.failed ? (english ? 'Could not load options' : '选项加载失败')
    : pages.loading ? <Spin size="small" /> : search ? (english ? 'No matches' : '没有匹配项') : props.notFoundContent
  return <AntSelect<Value, Option> {...props}
    options={[...options.values()] as Option[]}
    labelRender={item => {
      const resolved = selected.data
      return supplied.get(item.value)?.label ?? item.label ??
        (resolved && resolved.id === item.value ? rowLabel(resolved, english) : item.value)
    }}
    onOpenChange={next => { setOpen(next); if (!next) setSearch(''); props.onOpenChange?.(next) }}
    showSearch={{ filterOption: false, onSearch: setSearch, searchValue: search }}
    loading={pages.loading || props.loading === true}
    notFoundContent={empty ?? (english ? 'No options' : '暂无选项')}
    onPopupScroll={event => {
      const el = event.currentTarget
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 48 && !pages.failed) pages.loadMore()
    }}
    popupRender={menu => <>
      <div className="select-search-hint">{english ? 'Search by name or ID' : '输入名称或 ID 搜索'}</div>
      {menu}
      {(pages.more || pages.failed) && <Button block type="link" size="small" loading={pages.loading}
        onMouseDown={event => event.preventDefault()} onClick={pages.failed ? pages.retry : pages.loadMore}>
        {pages.failed ? (english ? 'Retry' : '重试') : (english ? 'Load more' : '加载更多')}
      </Button>}
    </>}
  />
}
