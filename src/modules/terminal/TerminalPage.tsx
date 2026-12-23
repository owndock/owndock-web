import '@xterm/xterm/css/xterm.css'

import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, App, Button, Card, Segmented, Select, Space, Tag, Typography } from 'antd'
import { ArrowLeft, PlugZap, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { createContainerTerminal, createHostTerminal, terminalSocket, terminateTerminal } from './api'
import type { TerminalCredential } from './api'
import { managedHostsQuery } from '../hosts/queries'
import { deploymentQuery, deploymentsQuery, projectsQuery } from '../projects/queries'
import { formatAppTime } from '../../shared/lib/dateTime'

type Mode = 'container' | 'host'
type Connection = { credential: TerminalCredential; socket: WebSocket }

const openedTerminalSockets = new WeakSet<WebSocket>()
const terminalSocketSequences = new WeakMap<WebSocket, number>()

function nextTerminalSequence(socket: WebSocket) {
  const sequence = terminalSocketSequences.get(socket) ?? 1
  terminalSocketSequences.set(socket, sequence + 1)
  return sequence
}

export function TerminalPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const { message } = App.useApp()
  const [mode, setMode] = useState<Mode>(() => search.get('mode') === 'host' ? 'host' : 'container')
  const [projectId, setProjectId] = useState<string | undefined>(() => search.get('project_id') ?? undefined)
  const [deploymentId, setDeploymentId] = useState<string | undefined>(() => search.get('deployment_id') ?? undefined)
  const [hostId, setHostId] = useState<string | undefined>(() => search.get('managed_host_id') ?? undefined)
  const [connection, setConnection] = useState<Connection>()
  const projects = useQuery(projectsQuery())
  const deployments = useQuery({ ...deploymentsQuery(projectId ?? ''), enabled: Boolean(projectId) })
  const selectedDeployment = useQuery({ ...deploymentQuery(projectId ?? '', deploymentId ?? ''), enabled: Boolean(projectId && deploymentId) })
  const hosts = useQuery(managedHostsQuery())
  const create = useMutation({
    mutationFn: () => mode === 'container' ? createContainerTerminal(projectId ?? '', deploymentId ?? '') : createHostTerminal(hostId ?? ''),
    onSuccess(credential) {
      const socket = terminalSocket(credential.session.id)
      setConnection({ credential, socket })
    },
    onError(error) { void message.error(error.message) },
  })
  const terminate = useMutation({ mutationFn: (id: string) => terminateTerminal(id), onError(error) { void message.error(error.message) } })
  useEffect(() => () => {
    if (!connection) return
    connection.socket.close()
    void terminateTerminal(connection.credential.session.id).catch(() => undefined)
  }, [connection])
  const disconnect = async () => {
    if (!connection) return
    connection.socket.close()
    await terminate.mutateAsync(connection.credential.session.id).catch(() => undefined)
    setConnection(undefined)
  }
  const deploymentOptions = (deployments.data ?? []).filter((item) => item.status === 'succeeded')
  if (selectedDeployment.data?.status === 'succeeded' && !deploymentOptions.some((item) => item.id === selectedDeployment.data?.id)) deploymentOptions.push(selectedDeployment.data)
  const canCreate = mode === 'container' ? Boolean(projectId && deploymentId && selectedDeployment.data?.status === 'succeeded') : Boolean(hostId)
  return <div className="page-stack"><header className="page-heading"><div><Button type="link" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/ops-tools')}>{english ? 'Ops tools' : 'Ops 工具'}</Button><p className="page-kicker">{english ? 'Ephemeral · Audited · No recording' : '临时会话 · 全程审计 · 不录屏'}</p><Typography.Title>{english ? 'Constrained terminal' : '受限终端'}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Open an audited terminal on a registered host or running container.' : '在已登记主机或运行中的容器上打开审计终端。'}</Typography.Paragraph></div>{connection && <Button danger icon={<Square size={14} />} loading={terminate.isPending} onClick={() => void disconnect()}>{english ? 'Terminate' : '终止'}</Button>}</header>
    <Alert showIcon type="warning" title={english ? 'Terminal bytes are never persisted by OwnDock' : 'OwnDock 不持久化终端字节'} description={english ? 'Targets, shell, user and privilege are resolved by policy. Do not paste secrets; session identity and lifecycle are audited.' : '目标、Shell、用户与权限由策略解析。请勿粘贴 Secret；会话身份和生命周期会被审计。'} />
    {!connection && <Card><Space wrap><Segmented<Mode> value={mode} options={[{ value: 'container', label: english ? 'Deployment container' : '部署容器' }, { value: 'host', label: english ? 'Managed host' : '受管主机' }]} onChange={(value) => setMode(value)} />{mode === 'container' ? <><Select showSearch optionFilterProp="label" value={projectId} onChange={(value) => { setProjectId(value); setDeploymentId(undefined) }} placeholder="Project" style={{ minWidth: 220 }} loading={projects.isPending} options={(projects.data ?? []).map((item) => ({ value: item.id, label: item.name }))} /><Select showSearch optionFilterProp="label" value={deploymentId} onChange={setDeploymentId} placeholder={english ? 'Successful deployment' : '成功部署'} style={{ minWidth: 300 }} disabled={!projectId} {...(selectedDeployment.isError ? { status: 'error' as const } : {})} loading={deployments.isPending || (Boolean(deploymentId) && selectedDeployment.isPending)} options={deploymentOptions.map((item) => ({ value: item.id, label: `${item.application_id.slice(0, 12)} · ${item.id.slice(0, 12)}` }))} /></> : <Select showSearch optionFilterProp="label" value={hostId} onChange={setHostId} placeholder={english ? 'Online managed host' : '在线受管主机'} style={{ minWidth: 280 }} loading={hosts.isPending} options={(hosts.data ?? []).filter((item) => item.status === 'online').map((item) => ({ value: item.id, label: item.name }))} />}<Button type="primary" icon={<PlugZap size={15} />} disabled={!canCreate} loading={create.isPending} onClick={() => create.mutate()}>{english ? 'Create audited session' : '创建审计会话'}</Button></Space>{mode === 'container' && selectedDeployment.isError ? <Alert showIcon type="error" title={english ? 'Deployment is unavailable or no longer authorized' : '部署不存在或已无权访问'} /> : null}</Card>}
    {connection && <Card title={<Space><Tag color="processing">{connection.credential.session.kind}</Tag><Typography.Text code>{connection.credential.session.id}</Typography.Text></Space>} extra={<Typography.Text type="secondary">{english ? 'Maximum deadline' : '最晚结束'} · {formatAppTime(connection.credential.session.maximum_deadline)}</Typography.Text>}><TerminalSurface connection={connection} english={english} /></Card>}
  </div>
}

