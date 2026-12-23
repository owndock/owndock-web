import { expect, it } from 'vitest'
import { parseCompose } from './compose'
const image = 'repo/demo@sha256:' + 'c'.repeat(64)
it('orders shared dependencies once before consumers', () => {
  const services = { web: { image, depends_on: ['api','cache'] }, api: { image, depends_on: ['cache'] }, cache: { image } }
  expect(parseCompose(JSON.stringify({ services })).map(s => s.name)).toEqual(['cache','api','web'])
})
it('reads a YAML document', () => {
  expect(parseCompose('services:\n  service:\n    image: ' + image)[0]?.image).toBe(image)
})
it.each([{ image, depends_on: ['web'] }, { image, depends_on: ['unknown'] }, { image, privileged: true }, { image: 'repo:latest' }, { image, volumes: ['/etc:/data'] }])('rejects invalid or unsupported service fields', web => {
  expect(() => parseCompose(JSON.stringify({ services: { web } }))).toThrow()
})
it('keeps an explicit release when multiple releases have the same image', () => {
  const web = { image, 'x-owndock-release': 'release-2' }
  expect(parseCompose(JSON.stringify({ services: { web } }))[0]?.release).toBe('release-2')
})

it('resolves shared resources and preserves external ownership', () => {
  const service = parseCompose(JSON.stringify({ volumes: { data:null }, networks: { shared:{name:'web-net',external:true} }, services:{ web:{image,networks:['shared'],volumes:['data:/data/cache:ro']} } }))[0]
  expect(service?.bindings).toEqual({networks:['web-net'],volumes:[{volume:'data', path:'/data/cache',read_only:true}]})
  expect(service?.createNetworks).toEqual([])
  expect(service?.createVolumes).toEqual(['data'])
})
it('rejects overlapping mounts', () => {
  expect(() => parseCompose(JSON.stringify({volumes:{a:null,b:null},services:{web:{image,volumes:['a:/data','b:/data/x']}}}))).toThrow()
})
