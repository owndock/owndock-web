import type { BuildForm } from '../projects/delivery'

export interface PipelineTemplate {
  id: string
  name: string
  description: string
  checks: NonNullable<BuildForm['checks']>
  limit: number
  approval: boolean
}

export function pipelineTemplates(english: boolean): PipelineTemplate[] {
  return [
    {
      id: 'image', name: english ? 'Build and push' : '构建并推送',
      description: english ? 'Build directly from the Dockerfile. No check stages required.' : '直接构建并推送镜像，无需额外检查阶段。',
      checks: [], limit: 1, approval: false,
    },
    {
      id: 'test', name: english ? 'Test before build' : '测试通过后构建',
      description: english ? 'Run test before building. Retry once on failure.' : '先运行 test，失败时重试一次，通过后构建镜像。',
      checks: [{ name: 'test', retries: 1 }], limit: 1, approval: false,
    },
    {
      id: 'parallel', name: english ? 'Parallel checks' : '并行检查',
      description: english ? 'Run lint and test in parallel. Both must pass.' : '并行运行 lint 和 test，全部通过后构建镜像。',
      checks: [{ name: 'lint' }, { name: 'test', parallel: true }], limit: 2, approval: false,
    },
    {
      id: 'review', name: english ? 'Approval and release checks' : '审批与发布检查',
      description: english ? 'Require approval before checkout. Run test on every build and integration on tags only.' : '审批后拉取代码。每次运行 test，构建标签时再运行 integration。',
      checks: [{ name: 'test' }, { name: 'integration', when: 'tag' }], limit: 1, approval: true,
    },
  ]
}

// Only copy orchestration fields. Never transplant credentials, targets or build arguments.
export function pipelineDefaults(template: PipelineTemplate, approval = false) {
  return {
    checks: template.checks.map(check => ({ ...check })),
    limit: template.limit,
    approval: approval || template.approval,
  }
}
