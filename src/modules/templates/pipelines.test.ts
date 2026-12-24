import { expect, it } from 'vitest'
import { pipelineDefaults, pipelineTemplates } from './pipelines'

it('uses the same orchestration settings in both locales', () => {
  const values = (english: boolean) => pipelineTemplates(english).map(item => [item.id, pipelineDefaults(item)])
  expect(values(true)).toEqual(values(false))
  expect(values(false)).toEqual([
    ['image', { checks: [], limit: 1, approval: false }],
    ['test', { checks: [{ name: 'test', retries: 1 }], limit: 1, approval: false }],
    ['parallel', { checks: [{ name: 'lint' }, { name: 'test', parallel: true }], limit: 2, approval: false }],
    ['review', { checks: [{ name: 'test' }, { name: 'integration', when: 'tag' }], limit: 1, approval: true }],
  ])
})

it('keeps existing approval and isolates edited stages from the catalog', () => {
  const template = pipelineTemplates(false).find(item => item.id === 'parallel')!
  const first = pipelineDefaults(template, true)
  first.checks[0]!.name = 'style'
  expect(first.approval).toBe(true)
  expect(pipelineDefaults(template).checks[0]?.name).toBe('lint')
})
