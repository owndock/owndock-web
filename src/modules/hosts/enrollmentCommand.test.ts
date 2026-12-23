import { expect, it } from 'vitest'
import { enrollmentCommand } from './enrollmentCommand'

it('uses distinct HTTPS endpoints and reads the token privately', () => {
  const cmd = enrollmentCommand('https://api.example.com/', 'https://agent.example.com:8443')
  expect(cmd).toContain('https://api.example.com/api/v1/agent/enrollments:exchange')
  expect(cmd).toContain('https://agent.example.com:8443/api/v1/agent/connect')
  expect(cmd).toContain('read -rsp')
  expect(cmd).toContain('--token-file')
})
it.each(['http://api.local', 'https://127.0.0.1', 'https://u:p@host', 'https://host/a', 'https://host;id', 'https://host:99999'])('rejects %s', value => {
  expect(enrollmentCommand(value, 'https://control.example.com')).toBeNull()
})
