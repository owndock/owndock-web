import { Input, Typography } from 'antd'
import { useState } from 'react'

import { enrollmentCommand } from './enrollmentCommand'

export function EnrollmentGuide({ english }: { english: boolean }) {
  const [api, setApi] = useState(location.protocol === 'https:' ? location.origin : '')
  const [control, setControl] = useState('')
  const command = enrollmentCommand(api, control)
  return <div className="enrollment-token">
    <Typography.Text>{english ? 'On a Linux host with Docker and systemd, open the verified Agent package directory. Run the command and paste the token when prompted.' : '在已安装 Docker 和 systemd 的 Linux 主机上，进入已验签的 Agent 解压目录。运行命令，按提示粘贴令牌。'}</Typography.Text>
    <label>{english ? 'Enrollment API' : '注册服务地址'}<Input placeholder="https://console.example.com" value={api} onChange={(event) => setApi(event.target.value)} /></label>
    <label>{english ? 'Agent control endpoint' : '节点连接地址'}<Input placeholder="https://control.example.com:8443" value={control} onChange={(event) => setControl(event.target.value)} /></label>
    {command ? <Typography.Paragraph copyable={{ text: command }} style={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>{command}</Typography.Paragraph>
      : <small>{english ? 'Enter two HTTPS origins reachable from this host, without paths.' : '请填写主机可访问的两个 HTTPS 地址，无需填写路径。'}</small>}
  </div>
}
