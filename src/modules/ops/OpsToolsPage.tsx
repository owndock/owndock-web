import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Descriptions, Drawer, Empty, Skeleton, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ArrowRight, BellRing, Boxes, Cable, Container, Globe2, Image, Network, RefreshCw, Route, ShieldCheck, TerminalSquare, Workflow } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { DataSourceNotice } from '../../shared/ui/DataSourceNotice'
import { enumLabel } from '../../shared/ui/enumLabel'
import { actorLabel } from '../governance/actorLabel'
import { usersQuery } from '../governance/queries'
import { managedHostsQuery } from '../hosts/queries'
import { useAuth } from '../identity/AuthContext'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import { runRouteDiagnostic } from './api'
import type { DiagnosticJob } from './api'
import { diagnosticJobQuery, diagnosticJobsQuery, diagnosticKeys } from './queries'
import { probeRuntimeTarget } from '../projects/api'
import { useProjectAccess } from '../projects/access'
import { applicationsQuery, artifactsQuery, environmentsQuery, projectKeys, routesQuery, targetsQuery } from '../projects/queries'

interface Capability {
  icon: ReactNode
  titleZh: string
  titleEn: string
  bodyZh: string
  bodyEn: string
  path?: string
  anchor?: 'target' | 'image' | 'diagnostic' | 'history'
}

const capabilities: Capability[] = [
  { icon: <Boxes />, titleZh: '主机资源', titleEn: 'Runtime inventory', bodyZh: '查看主机上的容器、镜像、网络和存储卷。', bodyEn: 'View containers, images, networks, and volumes on each host.', path: '/managed-hosts' },
  { icon: <Workflow />, titleZh: '构建与部署', titleEn: 'Builds and deployments', bodyZh: '创建、取消、重试或回滚已登记的交付任务。', bodyEn: 'Create, cancel, retry, or roll back registered delivery tasks.', path: '/cicd' },
  { icon: <TerminalSquare />, titleZh: '在线终端', titleEn: 'Terminal', bodyZh: '安全连接已登记的主机或容器。', bodyEn: 'Securely connect to a registered host or container.', path: '/terminal' },
  { icon: <Cable />, titleZh: '运行目标探测', titleEn: 'Runtime target probe', bodyZh: '检查运行目标能否正常连接。', bodyEn: 'Check whether a runtime target can be reached.', anchor: 'target' },
  { icon: <Image />, titleZh: '镜像检查', titleEn: 'Image inspection', bodyZh: '按镜像摘要查看漏洞、签名和构建记录。', bodyEn: 'Inspect vulnerabilities, signatures, and build evidence for an immutable digest.', anchor: 'image' },
  { icon: <Network />, titleZh: '网络诊断', titleEn: 'Network diagnostics', bodyZh: '检查应用地址的 DNS、TCP、TLS 和 HTTP。', bodyEn: 'Check DNS, TCP, TLS, and HTTP for an application address.', anchor: 'diagnostic' },
  { icon: <Route />, titleZh: '路由状态', titleEn: 'Route status', bodyZh: '查看应用地址和当前可用状态。', bodyEn: 'View application addresses and their current status.', path: '/monitoring' },
  { icon: <Globe2 />, titleZh: '诊断历史', titleEn: 'Diagnostic history', bodyZh: '查看最近 30 天的诊断结果。', bodyEn: 'View diagnostic results from the last 30 days.', anchor: 'history' },
  { icon: <Container />, titleZh: '容器检查', titleEn: 'Container inspection', bodyZh: '查看容器、部署、指标和日志。', bodyEn: 'View containers, deployments, metrics, and logs.', path: '/monitoring' },
  { icon: <BellRing />, titleZh: '告警处置', titleEn: 'Alert response', bodyZh: '确认、指派、静默或恢复告警事件。', bodyEn: 'Acknowledge, assign, silence, or resolve alert incidents.', path: '/alerts' },
]

