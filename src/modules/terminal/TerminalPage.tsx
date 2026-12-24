import '@xterm/xterm/css/xterm.css'

import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, App, Button, Card, Modal, Segmented, Space, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ArrowLeft, PlugZap, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { createContainerTerminal, createHostTerminal, terminalSocket, terminateTerminal } from './api'
import type { TerminalCredential } from './api'
import { managedHostsQuery } from '../hosts/queries'
import { applicationsQuery, environmentsQuery, deploymentQuery, deploymentsQuery } from '../projects/queries'
import { useAuth } from '../identity/AuthContext'
import { ApiError } from '../../shared/api/errors'
import { formatAppTime } from '../../shared/lib/dateTime'

type Mode = 'container' | 'host' | 'admin'
type Connection = { credential: TerminalCredential; socket: WebSocket }

const openedTerminalSockets = new WeakSet<WebSocket>()
const terminalSocketSequences = new WeakMap<WebSocket, number>()

function nextTerminalSequence(socket: WebSocket) {
  const sequence = terminalSocketSequences.get(socket) ?? 1
  terminalSocketSequences.set(socket, sequence + 1)
  return sequence
}

export function TerminalPage() {
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { user } = useAuth()
  const owner = user?.role === 'owner'
  const [confirming, setConfirming] = useState(false)
  const otp = useRef<HTMLInputElement>(null)
  const password = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const { message } = App.useApp()
  const [mode, setMode] = useState<Mode>(() => owner && search.get('mode') === 'admin' ? 'admin' : search.get('mode') === 'host' ? 'host' : 'container')
  const [projectId, setProjectId] = useState<string | undefined>(() => search.get('project_id') ?? undefined)
  const [deploymentId, setDeploymentId] = useState<string | undefined>(() => search.get('deployment_id') ?? undefined)
  const [hostId, setHostId] = useState<string | undefined>(() => search.get('managed_host_id') ?? undefined)
  const [connection, setConnection] = useState<Connection>()
  const applications = useQuery({ ...applicationsQuery(projectId ?? ''), enabled: Boolean(projectId && mode === 'container') })
  const environments = useQuery({ ...environmentsQuery(projectId ?? ''), enabled: Boolean(projectId && mode === 'container') })
  const deployments = useQuery({ ...deploymentsQuery(projectId ?? ''), enabled: Boolean(projectId) })
  const selectedDeployment = useQuery({ ...deploymentQuery(projectId ?? '', deploymentId ?? ''), enabled: Boolean(projectId && deploymentId) })
  const hosts = useQuery(managedHostsQuery())
  const create = useMutation({
    mutationFn: () => {
      if (mode === 'container') return createContainerTerminal(projectId ?? '', deploymentId ?? '')
      if (mode === 'host') return createHostTerminal(hostId ?? '')
      const code = otp.current?.value.trim() ?? ''
      if (!/^\d{6}$/.test(code)) throw new Error(english ? 'Enter the six-digit authenticator code.' : '请输入 6 位动态验证码。')
      if (otp.current) otp.current.value = ''
      const value = password.current?.value
      if (password.current) password.current.value = ''
      if (!owner || !value) throw new Error(english ? 'Enter your current password.' : '请输入当前账号密码。')
      return createHostTerminal(hostId ?? '', { password: value, totp: code })
    },
    onSuccess(credential) {
      if (credential.session.kind !== mode) {
        void terminateTerminal(credential.session.id).catch(() => undefined)
        void message.error(english ? 'Terminal mode mismatch. Check the API version.' : '终端模式不匹配，请检查后端版本。')
        return
      }
      setConfirming(false)
      const socket = terminalSocket(credential.session.id)
      setConnection({ credential, socket })
    },
    onError(error) {
      if (mode === 'admin' && error instanceof ApiError) {
        if (error.code === 'terminal_verification_failed') return void message.error(english ? 'Verification failed. Check your password and enter a fresh authenticator code.' : '验证失败，请检查密码并使用新的动态验证码。')
        if (error.status === 409) return void message.error(english ? 'Check the dedicated SSH configuration and host availability.' : '请检查主机状态及管理员专用 SSH 配置。')
      }
      void message.error(error.message)
    },
  })

  useEffect(() => () => {
    if (!connection) return
    const { socket, credential } = connection
    const terminate = () => {
      socket.close()
      void terminateTerminal(credential.session.id).catch(() => undefined)
    }
    if (socket.readyState !== WebSocket.OPEN || !openedTerminalSockets.has(socket)) {
      terminate()
      return
    }
    // Let the server record a user-requested close before closing the transport.
    const fallback = window.setTimeout(terminate, 3000)
    socket.addEventListener('close', (event) => {
      window.clearTimeout(fallback)
      if (event.code !== 1000) void terminateTerminal(credential.session.id).catch(() => undefined)
    }, { once: true })
    socket.send(JSON.stringify({ version: 'v1', type: 'close', sequence: nextTerminalSequence(socket) }))
  }, [connection])
  const disconnect = () => {
    if (!connection) return
    setConnection(undefined)
  }
  const deploymentOptions = (deployments.data ?? []).filter((item) => item.status === 'succeeded')
  if (selectedDeployment.data?.status === 'succeeded' && !deploymentOptions.some((item) => item.id === selectedDeployment.data?.id)) deploymentOptions.push(selectedDeployment.data)
  const selectedHost = hosts.data?.find(h => h.id === hostId)
  const hostDisabled = mode === 'host' && selectedHost?.connection_mode === 'agent' && !selectedHost.capabilities.includes('terminal.host')
  const admin = mode === 'admin'
  const canCreate = mode === 'container' ? Boolean(projectId && deploymentId && selectedDeployment.data?.status === 'succeeded') : selectedHost?.status === 'online' && !hostDisabled && (!admin || (owner && selectedHost.admin_terminal_configured === true))
  return <div className="page-stack"><header className="page-heading"><div><Button type="link" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/ops-tools')}>{t('nav.opsTools')}</Button><p className="page-kicker">{english ? 'Ephemeral · Audited · No recording' : '临时会话 · 连接记录'}</p><Typography.Title>{t('nav.terminal')}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'Open an audited terminal on a registered host or running container.' : '选择在线主机或运行中的容器，按已授权的权限连接。'}</Typography.Paragraph></div>{connection && <Button danger icon={<Square size={14} />} onClick={() => void disconnect()}>{english ? 'Terminate' : '终止'}</Button>}</header>
    <Alert showIcon type="warning" title={english ? 'OwnDock does not save terminal input or output' : 'OwnDock 不保存终端输入和输出'} description={english ? 'Connection details and times are logged. Do not paste passwords or keys.' : '系统会记录谁连接了哪台主机或容器，以及连接和断开时间。请勿粘贴密码或密钥。'} />
    {!connection && <Card><Space className="tool-controls" wrap><Segmented<Mode> disabled={create.isPending} value={mode} options={[{ value: 'container', label: english ? 'Container' : '容器终端' }, { value: 'host', label: english ? 'Host' : '主机终端' }, ...(owner ? [{ value: 'admin' as const, label: english ? 'Administrator' : '管理员终端' }] : [])]} onChange={(value) => setMode(value)} />{mode === 'container' ? <><Select remote={{ kind: 'projects' }} disabled={create.isPending} value={projectId} onChange={(value) => { setProjectId(value); setDeploymentId(undefined) }} placeholder={english ? 'Project' : '项目'} style={{ width: 220, maxWidth: '100%' }}  /><Select remote={{ kind: 'deployments', project: projectId }} eligibility="succeeded" value={deploymentId} onChange={setDeploymentId} placeholder={english ? 'Successful deployment' : '成功部署'} style={{ width: 300, maxWidth: '100%' }} disabled={!projectId || create.isPending} {...(selectedDeployment.isError ? { status: 'error' as const } : {})} loading={deployments.isPending || (Boolean(deploymentId) && selectedDeployment.isPending)} options={deploymentOptions.map((item) => ({ value: item.id, label: `${applications.data?.find(a => a.id === item.application_id)?.name ?? item.application_id.slice(0, 12)} · ${environments.data?.find(e => e.id === item.environment_id)?.name ?? item.environment_id.slice(0, 8)} · ${item.id.slice(0, 12)}` }))} /></> : <Select remote={{ kind: 'hosts' }} eligibility="online" disabled={create.isPending} value={hostId} onChange={setHostId} placeholder={english ? 'Online managed host' : '在线受管主机'} style={{ width: 280, maxWidth: '100%' }} loading={hosts.isPending} options={(hosts.data ?? []).filter((item) => item.status === 'online').map((item) => ({ value: item.id, label: admin && !item.admin_terminal_configured ? item.name + (english ? ' · Not configured' : ' · 未配置') : item.name }))} />}<Button type="primary" icon={<PlugZap size={15} />} disabled={!canCreate} loading={create.isPending} danger={admin} onClick={() => admin ? setConfirming(true) : create.mutate()}>{english ? 'Create audited session' : '创建审计会话'}</Button></Space>
      {mode === 'container' && <Typography.Paragraph type="secondary">{english ? 'Select the active deployment. On configured nodes, shell-less images open an isolated network diagnostics container.' : '请选择当前运行的部署。镜像没有 Shell 时，已配置的节点会打开独立调试容器，仅共享应用网络。'}</Typography.Paragraph>}
      {admin && <Button type="link" onClick={() => void navigate('/settings#authenticator')}>{english ? 'Manage authenticator' : '管理动态验证码'}</Button>}
      {admin && selectedHost && !selectedHost.admin_terminal_configured && <Alert showIcon type="info" title={english ? 'Administrator SSH is not configured on this host.' : '这台主机尚未配置管理员 SSH，无法连接。'} />}
      {admin && <Alert showIcon type="warning" title={english ? 'Root access requires a dedicated SSH configuration' : '管理员终端使用 root 身份，需单独配置 SSH'} description={english ? 'Owners only. Enter your password and authenticator code on every connection. Idle limit 2 minutes, maximum 15 minutes.' : '仅组织所有者可用，每次连接需验证密码和动态验证码。空闲最多 2 分钟，单次最多 15 分钟。'} />}
      <Modal open={confirming && admin && owner} destroyOnHidden title={english ? 'Verify administrator access' : '验证管理员身份'} okText={english ? 'Connect as root' : '以 root 身份连接'} okButtonProps={{ danger: true, disabled: !canCreate }} confirmLoading={create.isPending} cancelButtonProps={{ disabled: create.isPending }} onCancel={() => !create.isPending && setConfirming(false)} onOk={() => create.mutate()}>
        <Typography.Paragraph>{english ? 'Target host' : '目标主机'} · <strong>{selectedHost?.name}</strong></Typography.Paragraph>
        <label>{english ? 'Current OwnDock password' : '当前 OwnDock 账号密码'}<input className="ant-input terminal-verification" type="password" ref={password} autoComplete="current-password" maxLength={1024} disabled={create.isPending} /></label>
        <label>{english ? 'Authenticator code' : '动态验证码'}<input ref={otp} className="ant-input terminal-verification" type="text" inputMode="numeric" autoComplete="one-time-code" placeholder={english ? '6 digits' : '输入 6 位验证码'} maxLength={6} disabled={create.isPending} onKeyDown={e => { if (e.key === 'Enter' && canCreate && !create.isPending) create.mutate() }} /></label>
      </Modal>
      {hostDisabled && <Alert showIcon type="warning" title={english ? 'Host terminal is disabled on this Agent.' : '这台主机的 Agent 未开启主机终端。'} description={english ? 'Ask the host administrator to enable host_terminal and terminal.host.' : '请联系主机管理员开启主机终端并重启 Agent。'} />}{mode === 'container' && selectedDeployment.isError ? <Alert showIcon type="error" title={english ? 'Deployment is unavailable or no longer authorized' : '部署不存在或已无权访问'} /> : null}</Card>}
    {connection && <Card title={<Space><Tag color="processing">{admin ? 'root' : mode === 'host' ? (english ? 'Host' : '主机') : (english ? 'Container' : '容器')}</Tag><Typography.Text>{mode !== 'container' ? hosts.data?.find(h => h.id === hostId)?.name : applications.data?.find(a => a.id === selectedDeployment.data?.application_id)?.name}</Typography.Text><Typography.Text type="secondary" copyable={{ text: connection.credential.session.id }}>{english ? 'Session' : '会话'} {connection.credential.session.id.slice(0, 8)}</Typography.Text>{owner && <a target="_blank" rel="noreferrer" href={'/audit-events?resource_id=' + encodeURIComponent(connection.credential.session.id)}>{english ? 'Audit history' : '查看审计'}</a>}</Space>} extra={<Typography.Text type="secondary">{english ? 'Maximum deadline' : '最晚结束'} · {formatAppTime(connection.credential.session.maximum_deadline)}</Typography.Text>}><TerminalSurface connection={connection} english={english} /></Card>}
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
    const closed = (event: CloseEvent) => setState(current => current === 'error' || event.code === 1013 || current === 'connecting' ? 'error' : 'closed')
    const errored = () => setState('error')
    socket.addEventListener('close', closed)
    socket.addEventListener('error', errored)
    if (socket.readyState === WebSocket.CLOSED) errored()
    const input = terminal.onData((value) => { if (socket.readyState === WebSocket.OPEN) { const bytes = new TextEncoder().encode(value); if (bytes.length <= 32 * 1024) socket.send(bytes) } })
    const resize = terminal.onResize(() => { if (openedTerminalSockets.has(socket)) sendControl('resize') })
    const observer = new ResizeObserver(() => fit.fit())
    observer.observe(host.current)
    return () => { observer.disconnect(); input.dispose(); resize.dispose(); socket.removeEventListener('open', open); socket.removeEventListener('message', message); socket.removeEventListener('close', closed); socket.removeEventListener('error', errored); terminal.dispose() }
  }, [connection])
  return <><div ref={host} style={{ height: 'min(62vh, 620px)', width: '100%', background: '#0b1020', padding: 8 }} /><div role="status">{english ? { connecting: 'Connecting…', ready: 'Connected', closed: 'Disconnected', error: 'Connection failed. End the session and reconnect. Check the WebSocket proxy if this persists.' }[state] : { connecting: '正在连接…', ready: '已连接', closed: '连接已断开', error: '连接失败，请终止会话后重连。若仍失败，请检查代理是否支持 WebSocket。' }[state]}</div></>
}
