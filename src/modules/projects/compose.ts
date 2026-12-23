import { JSON_SCHEMA, load } from 'js-yaml'

import type { CreateProjectDeploymentRequest } from './api'
type Bindings = NonNullable<CreateProjectDeploymentRequest['bindings']>
export type ComposeService = { bindings: Bindings; createVolumes: string[]; createNetworks: string[]; name: string; release: string; image: string; dependencies: string[] }

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function parseCompose(source: string): ComposeService[] {
  if (source.length > 32768 || /(^|\s)[&*][\w-]/m.test(source)) throw Error('document')
  const doc = load(source, { schema: JSON_SCHEMA })
  if (!record(doc) || !record(doc.services) || Object.keys(doc).some(key => !['services','networks','volumes'].includes(key))) throw Error('services')
  function resources(input: unknown) {
    const result = new Map<string, { name: string; external: boolean }>()
    if (input === undefined) return result
    if (!record(input)) throw Error('resources')
    for (const [key,value] of Object.entries(input)) {
      const def: unknown = value ?? {}
      if (!record(def) || Object.keys(def).some(k => !['name','external'].includes(k)) ||
          (def.external !== undefined && typeof def.external !== 'boolean')) throw Error(key)
      const name = def.name ?? key
      if (typeof name !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(name)) throw Error(key)
      result.set(key,{ name,external: def.external === true })
    }
    return result
  }
  const volumes = resources(doc.volumes)
  const networks = resources(doc.networks)
  const services = new Map<string, ComposeService>()
  for (const [name, item] of Object.entries(doc.services)) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(name) || !record(item)) throw Error('name')
    const field = Object.keys(item).find(key => !['image', 'volumes', 'networks', 'depends_on', 'x-owndock-release'].includes(key))
    if (field !== undefined) throw Error(name + '.' + field)
    if (typeof item.image !== 'string' || !/^[^\s@]+@sha256:[a-f0-9]{64}$/.test(item.image)) throw Error(name + '.image')
    const deps = item.depends_on === undefined ? [] : item.depends_on
    if (!Array.isArray(deps) || deps.some(v => typeof v !== 'string') || new Set(deps).size !== deps.length) throw Error(name + '.depends_on')
    const release = item['x-owndock-release'] === undefined ? '' : item['x-owndock-release']
    if (typeof release !== 'string') throw Error(name + '.x-owndock-release')
    const bindings: Bindings = {}
    const createNetworks: string[] = [], createVolumes: string[] = []
    if (item.networks !== undefined) {
      if (!Array.isArray(item.networks) || item.networks.length > 8) throw Error(name + '.networks')
      bindings.networks = item.networks.map((key: unknown) => {
        const entry = typeof key === 'string' && networks.get(key)
        if (!entry) throw Error(name + '.networks')
        if (!entry.external) createNetworks.push(entry.name)
        return entry.name
      })
      if (new Set(bindings.networks).size !== bindings.networks.length) throw Error(name + '.networks')
    }
    if (item.volumes !== undefined) {
      if (!Array.isArray(item.volumes) || item.volumes.length > 8) throw Error(name + '.volumes')
      bindings.volumes = []
      for (const spec of item.volumes as unknown[]) {
        if (typeof spec !== 'string') throw Error(name + '.volumes')
        const [key,path,mode='rw'] = spec.split(':')
        const entry = key && volumes.get(key)
        if (!entry || !path || path.length > 128 || !/^\/(data|mnt)(\/[a-zA-Z0-9_-]+)*$/.test(path) ||
            !['ro','rw'].includes(mode) || spec.split(':').length > 3 ||
            bindings.volumes.some(v => v.volume === entry.name || (path+'/').startsWith(v.path+'/') || (v.path+'/').startsWith(path+'/'))) throw Error(name + '.volumes')
        if (!entry.external) createVolumes.push(entry.name)
        bindings.volumes.push({ volume:entry.name, path, read_only:mode==='ro' })
      }
    }
    services.set(name, { bindings, createNetworks, createVolumes, name, release, image: item.image, dependencies: deps as string[] })
  }
  if (services.size < 1 || services.size > 20) throw Error('services')
  const sorted: ComposeService[] = []
  const visiting = new Set<string>()
  function visit(name: string) {
    const item = services.get(name)
    if (!item || visiting.has(name)) throw Error('depends_on · ' + name)
    if (sorted.includes(item)) return
    visiting.add(name)
    item.dependencies.forEach(visit)
    visiting.delete(name)
    sorted.push(item)
  }
  services.forEach(item => visit(item.name))
  return sorted
}

export function mergeBindings(old: Bindings | undefined, next: Bindings): Bindings {
  const volumes = old?.volume && old.path ? [{volume:old.volume,path:old.path,read_only:!!old.read_only}] : old?.volumes
  const networks = old?.network ? [old.network] : old?.networks
  return { volumes: next.volumes ?? volumes ?? [], networks: next.networks ?? networks ?? [] }
}
