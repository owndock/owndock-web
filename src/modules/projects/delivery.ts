import type { BuildConfiguration, CreateBuildConfigurationRequest } from './api'

export type BuildForm = Omit<CreateBuildConfigurationRequest, 'allowed_refs'> & {
  allowed_refs: string
  approval?: boolean
  limit?: number
  checks?: {name: string; include?: string; exclude?: string; sources?: string; parallel?: boolean; when?: 'branch' | 'tag'; retries?: number}[]
  target?: string
  parameters?: { name: string; value: string }[]
  checkHealth: boolean
}

export function deliveryValues(item?: Pick<BuildConfiguration, 'release_runtime_spec' | 'pipeline' | 'automatic_deployments'>) {
  const spec = item?.release_runtime_spec
  return {
    limit: item?.pipeline?.limit ?? 2,
    approval: item?.pipeline?.approval ?? false,
    checks: (item?.pipeline?.checks ?? []).map(name => ({name, ...item?.pipeline?.rules?.[name]})),
    target: item?.pipeline?.target ?? '',
    parameters: Object.entries(item?.pipeline?.args ?? {}).map(([name, value]) => ({ name, value })),
    checkHealth: Boolean(spec?.health_check),
    automatic_deployments: item?.automatic_deployments ?? [],
    release_runtime_spec: {
      ports: spec?.ports ?? [],
      environment_keys: spec?.environment_keys ?? [],
      resources: spec?.resources ?? { cpu_milli: 500, memory_bytes: 256 * 1024 ** 2 },
      health_check: spec?.health_check ?? {
        command: [], interval_seconds: 10, timeout_seconds: 3, retries: 3, start_period_seconds: 0,
      },
    },
  }
}

export function buildRequest(form: BuildForm, canMaintain: boolean): CreateBuildConfigurationRequest {
  const { approval, limit, checks = [], target, parameters, checkHealth, allowed_refs, automatic_deployments, release_runtime_spec, ...fields } = form
  const runtime = release_runtime_spec && { ...release_runtime_spec }
  if (runtime && !checkHealth) delete runtime.health_check
  return {
    ...fields,
    pipeline: {
      limit: limit ?? 2,
      approval: Boolean(approval),
      checks: checks.map(c => c.name),
      rules: Object.fromEntries(checks.map(({name, ...rule}) => [name, rule])),
      target: target ?? '', args: Object.fromEntries((parameters ?? []).map(({ name, value }) => [name, value])) },
    allowed_refs: allowed_refs.split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean),
    ...(runtime ? { release_runtime_spec: runtime } : {}),
    ...(canMaintain ? { automatic_deployments: fields.auto_create_release ? automatic_deployments ?? [] : [] } : {}),
  }
}
