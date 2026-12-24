import { useQuery } from '@tanstack/react-query'
import { Button, Card, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useProjectAccess } from '../projects/access'
import { projectChoicesQuery } from '../projects/queries'
import { pipelineTemplates } from './pipelines'

export function PipelineCatalog({ english }: { english: boolean }) {
  const projects = useQuery(projectChoicesQuery())
  const [project, setProject] = useState('')
  const access = useProjectAccess(project)
  const navigate = useNavigate()
  const label = english ? 'Select a project' : '选择项目'
  return <section className="pipeline-catalog">
    <Typography.Paragraph>
      {english ? 'Select a project, then choose an application and create a configuration. Match check names to your Dockerfile stages.' : '选择项目后，进入流水线选择应用并创建配置。检查名称需与 Dockerfile 中的阶段名一致。'}
    </Typography.Paragraph>
    <Select remote={{ kind: 'projects' }} placeholder={label} aria-label={label} loading={projects.isPending}
      style={{ width: 'min(360px, 100%)' }} value={project || null} onChange={setProject}
      options={projects.data?.map(item => ({ label: item.name, value: item.id })) ?? []} />
    {projects.isError && <Button onClick={() => void projects.refetch()}>{english ? 'Retry' : '重试'}</Button>}
    {projects.data?.length === 0 && <Button onClick={() => void navigate('/projects')}>{english ? 'View projects' : '前往项目列表'}</Button>}
    {project && !access.isPending && !access.canDevelop && <Tag>{english ? 'Developer access required' : '需要开发者权限'}</Tag>}
    <div className="template-grid">
      {pipelineTemplates(english).map(item => <Card key={item.id} title={item.name}>
        <Typography.Paragraph>{item.description}</Typography.Paragraph>
        <div className="pipeline-board">
          {item.approval && <span>{english ? 'Approval' : '审批'}</span>}
          <span>Git</span>
          {item.checks.map(check => <span key={check.name} data-parallel={check.parallel}>
            {check.name}{check.when === 'tag' && (english ? ' · Tags only' : ' · 仅标签')}
          </span>)}
          <span>{english ? 'Build' : '构建'}</span><span>{english ? 'Push' : '推送'}</span>
        </div>
        <Button disabled={!project || !access.canDevelop} onClick={() => void navigate(
          '/projects/' + encodeURIComponent(project) + '/build-configurations?pipeline_template=' + item.id
        )}>{english ? 'Use template' : '使用模板'}</Button>
      </Card>)}
    </div>
  </section>
}
