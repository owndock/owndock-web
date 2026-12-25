import { expect, it } from 'vitest'
import { opsRefreshInterval } from './opsPolling'

it('slows down only when all operations are idle', () => {
  expect(opsRefreshInterval()).toBe(5000)
  expect(opsRefreshInterval({ tasks: [{state: 'ok'}], jobs: [{state: 'failed'}] })).toBe(30000)
  for (const activity of [
    { moving: true }, { upgrade: { state: 'running' } },
    { tasks: [{ state: 'ok' }, { state: 'copying' }] }, { jobs: [{ state: 'queued' }] },
  ]) expect(opsRefreshInterval(activity)).toBe(5000)
})
