import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, InputNumber, Space, Table, Tag, Typography } from 'antd'
import { useState } from 'react'
import { RegistrySchedulePanel } from './RegistrySchedule'
import { cleanupTags, type RegistryCleanupItem } from './api'

function savedRules(key: string) {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (value && typeof value === 'object' && 'keep' in value && 'days' in value &&
      typeof value.keep === 'number' && typeof value.days === 'number' && Number.isInteger(value.keep) && value.keep >= 1 && value.keep <= 100 && Number.isInteger(value.days) && value.days >= 0 && value.days <= 3650) {
      return { keep: Number(value.keep), days: Number(value.days) }
    }
  } catch { /* Storage is optional. */ }
  return { keep: 5, days: 30 }
}

export function RegistryCleanup({ projectId, english }: { projectId: string, english: boolean }) {
  const cache = useQueryClient()
  const key = 'registry-retention/' + projectId
  const [rules, setRules] = useState(() => savedRules(key))
  const [selected, setSelected] = useState<string[]>([])
  const { modal, message } = App.useApp()
  const labels = {
    eligible: english ? 'Eligible' : '可清理', recent: english ? 'Too recent' : '未到期',
    retained: english ? 'Keep newest' : '保留近期版本', protected: english ? 'Protected' : '受保护',
    referenced: english ? 'In use' : '制品引用中', deleted: english ? 'Deleted' : '已删除',
    failed: english ? 'Check registry and preview again' : '请检查仓库并重新预览',
    unrecorded: english ? 'Removed, record update failed' : '已删除，记录更新失败',
  }
  const plan = useMutation({
    mutationFn: (ids: string[]) => cleanupTags(projectId, { ...rules, event_ids: ids }),
    onSuccess(items, ids) {
      setSelected([])
      if (ids.length) {
        void cache.invalidateQueries({ queryKey: ['projects', projectId, 'internal-registry', 'images'] })
        const count = items.filter(i => i.status === 'deleted').length
        const text = english ? `Deleted ${count} of ${ids.length} tags` : `已删除 ${count} / ${ids.length} 个标签`
        if (count === ids.length) void message.success(text)
        else void message.warning(text)
      }
      try { localStorage.setItem(key, JSON.stringify(rules)) } catch { /* Session only. */ }
    },
  })
  function update(values: typeof rules) {
    plan.reset()
    setSelected([])
    setRules(values)
  }
  const eligible = plan.data?.filter(item => item.status === 'eligible') ?? []
  const batch = eligible.slice().sort((a,b) => Date.parse(a.pushed_at) - Date.parse(b.pushed_at)).slice(0,20)
  function confirm() {
    const names = plan.data?.filter(item => selected.includes(item.event_id)).map(i => i.repository + ':' + i.tag)
    modal.confirm({
      title: english ? 'Delete selected tags?' : '确认删除所选标签？',
      content: <div style={{ overflowWrap: 'anywhere' }}>{names?.map(name => <div key={name}>{name}</div>)}</div>,
      okText: english ? 'Delete tags' : '确认删除', okButtonProps: { danger: true },
      onOk: () => plan.mutate(selected),
    })
  }
  return <Card title={english ? 'Tag retention' : '标签清理策略'}>
    <Space orientation="vertical" style={{ width: '100%' }}>
      <Typography.Text type="secondary">{english ? 'Review the last 100 pushes. Scheduling uses the rules below and runs on the server. Images remain available by digest.' : '检查最近 100 次推送，定时清理由服务端执行。受保护和被制品引用的标签会保留。'}</Typography.Text>
      <Space wrap>
        <label>{english ? 'Keep newest per repository ' : '每个仓库保留最近 '}<InputNumber min={1} max={100} precision={0} disabled={plan.isPending} value={rules.keep} onChange={v => update({ ...rules, keep: v ?? 5 })} />{english ? ' tags' : ' 个标签'}</label>
        <label>{english ? 'Minimum age ' : '推送满 '}<InputNumber min={0} max={3650} precision={0} disabled={plan.isPending} value={rules.days} onChange={v => update({ ...rules, days: v ?? 30 })} />{english ? ' days' : ' 天'}</label>
        <Button loading={plan.isPending} onClick={() => { setSelected([]); plan.mutate([]) }}>{english ? 'Preview' : '预览清理'}</Button>
        {plan.data && <>
          <Tag>{english ? 'Eligible' : '可清理'} {eligible.length} / {plan.data.length}</Tag>
          <Button disabled={!batch.length || plan.isPending} onClick={() => setSelected(batch.map(item => item.event_id))}>
            {english ? 'Select oldest' : '选择最早推送的标签'} ({batch.length})
          </Button>
        </>}
        <Button danger disabled={!selected.length || selected.length > 20 || plan.isPending} onClick={confirm}>{english ? 'Delete selected' : '删除所选标签'} ({selected.length}/20)</Button>
      </Space>
      <RegistrySchedulePanel projectId={projectId} english={english} rules={rules} />
      {plan.error && <Alert type="error" showIcon title={plan.error.message} />}
      {plan.data && <Table<RegistryCleanupItem> rowKey="event_id" dataSource={plan.data} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 780 }}
        rowSelection={{ selectedRowKeys: selected, onChange: keys => setSelected(keys.slice(0,20).map(String)), getCheckboxProps: item => ({ disabled: plan.isPending || item.status !== 'eligible' || (selected.length >= 20 && !selected.includes(item.event_id)) }) }}
        columns={[
          { title: english ? 'Repository' : '仓库', dataIndex: 'repository', ellipsis: true },
          { title: english ? 'Tag' : '标签', dataIndex: 'tag' },
          { title: english ? 'Pushed' : '推送时间', render: (_, i) => new Date(i.pushed_at).toLocaleString(english ? 'en-US' : 'zh-CN') },
          { title: english ? 'Result' : '处理结果', render: (_, i) => <Tag color={i.status === 'eligible' ? 'orange' : i.status === 'deleted' ? 'green' : 'default'}>{labels[i.status]}</Tag> },
        ]} />}
    </Space>
  </Card>
}
