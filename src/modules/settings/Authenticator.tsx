import { Alert, Button, Card, Modal, QRCode, Space, Tag, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { apiClient } from '../../shared/api/client'

type Action = 'bind' | 'reset' | 'unbind' | 'confirm'

export function Authenticator({ english }: { english: boolean }) {
  const [bound, setBound] = useState<boolean>()
  const [action, setAction] = useState<Action>()
  const [uri, setURI] = useState('')
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const close = () => { setAction(undefined); setURI(''); setFailed(false) }
  useEffect(() => {
    const controller = new AbortController()
    apiClient.POST('/api/v1/terminal-totp', { body: { action: 'status' }, signal: controller.signal })
      .then(({ data }) => { if (data) setBound(data.bound); else setFailed(true) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (!uri) return
    const timer = window.setTimeout(() => { close(); setNotice(english ? 'QR code expired. Start again.' : '二维码已过期，请重新开始。') }, 300000)
    return () => window.clearTimeout(timer)
  }, [uri, english])
  const labels = {
    bind: english ? 'Bind authenticator' : '绑定验证器',
    reset: english ? 'Reset authenticator' : '重置验证器',
    unbind: english ? 'Unbind authenticator' : '解绑验证器',
    confirm: english ? 'Confirm binding' : '确认绑定',
  }
  async function submit(form: HTMLFormElement) {
    if (!action || pending) return
    const values = new FormData(form)
    form.reset()
    setPending(true)
    setFailed(false)
    try {
      const { data } = await apiClient.POST('/api/v1/terminal-totp', { body: {
        action, password: values.get('password') as string, code: (values.get('code') as string | null) ?? '',
      } })
      if (!data) { setFailed(true); return }
      if (data.uri) { setURI(data.uri); setAction('confirm'); return }
      setBound(data.bound)
      setNotice(data.bound ? (english ? 'Bound. Use the next code to connect.' : '绑定成功，请使用下一组验证码连接。') : (english ? 'Authenticator removed.' : '已解绑，管理员终端已停用。'))
      close()
    } catch { setFailed(true) } finally { setPending(false) }
  }
  return <Card id="authenticator" title={english ? 'Administrator terminal · Authenticator' : '管理员终端 · 动态验证码'}>
    <Space orientation="vertical">
      {notice && <Alert title={notice} showIcon />}
      <Typography.Text type="secondary">{english ? 'Applies to your account only. Unbinding disables root access. If you lose your device, contact the platform operator.' : '仅管理当前账号。解绑后无法连接管理员终端。旧设备丢失时，请联系平台维护人员。'}</Typography.Text>
      {bound === undefined ? (failed ? <Alert type="error" title={english ? 'Unable to load authenticator status' : '无法获取绑定状态'} /> : null) :
        <Space wrap><Tag color={bound ? 'green' : 'default'}>{bound ? (english ? 'Bound' : '已绑定') : (english ? 'Unbound' : '未绑定')}</Tag>
          {(bound ? ['reset', 'unbind'] as const : ['bind'] as const).map(a => <Button key={a} danger={a === 'unbind'} onClick={() => { setAction(a); setNotice('') }}>{labels[a]}</Button>)}
        </Space>}
    </Space>
    <Modal destroyOnHidden open={!!action} title={action && labels[action]} footer={null} onCancel={() => !pending && close()}>
      {action && <form className="verification-form" key={action} onSubmit={e => { e.preventDefault(); void submit(e.currentTarget) }}>
        {failed && <Alert type="error" title={english ? 'Check your password and use a fresh code.' : '请检查密码并使用新的验证码。'} />}
        {uri && <><QRCode value={uri} size={210} bgColor="#fff" color="#111" />
          <p>{english ? 'Scan within five minutes. Keep the previous entry until confirmed.' : '请在 5 分钟内扫码，确认成功前保留原验证器。'}</p>
          <details><summary>{english ? 'Manual setup key' : '手动输入密钥'}</summary><code>{new URL(uri).searchParams.get('secret')}</code></details></>}
        <label>{english ? 'OwnDock password' : '账号密码'}<input required name="password" autoComplete="current-password" type="password" className="terminal-verification" /></label>
        {action !== 'bind' && <label>{action === 'confirm' ? (english ? 'New code' : '新验证器验证码') : (english ? 'Current code' : '原验证器验证码')}<input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} className="terminal-verification" /></label>}
        <Button type="primary" htmlType="submit" danger={action === 'unbind'} loading={pending}>{labels[action]}</Button>
      </form>}
    </Modal>
  </Card>
}