function TerminalSurface({ connection, english }: { connection: Connection; english: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'connecting' | 'ready' | 'closed' | 'error'>('connecting')
  useEffect(() => {
    if (!host.current) return
    const terminal = new Terminal({ cursorBlink: true, convertEol: true, fontSize: 13, theme: { background: '#0b1020', foreground: '#d7e1f5', cursor: '#7dd3fc' }, scrollback: 5000 })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    terminal.open(host.current)
    fit.fit()
    const socket = connection.socket
    const sendControl = (type: 'open' | 'resize' | 'ping' | 'close', code?: string) => {
      if (socket.readyState !== WebSocket.OPEN) return
      const dimensions = type === 'open' || type === 'resize' ? { columns: terminal.cols, rows: terminal.rows } : {}
      socket.send(JSON.stringify({ version: 'v1', type, sequence: nextTerminalSequence(socket), ...dimensions, ...(code ? { code } : {}) }))
    }
    const open = () => {
      if (openedTerminalSockets.has(socket)) return
      openedTerminalSockets.add(socket)
      sendControl('open')
    }
    socket.addEventListener('open', open)
    if (socket.readyState === WebSocket.OPEN) open()
    const message = (event: MessageEvent) => {
      if (typeof event.data === 'string') {
        try { const control = JSON.parse(event.data) as { type?: string; code?: string }; if (control.type === 'ready') { setState('ready'); terminal.focus() } else if (control.type === 'error') { setState('error'); terminal.writeln(`\r\n[${control.code ?? 'terminal_error'}]`) } else if (control.type === 'close') { setState('closed'); terminal.writeln(`\r\n[${control.code ?? 'closed'}]`) } } catch { setState('error') }
        return
      }
      if (event.data instanceof ArrayBuffer) terminal.write(new Uint8Array(event.data))
    }
    socket.addEventListener('message', message)
    const closed = () => setState((current) => current === 'error' ? current : 'closed')
    const errored = () => setState('error')
    socket.addEventListener('close', closed)
    socket.addEventListener('error', errored)
    const input = terminal.onData((value) => { if (socket.readyState === WebSocket.OPEN) { const bytes = new TextEncoder().encode(value); if (bytes.length <= 32 * 1024) socket.send(bytes) } })
    const resize = terminal.onResize(() => { if (openedTerminalSockets.has(socket)) sendControl('resize') })
    const observer = new ResizeObserver(() => fit.fit())
    observer.observe(host.current)
    return () => { observer.disconnect(); input.dispose(); resize.dispose(); socket.removeEventListener('open', open); socket.removeEventListener('message', message); socket.removeEventListener('close', closed); socket.removeEventListener('error', errored); terminal.dispose() }
  }, [connection])
  return <><div ref={host} style={{ height: 'min(62vh, 620px)', width: '100%', background: '#0b1020', padding: 8 }} /><Typography.Text type="secondary">{english ? 'Connection' : '连接'}: {state}</Typography.Text></>
}
