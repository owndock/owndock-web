import { it, expect } from 'vitest'
import { deploymentResults } from './deploymentResults'

it('announces new outcomes once across detail and list refreshes', () => {
  const check = deploymentResults('p')
  const done = { project_id: 'p', id: 'd', status: 'succeeded' } as const
  expect(check([done], true).size).toBe(0)
  expect(check([{...done, id:'b', status:'deploying'}], false).size).toBe(0)
  expect(check([{...done, id:'b'}], false)).toEqual(new Set(['b']))
  expect(check([{...done, id:'b'}, {...done, project_id:'other', id:'c'}], true).size).toBe(0)
  expect(check([{...done, id:'f', status:'failed'}], true)).toEqual(new Set(['f']))
})
