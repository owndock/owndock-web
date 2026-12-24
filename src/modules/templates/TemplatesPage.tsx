import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, Empty, Form, Input, InputNumber, Modal, Skeleton, Space, Tabs, Tag, Typography } from 'antd'
import { ArrowRight, Box, Cpu, HeartPulse, Library, LockKeyhole, Plus } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { ApiError } from '../../shared/api/errors'
import type { AppLocale } from '../../shared/config/i18n'
import { useAuth } from '../identity/AuthContext'
import { createCustomTemplate, type CreateTemplateRequest } from './api'
import { formatBytes, templateText } from './format'
import { PipelineCatalog } from './PipelineCatalog'
import { templateKeys, templatesQuery } from './queries'

interface TemplateForm {
  id: string
  name_en: string
  name_zh: string
  description_en: string
  description_zh: string
  dockerfile_path: string
  context_path: string
  cpu_milli: number
  memory_mib: number
  port_name?: string
  container_port?: number
  environment_keys?: string
}

export function TemplatesPage() {
  const { t, i18n } = useTranslation()
  const locale: AppLocale = i18n.resolvedLanguage === 'en-US' ? 'en-US' : 'zh-CN'
  const english = locale === 'en-US'
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { message } = App.useApp()
  const [tab, setTab] = useState('apps')
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<TemplateForm>()
  const templates = useQuery(templatesQuery())
  const create = useMutation({
    mutationFn: (values: TemplateForm) => createCustomTemplate(toCreateRequest(values)),
    async onSuccess(template) {
      await queryClient.invalidateQueries({ queryKey: templateKeys.all })
      setOpen(false)
      form.resetFields()
      void message.success(english ? 'Custom template created' : '自定义模板已创建')
      void navigate(`/templates/${template.id}`)
    },
  })
  const canCreate = user?.role === 'owner'

  return (
    <div className="page-stack templates-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">{english ? 'Template catalog' : '模板目录'}</p>
          <Typography.Title>{t('nav.templates')}</Typography.Title>
          <Typography.Paragraph type="secondary">
            {english ? 'Reuse application settings and Git build stages.' : '复用应用配置和 Git 构建流程。'}
          </Typography.Paragraph>
        </div>
        {tab === 'apps' && (canCreate ? <Button type="primary" icon={<Plus size={16} />} onClick={() => setOpen(true)}>{english ? 'Create template' : '新增模板'}</Button> : <Tag color="cyan">{english ? 'Catalog' : '目录'}</Tag>)}
      </header>

      <Tabs activeKey={tab} onChange={setTab} items={[
        { key: 'apps', label: english ? 'Application templates' : '应用模板' },
        { key: 'pipelines', label: english ? 'CI/CD templates' : 'CI/CD 流水线模板' },
      ]} />
      {tab === 'pipelines' ? <PipelineCatalog english={english} /> : <>
      <DataSourceNotice kind="live" />

      {templates.isPending ? (
        <div className="template-grid"><Card><Skeleton active /></Card><Card><Skeleton active /></Card></div>
      ) : templates.isError ? (
        <Card className="empty-card"><Empty description={templates.error.message}><Button onClick={() => void templates.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty></Card>
      ) : templates.data.length === 0 ? (
        <Card className="empty-card"><Empty image={<div className="empty-icon"><Library /></div>} description={english ? 'No templates are available.' : '当前没有可用模板。'} /></Card>
      ) : (
        <div className="template-grid">
          {templates.data.map((template) => {
            const runtime = template.preset.runtime_spec
            return (
              <button type="button" className="template-card" key={template.id} onClick={() => void navigate(`/templates/${template.id}`)}>
                <span className="template-card-mark"><Box /></span>
                <span className="template-card-heading"><small>{template.source === 'built_in' ? (english ? 'Community' : '社区内置') : (english ? 'Organization' : '组织模板')} · V{template.version}</small><strong>{templateText(template.name, locale)}</strong></span>
                <span className="template-card-description">{templateText(template.description, locale)}</span>
                <span className="template-card-facts">
                  <Fact icon={<Cpu />} value={`${runtime.resources.cpu_milli}m · ${formatBytes(runtime.resources.memory_bytes)}`} />
                  <Fact icon={<HeartPulse />} value={runtime.health_check ? (english ? 'Health check included' : '包含健康检查') : (english ? 'No health check' : '未配置健康检查')} />
                  <Fact icon={<LockKeyhole />} value={english ? 'No secrets included' : '不包含秘密'} />
                </span>
                <span className="template-card-footer"><code>{template.id}</code><ArrowRight /></span>
              </button>
            )
          })}
        </div>
      )}

      </>}
      <Modal width={680} title={english ? 'Create custom template' : '新增自定义模板'} open={open} footer={null} destroyOnHidden onCancel={() => { setOpen(false); create.reset(); form.resetFields() }}>
        <Form<TemplateForm> form={form} layout="vertical" initialValues={{ dockerfile_path: 'Dockerfile', context_path: '.', cpu_milli: 500, memory_mib: 512, port_name: 'http', container_port: 8080 }} onFinish={(values) => create.mutate(values)}>
          {create.error instanceof ApiError ? <Typography.Paragraph type="danger">{create.error.message}</Typography.Paragraph> : null}
          <Form.Item name="id" label={english ? 'Template ID' : '模板 ID'} rules={[{ required: true }, { pattern: /^[a-z][a-z0-9-]{1,79}$/, message: english ? 'Use lowercase letters, numbers and hyphens, beginning with a letter.' : '请使用小写字母、数字和连字符，并以字母开头。' }]}><Input autoFocus placeholder="go-http-service" /></Form.Item>
          <Space align="start" wrap className="template-form-row">
            <Form.Item name="name_zh" label={english ? 'Chinese name' : '中文名称'} rules={[{ required: true, max: 80 }]}><Input /></Form.Item>
            <Form.Item name="name_en" label="English name" rules={[{ required: true, max: 80 }]}><Input /></Form.Item>
          </Space>
          <Form.Item name="description_zh" label={english ? 'Chinese description' : '中文说明'} rules={[{ required: true, max: 240 }]}><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="description_en" label="English description" rules={[{ required: true, max: 240 }]}><Input.TextArea rows={2} /></Form.Item>
          <Space align="start" wrap className="template-form-row">
            <Form.Item name="context_path" label={english ? 'Build context' : '构建上下文'} rules={[{ required: true, max: 255 }]}><Input placeholder="." /></Form.Item>
            <Form.Item name="dockerfile_path" label="Dockerfile" rules={[{ required: true, max: 255 }]}><Input placeholder="Dockerfile" /></Form.Item>
          </Space>
          <Space align="start" wrap className="template-form-row">
            <Form.Item name="cpu_milli" label={english ? 'CPU (millicores)' : 'CPU（毫核）'} rules={[{ required: true }]}><InputNumber min={10} max={64000} /></Form.Item>
            <Form.Item name="memory_mib" label={english ? 'Memory (MiB)' : '内存（MiB）'} rules={[{ required: true }]}><InputNumber min={16} max={1048576} /></Form.Item>
            <Form.Item name="port_name" label={english ? 'Port name (optional)' : '端口名称（可选）'}><Input placeholder="http" /></Form.Item>
            <Form.Item name="container_port" label={english ? 'Container port' : '容器端口'}><InputNumber min={1} max={65535} /></Form.Item>
          </Space>
          <Form.Item name="environment_keys" label={english ? 'Required environment keys (comma separated)' : '所需环境变量键（逗号分隔）'} rules={[{ validator: (_, value?: string) => validateEnvironmentKeys(value, english) }]}><Input placeholder="PORT, DATABASE_URL" /></Form.Item>
          <Typography.Paragraph type="secondary">{english ? 'Templates are shared across the organization and never contain secrets. Existing applications do not change when a template is updated.' : '模板在组织内共享且不包含密钥。更新模板不会修改已有应用。'}</Typography.Paragraph>
          <Space className="modal-actions"><Button onClick={() => setOpen(false)}>{english ? 'Cancel' : '取消'}</Button><Button type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Create version 1' : '创建版本 1'}</Button></Space>
        </Form>
      </Modal>
    </div>
  )
}

function toCreateRequest(values: TemplateForm): CreateTemplateRequest {
  const ports = values.port_name?.trim() && values.container_port
    ? [{ name: values.port_name.trim(), container_port: values.container_port, protocol: 'tcp' as const }]
    : []
  return {
    id: values.id.trim(),
    name: { 'en-US': values.name_en.trim(), 'zh-CN': values.name_zh.trim() },
    description: { 'en-US': values.description_en.trim(), 'zh-CN': values.description_zh.trim() },
    preset: {
      dockerfile_path: values.dockerfile_path.trim(),
      context_path: values.context_path.trim(),
      runtime_spec: {
        ports,
        environment_keys: parseEnvironmentKeys(values.environment_keys),
        resources: { cpu_milli: values.cpu_milli, memory_bytes: values.memory_mib * 1024 * 1024 },
      },
    },
  }
}

function parseEnvironmentKeys(value?: string) {
  return [...new Set((value ?? '').split(',').map((item) => item.trim()).filter(Boolean))]
}

function validateEnvironmentKeys(value: string | undefined, english: boolean) {
  const keys = parseEnvironmentKeys(value)
  if (keys.length > 100 || keys.some((key) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key))) {
    return Promise.reject(new Error(english ? 'Use at most 100 valid environment variable names.' : '最多填写 100 个有效环境变量名。'))
  }
  return Promise.resolve()
}

function Fact({ icon, value }: { icon: ReactNode; value: string }) {
  return <span>{icon}<small>{value}</small></span>
}
