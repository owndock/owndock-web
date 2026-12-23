import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { App, Button } from 'antd'
import { useNavigate } from 'react-router-dom'
import type { ProjectDeployment, ProductApplication } from './api'
import { deploymentResults } from './deploymentResults'
import { enumLabel } from '../../shared/ui/enumLabel'

export function DeploymentNotifications({ project, english }: { project: string; english: boolean }) {
  const client = useQueryClient()
  const { notification } = App.useApp()
  const navigate = useNavigate()
  useEffect(() => {
    const observe = deploymentResults(project)
    const cache = client.getQueryCache()
    const prefix = ['projects', project, 'deployments']
    const prior = client.getQueryData<ProjectDeployment[]>(prefix)
    if (prior) observe(prior, true)
    return cache.subscribe(event => {
      if (event.type !== 'updated' || event.action.type !== 'success') return
      const key: readonly unknown[] = event.query.queryKey as readonly unknown[]
      if (!prefix.every((v, i) => key[i] === v) || key.length > 4) return
      const data = event.query.state.data as ProjectDeployment[] | ProjectDeployment | undefined
      if (!data) return
      const rows = Array.isArray(data) ? data : [data]
      const changed = observe(rows, Array.isArray(data))
      const apps = client.getQueryData<ProductApplication[]>(['projects', project, 'applications'])
      for (const item of rows.filter(row => changed.has(row.id)).slice(-3)) {
        const id = item.id
        notification.open({
          key: project + id, type: item.status === 'succeeded' ? 'success' : item.status === 'failed' ? 'error' : 'info',
          title: [apps?.find(a => a.id === item.application_id)?.name, enumLabel(item.operation, english), enumLabel(item.status, english)].filter(Boolean).join(' · '),
          description: <Button type="link" onClick={() => {
            notification.destroy(project + id)
            void navigate('/projects/' + project + '/deployments?deployment_id=' + id)
          }}>{english ? 'View deployment' : '查看部署详情'}</Button>,
        })
      }
    })
  }, [project, english, client, notification, navigate])
  return null
}
