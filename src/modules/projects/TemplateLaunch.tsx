import { platformOptions } from './platforms'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Form, Input, Modal, Space, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ApplicationTemplate } from '../templates/api'
import { createEnvironment, createApplication, createBuildConfiguration, triggerManualBuild, type ProductApplication, type BuildConfiguration } from './api'
import { projectKeys, registryCredentialsQuery, repositoriesQuery, targetsQuery } from './queries'

interface Launch {
  name: string
  source: string
  registry: string
  image: string
  platform: 'linux/amd64' | 'linux/arm64' | 'linux/amd64,linux/arm64'
  environment: string
  variables?: string[]
  target: string
}

export function TemplateLaunch({ project, template, english }: { project: string; template: ApplicationTemplate; english: boolean }) {
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<Launch>()
  const [application, setApplication] = useState<ProductApplication>()
  const [configuration, setConfiguration] = useState<BuildConfiguration>()
  const [key] = useState(() => crypto.randomUUID())
  const nav = useNavigate()
  const client = useQueryClient()
  const sources = useQuery({ ...repositoriesQuery(project), enabled: open })
  const credentials = useQuery({ ...registryCredentialsQuery(project), enabled: open })
  const targets = useQuery({ ...targetsQuery(project), enabled: open })
  const [environment, setEnvironment] = useState<string>()
  const error = sources.error ?? credentials.error ?? targets.error
  const launch = useMutation({
    mutationFn: async (v: Launch) => {
      const source = sources.data?.find(x => x.id === v.source)
      const registry = credentials.data?.find(x => x.id === v.registry)
      if (!source || !registry) throw new Error(english ? 'Select a Git repository and registry.' : '请选择 Git 仓库和镜像仓库。')
      const app = application ?? await createApplication(project, { name: v.name, template_id: template.id })
      setApplication(app)
      void client.invalidateQueries({ queryKey: projectKeys.overview(project, 'applications') })
      const preset = app.template_snapshot
      if (!preset) throw new Error(english ? 'Template unavailable' : '模板不可用')
      const keys = preset.runtime_spec.environment_keys
      const values = v.variables ?? []
      const id = environment ?? (await createEnvironment(project, {
        application_id: app.id, name: v.environment, stage: 'development',
        variables: Object.fromEntries(keys.map((name, i) => [name, values[i] ?? ''])),
      })).id
      setEnvironment(id)
      form.resetFields(['variables'])
      void client.invalidateQueries({ queryKey: projectKeys.overview(project, 'environments') })
      const ref = 'refs/heads/' + source.default_branch
      const config = configuration ?? await createBuildConfiguration(project, app.id, {
        name: 'default', source_repository_id: source.id, dockerfile_path: preset.dockerfile_path, context_path: preset.context_path,
        allowed_refs: [ref], registry_credential_id: registry.id, image_repository: registry.server + '/' + v.image,
        target_platform: v.platform, timeout_seconds: 1800, max_concurrency: 1, auto_create_release: true, release_runtime_spec: preset.runtime_spec,
        automatic_deployments: [{ environment_id: id, runtime_target_id: v.target }],
      })
      setConfiguration(config)
      void client.invalidateQueries({ queryKey: ['projects', project, 'applications', app.id, 'build-configurations'] })
      return triggerManualBuild(project, { application_id: app.id, build_configuration_id: config.id, ref, idempotency_key: key })
    },
    onSuccess: build => { void nav('/projects/' + project + '/builds/' + build.id) },
  })
  return <>
    <Button onClick={() => setOpen(true)}>{english ? 'Build and deploy from Git' : '从 Git 构建并部署'}</Button>
    <Modal title={english ? 'Deploy template to development' : '用模板部署到开发环境'} open={open} onCancel={() => setOpen(false)} closable={!launch.isPending} mask={{ closable: false }} keyboard={!launch.isPending} footer={null}>
      <Form form={form} layout="vertical" disabled={launch.isPending} onFinish={v => launch.mutate(v)}>
        <Typography.Paragraph>{english ? 'Build the default branch and deploy the image to development. No webhook will be added.' : '构建默认分支，推送镜像并部署到开发环境。不会自动添加 Webhook。'}</Typography.Paragraph>
        <Form.Item name="name" label={english ? 'Application name' : '应用名称'} rules={[{ required: true, min: 2, max: 80 }]}><Input disabled={!!application || launch.isPending} /></Form.Item>
        <Form.Item name="source" label={english ? 'Git repository' : 'Git 仓库'} rules={[{ required: true }]}><Select remote={{ kind: 'sources', project: project }} disabled={!!configuration || launch.isPending} options={(sources.data ?? []).map(x => ({ value: x.id, label: x.name + ' · ' + x.default_branch }))} /></Form.Item>
        <Form.Item name="registry" label={english ? 'Registry' : '镜像仓库'} rules={[{ required: true }]}><Select remote={{ kind: 'registries', project: project }} disabled={!!configuration || launch.isPending} options={(credentials.data ?? []).map(x => ({ value: x.id, label: x.name + ' · ' + x.server }))} /></Form.Item>
        <Form.Item name="image" label={english ? 'Image path' : '镜像路径'} rules={[{ required: true, pattern: /^[a-z0-9][a-z0-9._/-]*$/ }]}><Input disabled={!!configuration || launch.isPending} placeholder="team/app" /></Form.Item>
        <Form.Item name="platform" label={english ? 'Platform' : '目标平台'} rules={[{ required: true }]}><Select disabled={!!configuration || launch.isPending} options={platformOptions} /></Form.Item>
        <Form.Item name="environment" initialValue="dev" label={english ? 'New development environment' : '新建开发环境'} rules={[{ required: true, min: 2, max: 80 }]}><Input disabled={!!environment || launch.isPending} /></Form.Item>
        {!environment && template.preset.runtime_spec.environment_keys.map((name, i) =>
          <Form.Item key={name} name={['variables', i]} label={name} rules={[{ required: true, max: 4096 }]}>
            <Input.Password autoComplete="new-password" placeholder={english ? 'Value or secret reference' : '变量值或密钥引用'} />
          </Form.Item>)}
        <Form.Item name="target" label={english ? 'Runtime target' : '运行目标'} rules={[{ required: true }]}><Select remote={{ kind: 'targets', project: project }} eligibility="ready" disabled={!!configuration || launch.isPending} options={(targets.data ?? []).filter(x => x.status === 'ready').map(x => ({ value: x.id, label: x.name }))} /></Form.Item>
        <Space orientation="vertical">
          {(error || launch.error) && <Alert type="error" title={error?.message ?? launch.error?.message} description={application && (english ? 'Application saved. Retry to continue.' : '应用已保存，重试将从失败步骤继续。')} />}
          <Button type="primary" htmlType="submit" loading={launch.isPending} disabled={!!error}>{english ? 'Build and deploy' : '开始构建并部署'}</Button>
        </Space>
      </Form>
    </Modal>
  </>
}
