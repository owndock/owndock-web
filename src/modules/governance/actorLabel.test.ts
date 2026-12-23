import { describe, expect, it } from 'vitest'

import { actorLabel } from './actorLabel'

describe('actor labels', () => {
  it('uses the user name instead of an opaque user id', () => {
    expect(actorLabel('1ffc0e4d3fa0a28e9d4e2cc7780b3f30', [{ id: '1ffc0e4d3fa0a28e9d4e2cc7780b3f30', email: 'owner@example.test', display_name: 'Owner Operator' }], null, false))
      .toBe('Owner Operator')
  })

  it('recognizes the current user without an organization directory', () => {
    expect(actorLabel('user-1', undefined, { id: 'user-1', email: 'member@example.test' }, true)).toBe('member@example.test')
  })

  it('prefers the current profile name over a less complete membership record', () => {
    expect(actorLabel('user-1', [{ id: 'user-1', email: 'member@example.test' }], { id: 'user-1', email: 'member@example.test', display_name: 'Member Name' }, false)).toBe('Member Name')
  })

  it('gives system and unknown actors readable labels', () => {
    expect(actorLabel('system:auto-deployment', undefined, null, false)).toBe('自动任务')
    expect(actorLabel('system:operator-recovery', undefined, null, false)).toBe('系统运维恢复')
    expect(actorLabel('1234567890abcdef', undefined, null, false)).toBe('未知用户 · 12345678…')
  })
})
