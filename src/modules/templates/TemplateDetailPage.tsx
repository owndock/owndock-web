import { PanelTitle } from '../../shared/ui/PanelTitle'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, Descriptions, Empty, Skeleton, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ArrowLeft, Box, CheckCircle2, CircleSlash2, Cpu, FileCode2, HeartPulse, KeyRound, Network, Rocket, ShieldCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams } from 'react-router-dom'

import type { AppLocale } from '../../shared/config/i18n'
import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { formatBytes, templateText } from './format'
import { projectChoicesQuery } from '../projects/queries'
import { useProjectAccess } from '../projects/access'
import { templateQuery } from './queries'

export function TemplateDetailPage() {
  const { templateId = '' } = useParams()
  const { i18n } = useTranslation()
  const locale: AppLocale = i18n.resolvedLanguage === 'en-US' ? 'en-US' : 'zh-CN'
  const english = locale === 'en-US'
  const navigate = useNavigate()
  const projects = useQuery(projectChoicesQuery())
  const [project, selectProject] = useState('')
  const access = useProjectAccess(project)
  const template = useQuery(templateQuery(templateId))

  if (!templateId) return <Navigate to="/templates" replace />

  return (
    <div className="page-stack template-detail-page">
      <Button className="host-back" type="text" icon={<ArrowLeft size={15} />} onClick={() => void navigate('/templates')}>{english ? 'Back to template management' : '返回模板管理'}</Button>
      <DataSourceNotice kind="live" compact />

      {template.isPending ? <Card><Skeleton active /></Card> : template.isError ? (
        <Card className="empty-card"><Empty description={template.error.message}><Button onClick={() => void template.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty></Card>
      ) : (
        <>
          <section className="template-detail-hero">
            <span className="template-detail-icon"><Box /></span>
            <div>
              <p className="page-kicker">{template.data.source === 'built_in' ? (english ? 'OwnDock community' : 'OwnDock 社区内置') : (english ? 'Organization template' : '组织模板')} · {english ? 'Immutable' : '不可变'} V{template.data.version}</p>
              <Typography.Title>{templateText(template.data.name, locale)}</Typography.Title>
              <Typography.Paragraph>{templateText(template.data.description, locale)}</Typography.Paragraph>
              <div><Tag color={template.data.source === 'built_in' ? 'success' : 'blue'}>{template.data.source === 'built_in' ? (english ? 'Built-in' : '内置') : (english ? 'Custom' : '自定义')}</Tag><Tag>v{template.data.version}</Tag><Typography.Text code>{template.data.id}</Typography.Text></div>
            </div>
            <Select aria-label={english ? "Select a project" : "选择项目"} remote={{ kind: 'projects' }} style={{ minWidth: 180 }}
              placeholder={english ? 'Select a project' : '选择项目'} value={project || null}
              loading={projects.isPending} onChange={(id: string) => selectProject(id)}
              options={(projects.data ?? []).map(({ id, name }) => ({ value: id, label: name }))} />
            {projects.isError && <Button onClick={() => void projects.refetch()}>{english ? 'Reload projects' : '重新加载项目'}</Button>}
            {projects.data?.length === 0 && <Button onClick={() => void navigate('/projects')}>{english ? 'Create project' : '创建项目'}</Button>}
            {project && !access.isPending && !access.canDevelop && <Tag>{english ? 'Developer access required' : '需要开发者权限'}</Tag>}
            <Button type="primary" disabled={!project || !access.canDevelop} icon={<Rocket size={15} />}
              onClick={() => void navigate(`/projects/${encodeURIComponent(project)}/applications?template_id=${encodeURIComponent(templateId)}`)}>{english ? 'Use in a project' : '在项目中使用'}</Button>
          </section>

          <div className="template-detail-grid">
            <div className="template-main-column">
              <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Build defaults' : '构建默认值'} title={english ? 'Source and build' : '源码与构建默认值'} />}>
                <Descriptions column={{ xs: 1, md: 2 }} colon={false} items={[
                  { key: 'dockerfile', label: 'Dockerfile', children: <Typography.Text code>{template.data.preset.dockerfile_path}</Typography.Text> },
                  { key: 'context', label: english ? 'Build context' : '构建上下文', children: <Typography.Text code>{template.data.preset.context_path}</Typography.Text> },
                  { key: 'source', label: english ? 'Source' : '来源', children: template.data.source === 'built_in' ? (english ? 'OwnDock Community' : 'OwnDock 社区内置') : (english ? 'This Organization' : '当前组织') },
                  { key: 'lifecycle', label: english ? 'Lifecycle' : '生命周期', children: template.data.source === 'built_in' ? (english ? 'Immutable built-in' : '不可变内置模板') : (english ? 'Versioned custom template' : '版本化自定义模板') },
                ]} />
              </Card>

              <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Runtime defaults' : '运行默认值'} title={english ? 'Runtime specification' : '运行规格'} />}>
                <div className="template-runtime-grid">
                  <RuntimeFact icon={<Cpu />} label="CPU" value={`${template.data.preset.runtime_spec.resources.cpu_milli}m`} />
                  <RuntimeFact icon={<FileCode2 />} label={english ? 'Memory' : '内存'} value={formatBytes(template.data.preset.runtime_spec.resources.memory_bytes)} />
                  <RuntimeFact icon={<Network />} label={english ? 'Ports' : '端口'} value={String(template.data.preset.runtime_spec.ports.length)} />
                  <RuntimeFact icon={<KeyRound />} label={english ? 'Required variables' : '所需变量'} value={String(template.data.preset.runtime_spec.environment_keys.length)} />
                </div>

                <Descriptions className="template-spec-list" column={1} colon={false} items={[
                  { key: 'ports', label: english ? 'Declared ports' : '声明端口', children: template.data.preset.runtime_spec.ports.length ? template.data.preset.runtime_spec.ports.map((port) => <Tag key={`${port.name}-${port.container_port}`}>{port.name} · {port.container_port}/{port.protocol}</Tag>) : <Typography.Text type="secondary">{english ? 'None' : '无'}</Typography.Text> },
                  { key: 'env', label: english ? 'Environment keys' : '环境变量键', children: template.data.preset.runtime_spec.environment_keys.length ? template.data.preset.runtime_spec.environment_keys.map((key) => <Tag key={key}>{key}</Tag>) : <Typography.Text type="secondary">{english ? 'None' : '无'}</Typography.Text> },
                  { key: 'health', label: english ? 'Health check' : '健康检查', children: template.data.preset.runtime_spec.health_check ? <HealthCheck template={template.data.preset.runtime_spec.health_check} english={english} /> : <Typography.Text type="secondary">{english ? 'Not included' : '未包含'}</Typography.Text> },
                ]} />
              </Card>
            </div>

            <aside className="template-side-column">
              <Card className="control-card" title={<PanelTitle eyebrow={english ? 'Snapshot model' : '快照方式'} title={english ? 'What happens when used' : '使用模板时会发生什么'} />}>
                <div className="template-check-list">
                  <span><CheckCircle2 /><strong>{english ? 'Copied into the Application' : '复制到 Application'}</strong><small>{english ? 'The selected version becomes a detached snapshot.' : '所选版本成为与目录脱钩的快照。'}</small></span>
                  <span><ShieldCheck /><strong>{english ? 'Validated again on write' : '写入时再次校验'}</strong><small>{english ? 'Defaults do not bypass API validation or policy.' : '默认值不会绕过 API 校验或策略。'}</small></span>
                  <span><CircleSlash2 /><strong>{english ? 'No automatic updates' : '不会自动更新'}</strong><small>{english ? 'Later catalog versions do not change existing Applications.' : '目录后续版本不会修改现有 Application。'}</small></span>
                </div>
              </Card>
              <Card className="control-card template-exclusions" title={<PanelTitle eyebrow={english ? 'Security boundary' : '安全边界'} title={english ? 'Deliberately not included' : '明确不包含'} />}>
                <Tag>{english ? 'Credentials' : '凭据'}</Tag><Tag>{english ? 'Secret values' : '敏感值'}</Tag><Tag>{english ? 'Runtime targets' : '运行目标'}</Tag><Tag>{english ? 'Environment bindings' : '环境绑定'}</Tag><Tag>{english ? 'Arbitrary scripts' : '任意脚本'}</Tag>
              </Card>
            </aside>
          </div>
        </>
      )}
    </div>
  )
}


function RuntimeFact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div><span>{icon}</span><small>{label}</small><strong>{value}</strong></div>
}

function HealthCheck({ template, english }: { template: { command: string[]; interval_seconds: number; timeout_seconds: number; retries: number; start_period_seconds: number }; english: boolean }) {
  return <span className="template-health"><HeartPulse /><span><Typography.Text code>{template.command.join(' ')}</Typography.Text><small>{english ? `Every ${template.interval_seconds}s · timeout ${template.timeout_seconds}s · ${template.retries} retries` : `每 ${template.interval_seconds} 秒 · 超时 ${template.timeout_seconds} 秒 · 重试 ${template.retries} 次`}</small></span></span>
}
