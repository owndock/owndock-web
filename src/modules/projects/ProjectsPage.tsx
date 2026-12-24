import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, Empty, Form, Input, Modal, Skeleton, Space, Typography } from 'antd'
import { ArrowRight, FolderKanban, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { ApiError } from '../../shared/api/errors'
import { useAuth } from '../identity/AuthContext'
import { createProject } from './api'
import { matchesProject } from './projectSearch'
import { projectKeys, projectsQuery } from './queries'

export function ProjectsPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const locale = english ? 'en-US' : 'zh-CN'
  const { user } = useAuth()
  const navigate = useNavigate()
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ name: string }>()
  // A workspace member may have been granted or removed since the sidebar loaded.
  const projects = useQuery({ ...projectsQuery(), refetchOnMount: "always" })
  const create = useMutation({
    mutationFn: createProject,
    async onSuccess(project) {
      await queryClient.invalidateQueries({ queryKey: projectKeys.all })
      setOpen(false)
      form.resetFields()
      void message.success(english ? 'Project created' : '项目已创建')
      void navigate(`/projects/${project.id}`)
    },
  })

  const [search, setSearch] = useState('')
  const visible = (projects.data ?? []).filter(project => matchesProject(search, project.name, project.id))
  const searchLabel = english ? 'Search by project name or ID' : '搜索项目名称或 ID'
  const canCreate = user?.role === 'owner'

  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="page-kicker">{english ? 'Workspaces' : '工作空间'}</p>
          <Typography.Title>{english ? 'Projects' : '项目'}</Typography.Title>
          <Typography.Paragraph type="secondary">
            {english ? 'Organize applications, environments, runtime targets, and deployments.' : '集中管理应用、环境、运行目标和部署。'}
          </Typography.Paragraph>
        </div>
        {canCreate ? <Button type="primary" icon={<Plus size={16} />} onClick={() => setOpen(true)}>{english ? 'Create project' : '创建项目'}</Button> : null}
      </header>

      {projects.isSuccess && projects.data.length > 0 && (
        <div className="project-search">
          <Input allowClear prefix={<Search size={16} />} aria-label={searchLabel} placeholder={searchLabel}
            value={search} onChange={event => setSearch(event.target.value)} />
          <Typography.Text type="secondary" role="status">
            {english ? `${visible.length} of ${projects.data.length} projects` : `显示 ${visible.length} / ${projects.data.length} 个项目`}
          </Typography.Text>
        </div>
      )}

      {projects.isPending ? (
        <div className="project-grid"><Card><Skeleton active /></Card><Card><Skeleton active /></Card></div>
      ) : projects.isError ? (
        <Card><Empty description={projects.error.message}><Button onClick={() => void projects.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty></Card>
      ) : projects.data.length === 0 ? (
        <Card className="empty-card">
          <Empty
            image={<div className="empty-icon"><FolderKanban /></div>}
            description={canCreate ? (english ? 'No projects yet. Create one to start delivering applications.' : '还没有项目。创建一个项目开始交付应用。') : (english ? 'No projects are authorized for your account.' : '你还没有获授权的项目。')}
          >
            {canCreate ? <Button type="primary" onClick={() => setOpen(true)}>{english ? 'Create the first project' : '创建第一个项目'}</Button> : null}
          </Empty>
        </Card>
      ) : visible.length === 0 ? (
        <Card><Empty description={english ? 'No matching projects' : '没有匹配的项目'}>
          <Button onClick={() => setSearch('')}>{english ? 'Clear search' : '清空搜索'}</Button>
        </Empty></Card>
      ) : (
        <div className="project-grid">
          {visible.map((project) => (
            <button className="project-card" key={project.id} type="button" onClick={() => navigate(`/projects/${project.id}`)}>
              <span className="project-card-icon"><FolderKanban /></span>
              <span className="project-card-copy">
                <strong>{project.name}</strong>
                <small>{english ? 'Created' : '创建于'} {new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(project.created_at))}</small>
              </span>
              <ArrowRight size={18} />
            </button>
          ))}
        </div>
      )}

      <Modal
        title={english ? 'Create project' : '创建项目'}
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={({ name }) => create.mutate(name)}>
          {create.error instanceof ApiError ? <Typography.Paragraph type="danger">{create.error.message}</Typography.Paragraph> : null}
          <Form.Item name="name" label={english ? 'Project name' : '项目名称'} rules={[{ required: true, min: 2, max: 80 }]}>
            <Input autoFocus placeholder="payments" />
          </Form.Item>
          <Space className="modal-actions">
            <Button onClick={() => setOpen(false)}>{english ? 'Cancel' : '取消'}</Button>
            <Button type="primary" htmlType="submit" loading={create.isPending}>{english ? 'Create' : '创建'}</Button>
          </Space>
        </Form>
      </Modal>
    </div>
  )
}
