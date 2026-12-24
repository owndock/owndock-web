import { opsPages } from '../../modules/hosts/opsNavigation'
import { Button, Result, Spin } from 'antd'
import { useTranslation } from 'react-i18next'
import { createBrowserRouter, Navigate, RouterProvider, useRouteError } from 'react-router-dom'

import { RequireAuth } from '../../modules/identity/RequireAuth'

function RouteErrorPage() {
  const { t } = useTranslation()
  const error = useRouteError()
  const detail = error instanceof Error ? error.message : 'The requested page could not be loaded.'

  return (
    <Result
      status="500"
      title={t('common.pageLoadFailed')}
      subTitle={detail}
      extra={<Button onClick={() => window.location.assign('/')}>{t('common.returnToConsole')}</Button>}
    />
  )
}

function RouteLoadingPage() {
  const { t } = useTranslation()
  return <div className="full-page-center"><Spin size="large" description={t('common.loadingPage')} /></div>
}

const router = createBrowserRouter([
  {
    path: '/login',
    lazy: async () => {
      const { LoginPage } = await import('../../modules/identity/LoginPage')
      return { Component: LoginPage }
    },
    HydrateFallback: RouteLoadingPage,
  },
  {
    path: '/accept-invitation',
    lazy: async () => {
      const { AcceptInvitationPage } = await import('../../modules/identity/AcceptInvitationPage')
      return { Component: AcceptInvitationPage }
    },
    HydrateFallback: RouteLoadingPage,
  },
  {
    path: '/reset-password',
    lazy: async () => {
      const { ResetPasswordPage } = await import('../../modules/identity/ResetPasswordPage')
      return { Component: ResetPasswordPage }
    },
    HydrateFallback: RouteLoadingPage,
  },
  {
    path: '/setup',
    lazy: async () => {
      const { SetupPage } = await import('../../modules/identity/SetupPage')
      return { Component: SetupPage }
    },
    HydrateFallback: RouteLoadingPage,
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        lazy: async () => {
          const { AppShell } = await import('../shell/AppShell')
          return { Component: AppShell }
        },
        HydrateFallback: RouteLoadingPage,
        children: [
          { index: true, element: <Navigate to="/overview" replace /> },
          {
            path: '/overview',
            lazy: async () => {
              const { OverviewPage } = await import('../../modules/overview/OverviewPage')
              return { Component: OverviewPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/projects',
            lazy: async () => {
              const { ProjectsPage } = await import('../../modules/projects/ProjectsPage')
              return { Component: ProjectsPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/templates',
            lazy: async () => {
              const { TemplatesPage } = await import('../../modules/templates/TemplatesPage')
              return { Component: TemplatesPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/cicd',
            lazy: async () => {
              const { CicdPage } = await import('../../modules/cicd/CicdPage')
              return { Component: CicdPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/templates/:templateId',
            lazy: async () => {
              const { TemplateDetailPage } = await import('../../modules/templates/TemplateDetailPage')
              return { Component: TemplateDetailPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/projects/:projectId',
            lazy: async () => {
              const { ProjectOverviewPage } = await import('../../modules/projects/ProjectOverviewPage')
              return { Component: ProjectOverviewPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/projects/:projectId/builds/:buildId',
            lazy: async () => {
              const { BuildDetailPage } = await import('../../modules/projects/BuildDetailPage')
              return { Component: BuildDetailPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/projects/:projectId/artifacts/:artifactId',
            lazy: async () => {
              const { ArtifactDetailPage } = await import('../../modules/projects/ArtifactDetailPage')
              return { Component: ArtifactDetailPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/projects/:projectId/security',
            lazy: async () => {
              const { SecurityPage } = await import('../../modules/security/SecurityPage')
              return { Component: SecurityPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/projects/:projectId/project-settings',
            lazy: async () => {
              const { ProjectSettingsPage } = await import('../../modules/settings/TerminalPolicyPage')
              return { Component: ProjectSettingsPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/projects/:projectId/:module',
            lazy: async () => {
              const { ProjectResourcesPage } = await import('../../modules/projects/ProjectResourcesPage')
              return { Component: ProjectResourcesPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/tasks',
            lazy: async () => {
              const { TaskCenter } = await import('../../modules/hosts/TaskCenter')
              return { Component: TaskCenter }
            },
            HydrateFallback: RouteLoadingPage,
          },
          ...opsPages.map(page => ({
            path: '/' + page.key,
            lazy: async () => {
              const { OpsCenterPage } = await import('../../modules/hosts/OpsCenterPage')
              return { Component: OpsCenterPage }
            },
            HydrateFallback: RouteLoadingPage,
          })),
          {
            path: '/infrastructure',
            lazy: async () => {
              const { InfrastructurePage } = await import('../../modules/hosts/InfrastructurePage')
              return { Component: InfrastructurePage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/managed-hosts',
            lazy: async () => {
              const { HostsPage } = await import('../../modules/hosts/HostsPage')
              return { Component: HostsPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/managed-hosts/:managedHostId',
            lazy: async () => {
              const { HostDetailPage } = await import('../../modules/hosts/HostDetailPage')
              return { Component: HostDetailPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/ops-tools',
            lazy: async () => {
              const { OpsToolsPage } = await import('../../modules/ops/OpsToolsPage')
              return { Component: OpsToolsPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/terminal',
            lazy: async () => {
              const { TerminalPage } = await import('../../modules/terminal/TerminalPage')
              return { Component: TerminalPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/monitoring',
            lazy: async () => {
              const { MonitoringPage } = await import('../../modules/monitoring/MonitoringPage')
              return { Component: MonitoringPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/monitoring/services/:serviceId',
            lazy: async () => {
              const { ServiceMonitoringPage } = await import('../../modules/monitoring/ServiceMonitoringPage')
              return { Component: ServiceMonitoringPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/slos',
            lazy: async () => {
              const { SLOPage } = await import('../../modules/slo/SLOPage')
              return { Component: SLOPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/logs',
            lazy: async () => {
              const { LogsPage } = await import('../../modules/logs/LogsPage')
              return { Component: LogsPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/traces',
            lazy: async () => {
              const { TracesPage } = await import('../../modules/traces/TracesPage')
              return { Component: TracesPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/traces/:traceId',
            lazy: async () => {
              const { TraceDetailPage } = await import('../../modules/traces/TraceDetailPage')
              return { Component: TraceDetailPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/alerts',
            lazy: async () => {
              const { AlertsPage } = await import('../../modules/alerts/AlertsPage')
              return { Component: AlertsPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/alerts/:alertId',
            lazy: async () => {
              const { AlertDetailPage } = await import('../../modules/alerts/AlertDetailPage')
              return { Component: AlertDetailPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/account',
            lazy: async () => {
              const { AccountPage } = await import('../../modules/identity/AccountPage')
              return { Component: AccountPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/members',
            lazy: async () => {
              const { MembersPage } = await import('../../modules/governance/MembersPage')
              return { Component: MembersPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/audit-events',
            lazy: async () => {
              const { AuditPage } = await import('../../modules/governance/AuditPage')
              return { Component: AuditPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
          {
            path: '/settings',
            lazy: async () => {
              const { OrganizationSettingsPage } = await import('../../modules/settings/TerminalPolicyPage')
              return { Component: OrganizationSettingsPage }
            },
            HydrateFallback: RouteLoadingPage,
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

export function AppRouter() {
  return <RouterProvider router={router} />
}
