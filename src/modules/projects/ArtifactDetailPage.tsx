import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Descriptions, Drawer, Empty, Form, Modal, Space, Table, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { ArrowLeft, Download, RefreshCw, Rocket, ScanSearch, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { createReleaseFromArtifact, downloadArtifactEvidence, scheduleArtifactSignatureVerification, scheduleArtifactVulnerabilityScan } from './api'
import type { ArtifactEvidence, EvidenceVerification } from './api'
import { artifactEvidenceDetailQuery, artifactEvidenceQuery, artifactQuery, artifactVerificationsQuery, vulnerabilityObservationQuery } from './queries'
import { useProjectAccess } from './access'
import { formatAppDateTime } from '../../shared/lib/dateTime'
import { enumLabel } from '../../shared/ui/enumLabel'
import { signatureTrustPoliciesQuery } from '../security/queries'

export function ArtifactDetailPage() {
  const { projectId, artifactId } = useParams()
  const navigate = useNavigate()
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const enabled = Boolean(projectId && artifactId)
  const [search, setSearch] = useSearchParams()
  const selectedEvidenceId = search.get('evidence_id') ?? ''
  const artifact = useQuery({ ...artifactQuery(projectId ?? '', artifactId ?? ''), enabled })
  const evidence = useQuery({ ...artifactEvidenceQuery(projectId ?? '', artifactId ?? ''), enabled })
  const selectedEvidence = useQuery(artifactEvidenceDetailQuery(projectId ?? '', artifactId ?? '', selectedEvidenceId))
  const verifications = useQuery({ ...artifactVerificationsQuery(projectId ?? '', artifactId ?? ''), enabled })
  const vulnerability = useQuery({ ...vulnerabilityObservationQuery(projectId ?? '', artifactId ?? ''), enabled })
  const trustPolicies = useQuery({ ...signatureTrustPoliciesQuery(projectId ?? ''), enabled })
  const access = useProjectAccess(projectId ?? '')
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [verifyForm] = Form.useForm<{ policy_id: string }>()
  const release = useMutation({ mutationFn: () => createReleaseFromArtifact(projectId ?? '', artifactId ?? ''), async onSuccess(result) { await queryClient.invalidateQueries({ queryKey: ['artifact', projectId, artifactId] }); await queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'artifacts'] }); void message.success(english ? `Immutable Release created: ${result.release_id ?? 'ready'}` : `不可变 Release 已创建：${result.release_id ?? '就绪'}`) }, onError(error) { void message.error(error.message) } })
  const scan = useMutation({ mutationFn: () => scheduleArtifactVulnerabilityScan(projectId ?? '', artifactId ?? ''), onSuccess(result) { void message.success(result.scheduled ? (english ? `Vulnerability scan queued: ${result.job_id}` : `漏洞扫描已排队：${result.job_id}`) : (english ? `Existing scan attempt: ${result.job_id}` : `已存在扫描任务：${result.job_id}`)) }, onError(error) { void message.error(error.message) } })
  const verify = useMutation({ mutationFn: (policyId: string) => scheduleArtifactSignatureVerification(projectId ?? '', artifactId ?? '', policyId), onSuccess(result) { setVerifyOpen(false); verifyForm.resetFields(); void message.success(result.scheduled ? (english ? `Signature verification queued: ${result.job_id}` : `签名验证已排队：${result.job_id}`) : (english ? `Existing verification attempt: ${result.job_id}` : `已存在验证任务：${result.job_id}`)) }, onError(error) { void message.error(error.message) } })
  if (!projectId || !artifactId) return <Navigate to="/projects" replace />
  const setSelectedEvidence = (evidenceId?: string) => { const next = new URLSearchParams(search); if (evidenceId) next.set('evidence_id', evidenceId); else next.delete('evidence_id'); setSearch(next) }
  const download = async (item: ArtifactEvidence) => { try { const output = await downloadArtifactEvidence(projectId, artifactId, item); const url = URL.createObjectURL(output.blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = output.filename; anchor.click(); URL.revokeObjectURL(url) } catch (error) { void message.error(error instanceof Error ? error.message : (english ? 'Download failed' : '下载失败')) } }
  const askCreateRelease = () => modal.confirm({ title: english ? 'Create an immutable Release from this Artifact?' : '从此制品创建不可变 Release？', content: english ? 'The Artifact digest, platform, Registry binding and saved runtime specification will be reused. Retrying is idempotent.' : '将复用制品摘要、平台、Registry 绑定与已保存的运行时规格；重复请求是幂等的。', okText: english ? 'Create Release' : '创建 Release', onOk: () => release.mutateAsync() })
  const enabledTrustPolicies = (trustPolicies.data ?? []).filter((item) => item.enabled)
  return <div className="page-stack artifact-detail"><header className="page-heading"><div><Button type="link" icon={<ArrowLeft size={15} />} onClick={() => void navigate(`/projects/${projectId}/artifacts`)}>{english ? 'Artifacts' : '制品'}</Button><p className="page-kicker">{english ? 'Supply chain · Live API' : '供应链 · 实时 API'}</p><Typography.Title>{english ? 'Artifact evidence' : '制品证据'}</Typography.Title><Typography.Paragraph type="secondary">{english ? 'View image details, vulnerabilities, and verification results.' : '查看镜像信息、漏洞和验证结果。'}</Typography.Paragraph></div><Space wrap><Button icon={<RefreshCw size={15} />} onClick={() => void Promise.all([artifact.refetch(), evidence.refetch(), verifications.refetch(), vulnerability.refetch()])}>{english ? 'Refresh' : '刷新'}</Button>{access.canDevelop && <Button icon={<ScanSearch size={15} />} loading={scan.isPending} onClick={() => modal.confirm({ title: english ? 'Schedule a new vulnerability scan?' : '安排一次新的漏洞扫描？', content: english ? 'This image will be scanned again.' : '将重新扫描此镜像。', onOk: () => scan.mutateAsync() })}>{english ? 'Rescan' : '重新扫描'}</Button>}{access.canDevelop && <Button icon={<ShieldCheck size={15} />} disabled={enabledTrustPolicies.length === 0} onClick={() => setVerifyOpen(true)}>{english ? 'Verify signature' : '验证签名'}</Button>}{access.canMaintain && artifact.data?.release_status !== 'release_created' && <Button type="primary" icon={<Rocket size={15} />} loading={release.isPending} onClick={askCreateRelease}>{english ? 'Create Release' : '创建 Release'}</Button>}{artifact.data?.release_id && <Button onClick={() => void navigate(`/projects/${projectId}/releases`)}>{english ? 'View Releases' : '查看 Releases'}</Button>}</Space></header>
    {artifact.isError ? <Card><Empty description={artifact.error.message} /></Card> : artifact.data && <Card><Descriptions column={{ xs: 1, md: 2 }} items={[
      { key: 'digest', label: english ? 'Image digest' : '镜像摘要', children: <Typography.Text code copyable>{artifact.data.image_digest}</Typography.Text> }, { key: 'repository', label: english ? 'Repository' : '镜像仓库', children: artifact.data.image_repository }, { key: 'origin', label: english ? 'Origin' : '来源', children: <Tag>{enumLabel(artifact.data.origin, english)}</Tag> }, { key: 'producer', label: english ? 'Producer' : '生产者', children: `${artifact.data.producer} · ${enumLabel(artifact.data.producer_verification, english)}` }, { key: 'platform', label: english ? 'Platform' : '平台', children: artifact.data.target_platform }, { key: 'release', label: 'Release', children: <Tag>{enumLabel(artifact.data.release_status, english)}</Tag> },
    ]} /></Card>}
    {vulnerability.data && <Card title={english ? 'Vulnerability observation' : '漏洞情况'}><Space wrap><Tag color={vulnerability.data.highest_severity === 'critical' ? 'red' : vulnerability.data.highest_severity === 'high' ? 'orange' : 'blue'}>{enumLabel(vulnerability.data.highest_severity, english)}</Tag><span>{vulnerability.data.counts.total} {english ? 'findings' : '个发现'}</span><span>{vulnerability.data.counts.fixable} {english ? 'fixable' : '可修复'}</span>{vulnerability.data.stale && <Tag color="warning">{english ? 'stale' : '已过期'}</Tag>}<Typography.Text type="secondary">{english ? 'scanned' : '扫描于'} {formatAppDateTime(vulnerability.data.scanned_at)}</Typography.Text></Space></Card>}
    <Card title={english ? 'Evidence index' : '证据索引'}><Table<ArtifactEvidence> rowKey="id" loading={evidence.isPending} dataSource={evidence.data ?? []} pagination={false} locale={{ emptyText: evidence.isError ? evidence.error.message : (english ? 'No evidence' : '暂无证据') }} columns={[
      { title: english ? 'Kind' : '类型', dataIndex: 'kind', render: (value: string, item) => <Button type="link" onClick={() => setSelectedEvidence(item.id)}><Tag>{enumLabel(value, english)}</Tag></Button> }, { title: english ? 'Verification' : '验证状态', dataIndex: 'verification_status', render: (value: string) => <Tag color={value === 'verified' ? 'success' : value === 'rejected' ? 'error' : 'default'}>{enumLabel(value, english)}</Tag> }, { title: english ? 'Producer' : '生产者', dataIndex: 'producer' }, { title: english ? 'Descriptor' : '描述符', dataIndex: 'descriptor_digest', ellipsis: true, render: (value: string) => <Typography.Text code>{value}</Typography.Text> }, { title: english ? 'Created' : '创建时间', dataIndex: 'created_at', render: formatAppDateTime }, { title: '', render: (_, item) => <Button icon={<Download size={14} />} onClick={() => void download(item)}>{english ? 'Verified download' : '验证下载'}</Button> },
    ]} /></Card>
    <Drawer title={english ? 'Evidence metadata' : '证据元数据'} open={Boolean(selectedEvidenceId)} size={560} destroyOnHidden onClose={() => setSelectedEvidence()}>
      {selectedEvidence.isError ? <Alert type="error" showIcon title={selectedEvidence.error.message} /> : selectedEvidence.data ? <><Descriptions column={1} items={[
        { key: 'id', label: 'ID', children: <Typography.Text code copyable>{selectedEvidence.data.id}</Typography.Text> },
        { key: 'kind', label: english ? 'Kind' : '类型', children: <Tag>{enumLabel(selectedEvidence.data.kind, english)}</Tag> },
        { key: 'subject', label: english ? 'Subject digest' : '主体摘要', children: <Typography.Text code copyable>{selectedEvidence.data.subject_digest}</Typography.Text> },
        { key: 'descriptor', label: english ? 'Descriptor digest' : '描述符摘要', children: <Typography.Text code copyable>{selectedEvidence.data.descriptor_digest}</Typography.Text> },
        { key: 'media', label: 'Media type', children: selectedEvidence.data.media_type },
        { key: 'format', label: english ? 'Format version' : '格式版本', children: selectedEvidence.data.format_version },
        { key: 'producer', label: english ? 'Producer' : '生产者', children: selectedEvidence.data.producer },
        { key: 'verification', label: english ? 'Verification' : '验证状态', children: <Tag color={selectedEvidence.data.verification_status === 'verified' ? 'success' : selectedEvidence.data.verification_status === 'rejected' ? 'error' : 'default'}>{enumLabel(selectedEvidence.data.verification_status, english)}</Tag> },
        { key: 'created', label: english ? 'Created' : '创建时间', children: formatAppDateTime(selectedEvidence.data.created_at) },
      ]} /><Button icon={<Download size={14} />} onClick={() => void download(selectedEvidence.data)}>{english ? 'Verified download' : '验证下载'}</Button></> : <Typography.Text type="secondary">{english ? 'Loading evidence…' : '正在加载证据…'}</Typography.Text>}
    </Drawer>
    <Card title={english ? 'Signature verifications' : '签名验证'}><Table<EvidenceVerification> rowKey="id" loading={verifications.isPending} dataSource={verifications.data ?? []} pagination={false} locale={{ emptyText: verifications.isError ? verifications.error.message : (english ? 'No verification records' : '暂无验证记录') }} columns={[
      { title: english ? 'Status' : '状态', dataIndex: 'status', render: (value: string) => <Tag color={value === 'verified' ? 'success' : 'error'}>{enumLabel(value, english)}</Tag> }, { title: english ? 'Signer' : '签名者', dataIndex: 'signer_identity', ellipsis: true }, { title: english ? 'Policy' : '策略', dataIndex: 'trust_policy_id', render: (value: string) => <Typography.Text code>{value}</Typography.Text> }, { title: english ? 'Verified' : '验证时间', dataIndex: 'verified_at', render: formatAppDateTime },
    ]} /></Card>
    <Modal open={verifyOpen} title={english ? 'Verify Artifact signature' : '验证制品签名'} footer={null} destroyOnHidden onCancel={() => { setVerifyOpen(false); verify.reset(); verifyForm.resetFields() }}><Typography.Paragraph type="secondary">{english ? 'The job freezes the selected enabled trust-policy version and verifies this exact immutable digest.' : '任务会冻结所选启用信任策略的当前版本，并验证此精确不可变摘要。'}</Typography.Paragraph><Form form={verifyForm} layout="vertical" onFinish={(values) => verify.mutate(values.policy_id)}><Form.Item name="policy_id" label={english ? 'Trust policy' : '信任策略'} rules={[{ required: true }]}><Select remote={{ kind: 'trust', project: projectId }} eligibility="enabled" options={enabledTrustPolicies.map((item) => ({ value: item.id, label: `${item.name} · v${item.version}` }))} /></Form.Item><Button block type="primary" htmlType="submit" loading={verify.isPending}>{english ? 'Queue verification' : '安排验证'}</Button></Form></Modal>
  </div>
}
