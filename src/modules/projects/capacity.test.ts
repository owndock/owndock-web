import { expect, it } from 'vitest'
import { rankHosts } from './capacity'

it('filters stale and undersized nodes and spreads replicas across distinct hosts', () => {
  const req = { cpu_milli: 100, memory_bytes: 1024 }
  const sample = { ...req, disk_bytes: 1024 ** 3, updated: 100, online: true }
  const hosts = ['a','a','b','c','d'].map(managed_host_id => ({ managed_host_id }))
  expect(rankHosts(hosts, { a: sample, b: { ...sample, cpu_milli: 99 }, c: { ...sample, updated: 60 },
    d: { ...sample, cpu_milli: 200, memory_bytes: 2048 } }, req, 100)).toEqual([hosts[4], hosts[0]])
})
