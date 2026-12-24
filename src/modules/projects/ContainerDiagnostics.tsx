import { Alert, Button, Space, Table, Typography } from 'antd'
import { useState } from 'react'
import { apiClient } from '../../shared/api/client'
import type { RuntimeInventoryState } from './api'

export function ContainerDiagnostics({ project, item, english }: { project: string; item: RuntimeInventoryState; english: boolean }) {
  const [files, setFiles] = useState<string[]>()
  const [preview, setPreview] = useState('')
  const [rows, setRows] = useState<string[][]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [truncated, setTruncated] = useState(false)
  async function load(action: 'processes' | 'diagnostic_files' | 'preview', file?: string) {
    setBusy(true)
    setError(false)
    setPreview('')
    if (action === 'processes') { setRows(undefined); setTruncated(false) }
    if (action === 'diagnostic_files') setFiles(undefined)
    try {
      const { data } = await apiClient.POST('/api/v1/projects/{project_id}/runtime-inventory', {
        params: { path: { project_id: project } },
        body: { runtime_id: item.runtime_id, runtime_target_id: item.runtime_target_id, action, task: file ? { file } : {} },
      })
      if (!data) { setError(true); return }
      if (action === 'processes') {
        setRows((data.text ?? '').split('\n').filter(Boolean).map(line => line.split('\t')))
        setTruncated(!!data.truncated)
      } else if (action === 'diagnostic_files') setFiles(data.files ?? [])
      else setPreview(file + '\n' + (data.text ?? ''))
    } catch { setError(true) } finally { setBusy(false) }
  }
  const titles = english ? ['PID','PPID','State','Elapsed','CPU time','RSS (KiB)','Name'] : ['PID','父进程','状态','运行时长','CPU 时间','内存 (KiB)','名称']
  return <div className="container-diagnostics">
    <Typography.Title level={5}>{english ? 'Read-only diagnostics' : '只读排障'}</Typography.Title>
    <Space wrap>
      <Button disabled={busy} onClick={() => void load('processes')}>{english ? 'Refresh processes' : '查看进程'}</Button>
      <Button disabled={busy} onClick={() => void load('diagnostic_files')}>{english ? 'Diagnostic files' : '诊断文件'}</Button>
    </Space>
    {error && <Alert type="error" title={english ? 'Check the Agent version and container status.' : '请检查 Agent 版本和容器运行状态。'} />}
    {rows && <Typography.Paragraph type="secondary">{english ? 'Node PID · S sleeping, R running, D waiting for I/O, Z zombie' : '节点进程号 · S 休眠，R 运行，D 等待 I/O，Z 僵尸进程'}</Typography.Paragraph>}
    {rows && <Table size="small" scroll={{ x: 660 }} pagination={false} dataSource={rows} rowKey={row => row[0] ?? row.join()} columns={titles.map((title,i) => ({ title, key: i, render: (_: unknown,row: string[]) => row[i] }))} />}
    {truncated && <Typography.Text>{english ? 'Partial list' : '仅显示部分进程'}</Typography.Text>}
    {files && <div>{files.length === 0 ? (english ? 'No permitted files' : '没有可预览的文件') : files.map(f => <Button key={f} type="link" disabled={busy} onClick={() => void load('preview', f)}>{f}</Button>)}</div>}
    {preview && <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{preview}</pre>}
  </div>
}
