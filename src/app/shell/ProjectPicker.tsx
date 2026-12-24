import { Button, Input, Spin, type InputRef } from 'antd'
import { Check, FolderKanban, LayoutDashboard, Search } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useResourcePages } from '../../shared/ui/resourcePages'

type PickerProps = {
  current: string | undefined
  switching: boolean
  english: boolean
  onSelect: (id: string) => void
  onBrowse: () => void
}

export function ProjectPicker({ current, switching, english, onSelect, onBrowse }: PickerProps) {
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState<string>()
  const listId = useId()
  const input = useRef<InputRef>(null)
  const { rows, more, loadMore, failed, retry, loading } = useResourcePages({ kind: 'projects' }, query, true)
  const matches = rows.flatMap(row => 'name' in row ? [{ id: row.id, name: row.name }] : [])
  const options = switching && current && !query.trim()
    ? [{ id: '', name: english ? 'Organization overview' : '返回组织总览' }, ...matches]
    : matches
  const index = options.findIndex(p => p.id === (highlight ?? current))
  const active = Math.max(0, index)
  const selected = options[active]
  const activeId = selected ? listId + '-' + active : undefined
  const label = english ? 'Search by project name or ID' : '搜索项目名称或 ID'

  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId, query])

  return <div className="project-picker">
    <Input ref={input} prefix={<Search size={16} />} allowClear value={query}
      placeholder={label} aria-label={label} role="combobox" aria-autocomplete="list"
      aria-expanded={true} aria-controls={listId} aria-activedescendant={activeId}
      onChange={event => { setQuery(event.target.value); setHighlight(undefined) }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || !selected) return
        if (event.key === 'Enter') {
          event.preventDefault()
          onSelect(selected.id)
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          if (event.key === 'ArrowDown' && active === options.length - 1 && more) { loadMore(); return }
          const delta = event.key === 'ArrowDown' ? 1 : -1
          setHighlight(options[(active + delta + options.length) % options.length]?.id)
        }
      }} />
    <div className="picker-meta">
      <span role="status">{loading ? <Spin size="small" /> : english ? `${matches.length} projects` : `${matches.length} 个项目`}</span>
      <Button type="link" size="small" onClick={onBrowse}>{english ? 'View projects' : '查看项目列表'}</Button>
    </div>
    <div className="picker-options" onScroll={event => {
        const el = event.currentTarget
        if (!failed && el.scrollHeight - el.scrollTop - el.clientHeight < 48) loadMore()
      }} role="listbox" id={listId} aria-label={english ? 'Projects' : '项目'}>
      {options.map((item, i) => (
        <div role="option" key={item.id} id={listId + '-' + i} aria-selected={i === active}
          aria-current={item.id === current} onMouseDown={event => event.preventDefault()} onClick={() => onSelect(item.id)}>
          {item.id ? <FolderKanban size={16} /> : <LayoutDashboard size={16} />}
          <span>{item.name}</span>
          {item.id === current && <small><Check size={14} />{english ? 'Current' : '当前'}</small>}
        </div>
      ))}
    </div>
    {(failed || more) && <Button type="link" loading={loading} onClick={failed ? retry : loadMore}>
      {failed ? (english ? 'Retry' : '加载失败，重试') : (english ? 'Load more' : '加载更多')}
    </Button>}
    {!failed && !loading && !matches.length && <div className="picker-empty">{query.trim()
      ? (english ? 'No matching projects' : '没有匹配的项目')
      : (english ? 'No projects available' : '暂无可用项目')}</div>}
  </div>
}