export function OpsToolsPage() {
  const { user } = useAuth()
  const { message } = App.useApp()
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [projectId, setProjectId] = useState<string>()
  const [targetId, setTargetId] = useState<string>()
  const [artifactId, setArtifactId] = useState<string>()
  const [routeId, setRouteId] = useState<string>()
  const [selectedJobId, setSelectedJobId] = useState<string>()
  const access = useProjectAccess(projectId ?? '')
  const organizationUsers = useQuery({ ...usersQuery(), enabled: user?.role === 'owner' })
  const managedHosts = useQuery(managedHostsQuery())
  const applications = useQuery({ ...applicationsQuery(projectId ?? ''), enabled: Boolean(projectId) })
  const environments = useQuery({ ...environmentsQuery(projectId ?? ''), enabled: Boolean(projectId) })
  const artifacts = useQuery({ ...artifactsQuery(projectId ?? ''), enabled: Boolean(projectId) })
  const targets = useQuery({ ...targetsQuery(projectId ?? ''), enabled: Boolean(projectId) })
  const routes = useQuery({ ...routesQuery(projectId ?? ''), enabled: Boolean(projectId) })
  const jobs = useQuery({ ...diagnosticJobsQuery(projectId ?? '', routeId), enabled: Boolean(projectId) })
  const selectedJob = useQuery(diagnosticJobQuery(projectId ?? '', selectedJobId ?? ''))
  const evidenceLabels = useMemo<DiagnosticLabels>(() => ({
    applications: new Map((applications.data ?? []).map((item) => [item.id, item.name])),
    environments: new Map((environments.data ?? []).map((item) => [item.id, item.name])),
    targets: new Map((targets.data ?? []).map((item) => [item.id, item.name])),
    hosts: new Map((managedHosts.data ?? []).map((item) => [item.id, item.name])),
  }), [applications.data, environments.data, managedHosts.data, targets.data])
  const probe = useMutation({
    mutationFn: () => probeRuntimeTarget(projectId ?? '', targetId ?? ''),
    async onSuccess(target) {
      await queryClient.invalidateQueries({ queryKey: projectKeys.overview(target.project_id, 'targets') })
      void message.success(english ? `Probe completed: ${enumLabel(target.status, true)}` : `探测完成：${enumLabel(target.status, false)}`)
    },
  })
  const diagnostic = useMutation({
    mutationFn: () => runRouteDiagnostic(projectId ?? '', routeId ?? ''),
    async onSuccess(job) {
      await queryClient.invalidateQueries({ queryKey: diagnosticKeys.all(job.project_id) })
      setSelectedJobId(job.id)
      void message.success(english ? `Diagnostic completed: ${enumLabel(job.status, true)}` : `诊断完成：${enumLabel(job.status, false)}`)
    },
  })

  return (
    <div className="page-stack ops-tools-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">{english ? 'Safe operations' : '安全操作'}</p>
          <Typography.Title>{t('nav.opsTools')}</Typography.Title>
          <Typography.Paragraph type="secondary">{english ? 'Check DNS, ports, certificates and HTTP responses. Inspect images and review past results.' : '应用打不开时，检查域名解析、端口、证书和 HTTP 响应。也可以检查镜像并查看诊断历史。'}</Typography.Paragraph>
        </div>
        <Tag icon={<ShieldCheck size={13} />} color="cyan">{english ? 'Predefined checks only' : '仅支持预设检查'}</Tag>
      </header>

      <DataSourceNotice kind="live">{english ? 'Diagnostics use fixed targets, time limits, permissions, and audit records.' : '只能检查已授权的目标。每次诊断都有时间限制，并会记录操作日志。'}</DataSourceNotice>

      <Card id="ops-target" className="control-card" title={english ? 'Runtime target connectivity' : '运行目标连通性'}>
        <Space className="tool-controls" wrap align="start">
          <Select remote={{ kind: 'projects' }} value={projectId} onChange={(value) => { setProjectId(value); setTargetId(undefined); setArtifactId(undefined); setRouteId(undefined); setSelectedJobId(undefined); probe.reset(); diagnostic.reset() }} placeholder={english ? 'Project' : '项目'} style={{ width: 220, maxWidth: '100%' }}  />
          <Select remote={{ kind: 'targets', project: projectId }} value={targetId} onChange={(value) => { setTargetId(value); probe.reset() }} placeholder={english ? 'Runtime Target' : '运行目标'} style={{ width: 260, maxWidth: '100%' }} disabled={!projectId} loading={targets.isPending} options={(targets.data ?? []).map((target) => ({ value: target.id, label: `${target.name} · ${enumLabel(target.status, english)}` }))} />
          <Button type="primary" icon={<Cable size={15} />} disabled={!projectId || !targetId || !access.canMaintain || access.isPending} loading={probe.isPending} onClick={() => probe.mutate()} title={!access.canMaintain ? (english ? 'Maintainer permission required' : '需要维护者权限') : undefined}>{english ? 'Run bounded probe' : '执行受限探测'}</Button>
          {projectId && !access.isPending && !access.canMaintain ? <Tag>{english ? 'Maintainer required' : '需要维护者权限'}</Tag> : null}
        </Space>
        {probe.data ? <Alert className="ops-probe-result" showIcon type={probe.data.status === 'ready' ? 'success' : 'warning'} title={english ? `Target status: ${enumLabel(probe.data.status, true)}` : `运行目标状态：${enumLabel(probe.data.status, false)}`} description={probe.data.last_probed_at ? formatAppDateTime(probe.data.last_probed_at) : undefined} /> : null}
        {probe.isError ? <Alert className="ops-probe-result" showIcon type="error" title={probe.error.message} /> : null}
      </Card>

      <Card id="ops-image" className="control-card" title={english ? 'Image inspection' : '镜像检查'}>
        <Space className="tool-controls" wrap align="start">
          <Select
            remote={{ kind: 'artifacts', project: projectId }}
            value={artifactId}
            onChange={setArtifactId}
            placeholder={english ? 'Immutable image Artifact' : '不可变镜像制品'}
            style={{ width: 420, maxWidth: '100%' }}
            disabled={!projectId}
            loading={artifacts.isPending}
            options={(artifacts.data ?? []).map((artifact) => ({
              value: artifact.id,
              label: `${artifact.image_repository}@${shortDigest(artifact.image_digest)}`,
            }))}
          />
          <Button type="primary" icon={<Image size={15} />} disabled={!projectId || !artifactId} onClick={() => void navigate(`/projects/${projectId}/artifacts/${artifactId}`)}>
            {english ? 'Inspect evidence' : '检查镜像证据'}
          </Button>
          {projectId && !artifacts.isPending && (artifacts.data ?? []).length === 0 ? <Button onClick={() => void navigate(`/projects/${projectId}/artifacts`)}>{english ? 'Register an image' : '登记镜像'}</Button> : null}
        </Space>
        <Typography.Paragraph type="secondary" style={{ margin: '12px 0 0' }}>
          {english ? 'The detail view is bound to an immutable digest and exposes SBOM, vulnerability, signature, provenance, and rescan actions permitted for your role.' : '详情固定到不可变摘要，并按你的权限展示 SBOM、漏洞、签名、来源证据和重新扫描操作。'}
        </Typography.Paragraph>
      </Card>

      <Card id="ops-diagnostic" className="control-card" title={english ? 'Application route diagnostics' : '应用路由诊断'}>
        <Space className="tool-controls" wrap align="start">
          <Select remote={{ kind: 'routes', project: projectId }} value={routeId} onChange={(value) => { setRouteId(value); diagnostic.reset() }} placeholder={english ? 'Application Route' : '应用路由'} style={{ width: 320, maxWidth: '100%' }} disabled={!projectId} loading={routes.isPending} options={(routes.data ?? []).map((route) => ({ value: route.id, label: `${route.hostname} · ${enumLabel(route.status, english)}` }))} />
          <Button type="primary" icon={<Network size={15} />} disabled={!projectId || !routeId || !access.canDevelop || access.isPending} loading={diagnostic.isPending} onClick={() => diagnostic.mutate()} title={!access.canDevelop ? (english ? 'Developer permission required' : '需要开发者权限') : undefined}>{english ? 'Run DNS → HTTP diagnostic' : '执行 DNS → HTTP 诊断'}</Button>
          {projectId && !access.isPending && !access.canDevelop ? <Tag>{english ? 'Developer required' : '需要开发者权限'}</Tag> : null}
        </Space>
        {diagnostic.data ? <DiagnosticEvidence job={diagnostic.data} english={english} labels={evidenceLabels} compact /> : null}
        {diagnostic.isError ? <Alert className="ops-probe-result" showIcon type="error" title={diagnostic.error.message} /> : null}
      </Card>

      <Card id="ops-history" className="control-card" title={english ? 'Recent diagnostic history' : '最近诊断历史'} extra={<Button icon={<RefreshCw size={14} />} disabled={!projectId} loading={jobs.isFetching} onClick={() => void jobs.refetch()}>{english ? 'Refresh' : '刷新'}</Button>}>
        <Table size="small" scroll={{ x: 600 }} loading={jobs.isPending} rowKey="id" dataSource={jobs.data ?? []} pagination={{ pageSize: 8 }} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={projectId ? (english ? 'No diagnostic jobs' : '暂无诊断任务') : (english ? 'Select a Project' : '请选择项目')} /> }} columns={[
          { title: english ? 'Route' : '路由', dataIndex: 'hostname' },
          { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: DiagnosticJob['status']) => <DiagnosticStatus status={value} english={english} /> },
          { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: formatAppDateTime },
          { title: '', width: 120, render: (_, job) => <Button type="link" onClick={() => setSelectedJobId(job.id)}>{english ? 'View evidence' : '查看证据'}</Button> },
        ]} />
      </Card>

      {[true, false].map(local => <section key={String(local)}>
        <Typography.Title level={3}>{local ? (english ? 'Diagnostic shortcuts' : '诊断快捷入口') : (english ? 'Related resources' : '关联资源')}</Typography.Title>
        <div className="ops-tools-grid">
        {capabilities.filter(item => Boolean(item.anchor) === local).map((capability) => {
          return <Card key={capability.titleEn} className="ops-tool-card">
            <div className="ops-tool-heading"><span className="ops-tool-icon" aria-hidden="true">{capability.icon}</span></div>
            <Typography.Title level={4}>{english ? capability.titleEn : capability.titleZh}</Typography.Title>
            <Typography.Paragraph type="secondary">{english ? capability.bodyEn : capability.bodyZh}</Typography.Paragraph>
            {capability.path ? <Button type="link" onClick={() => void navigate(capability.path!)}>{english ? 'Open resource' : '打开资源'}<ArrowRight size={14} /></Button> : capability.anchor ? <Button type="link" onClick={() => document.getElementById(`ops-${capability.anchor}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{english ? 'Open tool' : '打开工具'}<ArrowRight size={14} /></Button> : null}
          </Card>
        })}
        </div>
      </section>)}

      <Drawer size={640} open={Boolean(selectedJobId)} onClose={() => setSelectedJobId(undefined)} title={english ? 'Diagnostic evidence' : '诊断证据'} extra={<Button icon={<RefreshCw size={14} />} loading={selectedJob.isFetching} onClick={() => void selectedJob.refetch()}>{english ? 'Refresh' : '刷新'}</Button>}>
        {selectedJob.isPending ? <Skeleton active /> : selectedJob.isError ? <Alert showIcon type="error" title={selectedJob.error.message} /> : selectedJob.data ? <DiagnosticEvidence job={selectedJob.data} english={english} labels={evidenceLabels} actorName={actorLabel(selectedJob.data.created_by, organizationUsers.data, user, english)} /> : null}
      </Drawer>
    </div>
  )
}

interface DiagnosticLabels {
  applications: Map<string, string>
  environments: Map<string, string>
  targets: Map<string, string>
  hosts: Map<string, string>
}

function DiagnosticEvidence({ job, english, labels, compact = false, actorName }: { job: DiagnosticJob; english: boolean; labels: DiagnosticLabels; compact?: boolean; actorName?: string }) {
  return <div className="ops-diagnostic-evidence">
    <Alert className="ops-probe-result" showIcon type={job.status === 'succeeded' ? 'success' : job.status === 'failed' ? 'error' : 'info'} title={<Space>{job.hostname}:{job.port}<DiagnosticStatus status={job.status} english={english} /></Space>} description={job.resolved_addresses.join(', ') || job.failure_code || (english ? 'No resolved address evidence' : '暂无解析地址证据')} />
    {!compact ? <Descriptions bordered size="small" column={1} items={[
      { key: 'job', label: english ? 'Job' : '任务', children: <Typography.Text code>{job.id}</Typography.Text> },
      { key: 'route', label: english ? 'Route' : '路由', children: job.hostname },
      { key: 'application', label: english ? 'Application / Environment' : '应用 / 环境', children: `${readableResource(labels.applications, job.application_id, english, 'application')} · ${readableResource(labels.environments, job.environment_id, english, 'environment')}` },
      { key: 'runtime', label: english ? 'Runtime Target / Host' : '运行目标 / 主机', children: `${readableResource(labels.targets, job.runtime_target_id, english, 'target')} · ${readableResource(labels.hosts, job.managed_host_id, english, 'host')}` },
      { key: 'transport', label: english ? 'Transport' : '传输', children: job.use_tls ? 'TLS' : 'TCP / HTTP' },
      { key: 'created', label: english ? 'Created / Completed' : '创建 / 完成', children: `${formatAppDateTime(job.created_at)} · ${job.completed_at ? formatAppDateTime(job.completed_at) : '—'}` },
      { key: 'actor', label: english ? 'Requested by' : '发起人', children: actorName ?? (english ? 'Unavailable user' : '用户不可用') },
    ]} /> : null}
    <Table size="small" pagination={false} rowKey="name" dataSource={job.steps} columns={[
      { title: english ? 'Stage' : '阶段', dataIndex: 'name', render: (value: string) => value.toUpperCase() },
      { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => <Tag color={value === 'succeeded' ? 'success' : value === 'failed' ? 'error' : 'default'}>{diagnosticStepStatus(value, english)}</Tag> },
      { title: english ? 'Duration' : '耗时', dataIndex: 'duration_milliseconds', render: (value: number) => `${value} ms` },
      { title: english ? 'Evidence' : '证据', render: (_, step) => step.error_code ?? step.tls_version ?? step.http_status ?? '—' },
      { title: english ? 'Certificate expiry' : '证书到期', dataIndex: 'certificate_not_after', render: (value?: string) => value ? formatAppDateTime(value) : '—' },
    ]} />
  </div>
}

function readableResource(names: Map<string, string>, id: string, english: boolean, kind: 'application' | 'environment' | 'target' | 'host') {
  const name = names.get(id)
  if (name) return name
  const fallback = {
    application: english ? 'Unavailable application' : '应用不可用',
    environment: english ? 'Unavailable environment' : '环境不可用',
    target: english ? 'Unavailable target' : '运行目标不可用',
    host: english ? 'Unavailable host' : '主机不可用',
  }
  return fallback[kind]
}

function DiagnosticStatus({ status, english }: { status: DiagnosticJob['status']; english: boolean }) {
  const labels: Record<DiagnosticJob['status'], [string, string]> = { running: ['Running', '执行中'], succeeded: ['Succeeded', '成功'], failed: ['Failed', '失败'] }
  return <Tag color={status === 'succeeded' ? 'success' : status === 'failed' ? 'error' : 'processing'}>{labels[status][english ? 0 : 1]}</Tag>
}

function diagnosticStepStatus(status: string, english: boolean) {
  const labels: Record<string, [string, string]> = { succeeded: ['Succeeded', '成功'], failed: ['Failed', '失败'], skipped: ['Skipped', '已跳过'] }
  return labels[status]?.[english ? 0 : 1] ?? status
}

function shortDigest(value: string) {
  const digest = value.includes('@') ? value.slice(value.lastIndexOf('@') + 1) : value
  return digest.length > 23 ? `${digest.slice(0, 23)}…` : digest
}
