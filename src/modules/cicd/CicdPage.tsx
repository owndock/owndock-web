import { useQuery } from '@tanstack/react-query'
import { Button, Card, Empty, Skeleton, Space, Tag, Typography } from 'antd'
import { Boxes, GitBranch, Hammer, PackageCheck, Rocket, Workflow } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { projectsQuery } from '../projects/queries'

const stages = [
  { key: 'repositories', icon: GitBranch, zh: '代码仓库', en: 'Repositories' },
  { key: 'build-configurations', icon: Workflow, zh: '流水线', en: 'Pipelines' },
  { key: 'builds', icon: Hammer, zh: '构建', en: 'Builds' },
  { key: 'artifacts', icon: PackageCheck, zh: '制品', en: 'Artifacts' },
  { key: 'registry', icon: Boxes, zh: '镜像仓库', en: 'Registry' },
  { key: 'deployments', icon: Rocket, zh: '部署', en: 'Deployments' },
] as const

export function CicdPage() {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const navigate = useNavigate()
  const projects = useQuery(projectsQuery())

  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="page-kicker">{english ? 'CONTINUOUS DELIVERY' : '持续交付'}</p>
          <Typography.Title>CI/CD</Typography.Title>
          <Typography.Paragraph type="secondary">{english ? 'Choose a Project to manage source, builds, artifacts, and deployments.' : '选择项目后管理源码、构建、制品和部署。'}</Typography.Paragraph>
        </div>
        <Tag color="blue">{english ? 'CURRENT PROJECT' : '当前项目'}</Tag>
      </header>

      <Card>
        <div className="template-runtime-grid">
          {stages.map(({ key, icon: Icon, zh, en }) => (
            <div key={key}><span><Icon /></span><small>{english ? en : zh}</small><strong>{stages.findIndex((item) => item.key === key) + 1}</strong></div>
          ))}
        </div>
      </Card>

      {projects.isPending ? (
        <div className="project-grid"><Card><Skeleton active /></Card><Card><Skeleton active /></Card></div>
      ) : projects.isError ? (
        <Card><Empty description={projects.error.message}><Button onClick={() => void projects.refetch()}>{english ? 'Retry' : '重试'}</Button></Empty></Card>
      ) : projects.data.length === 0 ? (
        <Card className="empty-card"><Empty description={english ? 'No authorized Projects are available.' : '当前没有已授权的项目。'} /></Card>
      ) : (
        <div className="project-grid">
          {projects.data.map((project) => (
            <Card key={project.id} title={project.name} extra={<Button type="link" onClick={() => void navigate(`/projects/${project.id}/builds`)}>{english ? 'Open CI/CD' : '打开 CI/CD'}</Button>}>
              <Space wrap>
                {stages.map(({ key, icon: Icon, zh, en }) => (
                  <Button key={key} icon={<Icon size={15} />} onClick={() => void navigate(`/projects/${project.id}/${key}`)}>{english ? en : zh}</Button>
                ))}
              </Space>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
