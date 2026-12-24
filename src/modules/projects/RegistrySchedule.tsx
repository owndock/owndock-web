import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Space, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { useState } from 'react'
import { getRegistrySchedule, updateRegistrySchedule, type RegistryScheduleRequest } from './api'
import { dateTime } from './resourceHelpers'

export function RegistrySchedulePanel({ projectId, english, rules }: {
  projectId: string; english: boolean; rules: { keep: number; days: number }
}) {
  const { modal, message } = App.useApp()
  const cache = useQueryClient()
  const key = ['projects', projectId, 'internal-registry', 'schedule']
  const query = useQuery({ queryKey: key, queryFn: () => getRegistrySchedule(projectId), refetchInterval: 30000 })
  const [hour, setHour] = useState<number>()
  const save = useMutation({
    mutationFn: (body: RegistryScheduleRequest) => updateRegistrySchedule(projectId, body),
    onSuccess(data) {
      cache.setQueryData(key, data)
      setHour(undefined)
      void message.success(english ? 'Schedule saved' : '已保存定时策略')
    },
    onError() { void query.refetch() },
  })
  const v = query.data
  if (query.isError) return <Alert type="warning" title={english ? 'Schedule unavailable' : '暂时无法读取定时策略'} action={<Button onClick={() => void query.refetch()}>{english ? 'Retry' : '重试'}</Button>} />
  if (!v) return null
  const time = (h: number) => String(h).padStart(2, '0') + ':00 UTC'
  const selected = hour ?? v.hour_utc
  const busy = save.isPending || v.result === 'running'
  const result = {
    '': english ? 'No runs yet' : '尚未执行',
    running: english ? 'Running' : '正在执行',
    succeeded: english ? 'Completed' : '执行成功',
    failed: english ? 'Failed. Check audit history.' : '执行失败，请查看审计历史',
    unauthorized: english ? 'Paused after access was revoked' : '设置人已失去权限，任务已暂停',
  }
  function confirm() {
    if (!v) return
    modal.confirm({
      title: english ? 'Enable daily tag deletion?' : '确认每天自动删除标签？',
      content: english ? `At ${time(selected)}, keep the newest ${rules.keep} per repository. Delete up to 20 eligible tags aged ${rules.days} days or more. Avoid concurrent pushes.` : `每天 ${time(selected)}，每个仓库保留最新 ${rules.keep} 个标签。删除推送满 ${rules.days} 天且符合条件的标签，每次最多 20 个。请避开推送时段。`,
      okText: english ? 'Confirm schedule' : '确认定时清理', okButtonProps: { danger: true },
      onOk: () => save.mutateAsync({ enabled: true, ...rules, hour_utc: selected, version: v.version }),
    })
  }
  return <Space orientation="vertical">
    <Space wrap>
      <Typography.Text strong>{english ? 'Daily cleanup' : '每日自动清理'}</Typography.Text>
      <Tag color={v.enabled ? 'success' : 'default'}>{v.enabled ? (english ? 'Enabled' : '已启用') : (english ? 'Disabled' : '已关闭')}</Tag>
      <Select aria-label={english ? 'Daily time' : '每日执行时间'} value={selected} onChange={setHour}
        options={Array.from({ length: 24 }, (_, value) => ({ value, label: time(value) }))} />
      <Button disabled={busy} onClick={confirm}>{english ? 'Schedule with rules above' : '按上方规则定时清理'}</Button>
      {v.enabled && <Button disabled={busy} onClick={() => save.mutate({ enabled: false, keep: v.keep, days: v.days, hour_utc: v.hour_utc, version: v.version })}>{english ? 'Disable schedule' : '关闭定时清理'}</Button>}
    </Space>
    {v.enabled && <Typography.Text>{english ? `Active: keep ${v.keep}, minimum age ${v.days} days, daily at ${time(v.hour_utc)}` : `当前策略每天 ${time(v.hour_utc)} 执行，保留最新 ${v.keep} 个，推送满 ${v.days} 天才清理`}</Typography.Text>}
    <Space wrap>
      {v.next_run && <span>{english ? 'Next run' : '下次执行'} {dateTime(v.next_run)}</span>}
      {v.last_run && <span>{english ? 'Last run' : '上次执行'} {dateTime(v.last_run)}</span>}
      <Tag color={v.result === 'failed' || v.result === 'unauthorized' ? 'error' : 'default'}>{result[v.result]}</Tag>
      {v.last_run && v.result !== 'running' && <span>{english ? 'Deleted' : '已删除'} {v.deleted} · {english ? 'Failed' : '失败'} {v.failed}</span>}
    </Space>
    {save.isError && <Alert type="error" title={english ? 'Save failed. Check current rules and retry.' : '保存失败，请核对当前策略后重试。'} />}
  </Space>
}
