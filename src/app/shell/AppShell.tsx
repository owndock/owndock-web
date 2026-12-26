import '../../design-system/business.css'
import '../../design-system/console21.css'
import '../../design-system/console22.css'
import '../../design-system/console23.css'
import '../../design-system/console24.css'
import '../../design-system/console25.css'
import '../../design-system/console26.css'
import '../../design-system/console27.css'
import { opsPages } from '../../modules/hosts/opsNavigation'
import { ProjectPicker } from './ProjectPicker'
import { useSelectedResource } from '../../shared/ui/resourcePages'
import { DeploymentNotifications } from "../../modules/projects/DeploymentNotifications"
import { useQuery } from '@tanstack/react-query'
import { Button, Dropdown, Layout, Menu, Modal, Result, Space, Spin, Typography } from 'antd'
import {
  Network, ShieldPlus, PanelLeftClose, PanelLeftOpen, Star, SquareTerminal, ListChecks, DatabaseBackup, Container, Activity, AppWindow, BellRing, Boxes, ChevronDown, FileText, FolderKanban, Gauge, GitBranch, Hammer, HardDrive,
  KeyRound, Layers3, LayoutDashboard, Library, LogOut, PackageCheck, Rocket, ScrollText, Server, Settings, ShieldCheck, Tags, Target, Users, Workflow, Wrench,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'

import { useAuth } from '../../modules/identity/AuthContext'
import { backendVersionQuery, displayApiContractVersion, SUPPORTED_API_CONTRACT_MAJOR, supportsApiContract } from '../../shared/api/version'
import { ThemeToggle } from '../../shared/ui/ThemeToggle'
import { LocaleSwitcher } from '../../shared/ui/LocaleSwitcher'
import { enumLabel } from '../../shared/ui/enumLabel'

const { Header, Sider, Content } = Layout
const GlobalSearch = lazy(async () => {
  const module = await import('../../modules/search/GlobalSearch')
  return { default: module.GlobalSearch }
})

function readMenu(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === 'string') : []
  } catch { return [] }
}

function saveMenu(key: string, items: string[]) {
  try { localStorage.setItem(key, JSON.stringify(items)) } catch { /* Storage is optional. */ }
}

export function AppShell() {
  const { user } = useAuth()
  const scope = JSON.stringify(['', user?.organization_id, user?.id])
  return <WorkspaceShell key={scope} scope={'owndock.menu.' + scope} />
}

function projectPath(id: string, section: string) {
  return '/projects/' + encodeURIComponent(id) + (section === 'project-overview' ? '' : '/' + section)
}

function WorkspaceShell({ scope }: { scope: string }) {
  const { t, i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { projectId } = useParams()
  const backendVersion = useQuery(backendVersionQuery())
  const pathSegments = location.pathname.split('/').filter(Boolean)
  const selectedKey = projectId
    ? (['environments','application-routes'].includes(pathSegments[2] ?? '') ? 'applications' : pathSegments[2] ?? 'project-overview')
    : pathSegments[0] === 'projects'
      ? 'projects'
      : pathSegments[0] === 'overview' ? 'organization-overview' : pathSegments[0] ?? 'organization-overview'

  const selectedProject = useSelectedResource({ kind: 'projects' }, backendVersion.isSuccess && supportsApiContract(backendVersion.data.api_contract_version) ? projectId ?? '' : '')
  const project = selectedProject.data && 'name' in selectedProject.data ? selectedProject.data : undefined
  const admin = user?.role === 'owner'
  const infra = admin || user?.role === 'maintainer'
  const [folded, setFolded] = useState(() => readMenu(scope + '.folded'))
  const [favorites, setFavorites] = useState(() => readMenu(scope + '.favorites'))
  useEffect(() => saveMenu(scope + '.folded', folded), [scope, folded])
  useEffect(() => saveMenu(scope + '.favorites', favorites), [scope, favorites])
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    menu.current?.querySelector('.ant-menu-item-selected')?.scrollIntoView({ block:'nearest' })
  }, [selectedKey])
  const [destination, setDestination] = useState<{ key: string; label: string }>()
  const [compact, setCompact] = useState(() => readMenu(scope + '.layout').includes('compact'))
  const [mobile, setMobile] = useState(false)
  const rail = compact && !mobile
  const link = (key: string, Icon: typeof Boxes, label: string, path = '/' + key) =>
    ({ key, icon: <Icon size={17} />, label, onClick: (): void => void navigate(path) })
  const projectModules = new Set(['applications', 'environments', 'application-routes', 'repositories', 'build-configurations', 'builds', 'artifacts', 'releases', 'deployments', 'registry', 'containers', 'runtime-targets'])
  const switchProject = (id: string) => {
    if (!id) return void navigate('/overview')
    const section = projectId && projectModules.has(selectedKey) ? '/' + selectedKey : ''
    void navigate('/projects/' + encodeURIComponent(id) + section)
  }
  const local = (key: string, Icon: typeof Boxes, label: string) => ({
    ...link(key, Icon, label),
    onClick: () => projectId
      ? void navigate(projectPath(projectId, key))
      : setDestination({ key, label }),
  })
  const group = (label: string, children: ReturnType<typeof link>[]) => ({ type:'group' as const, label, children })
  const groups = [
    group(t('nav.workspace'), [
      link('organization-overview', LayoutDashboard, t('nav.overview'), '/overview'),
      link('projects', FolderKanban, t('nav.projects')),
      ...(admin ? [link('tasks', ListChecks, english ? 'Background tasks' : '任务中心')] : []),
      local('project-overview', Boxes, t('nav.projectOverview')),
    ]),
    group(english ? 'Applications' : '应用管理', [
      local('applications', AppWindow, t('nav.applications')),
      local('releases', Tags, t('nav.releases')),
      local('deployments', Rocket, t('nav.deployments')),
    ]),
    group('CI/CD', [
      link('cicd', Workflow, t('nav.cicd')),
      local('build-configurations', Workflow, t('nav.pipelines')),
      local('builds', Hammer, t('nav.builds')),
      local('repositories', GitBranch, t('nav.repositories')),

      local('registry', Boxes, t('nav.registry')),
      local('artifacts', PackageCheck, t('nav.artifacts')),
    ]),
    group(english ? 'Infrastructure' : '基础设施', [
      local('containers', Container, t('nav.containerHealth')),
      local('runtime-targets', Server, t('nav.targets')),
      ...(infra ? [link('managed-hosts', HardDrive, t('nav.hosts')),link('infrastructure', Layers3, english ? 'Storage & networks' : '存储与网络')] : []),

    ]),
    group(english ? 'Observability' : '可观测性', [
      link('monitoring', Gauge, t('nav.monitoring')),
      link('logs', FileText, t('nav.logs')),
      link('traces', Activity, t('nav.traces')),
      link('alerts', BellRing, t('nav.alerts')),
      link('slos', Target, t('nav.slos')),
    ]),
    group(english ? 'Operations' : '运维中心', [
      link('ops-tools', Wrench, t('nav.opsTools')),
      link('terminal', SquareTerminal, t('nav.terminal')),
      ...(admin ? opsPages.map(page => link(page.key, page.key === 'traffic' ? Network : page.key === 'backups' ? DatabaseBackup : ShieldPlus, english ? page.en : page.zh)) : []),
    ]),
    ...(projectId ? [group(t('nav.projectManagement'), [
      local('project-members', Users, t('nav.projectMembers')),
      local('credentials', KeyRound, t('nav.credentials')),
      local('security', ShieldCheck, t('nav.security')),
      local('project-settings', Settings, t('nav.projectSettings')),
    ])] : []),
    group(english ? 'Platform management' : '平台管理', [
      link('templates', Library, t('nav.templates')),
      ...(admin ? [link('members', Users, t('nav.members'))] : []),
      link('audit-events', ScrollText, t('nav.audit')),
      link('settings', Settings, t('nav.settings')),
    ]),
  ].filter(section => section.children.length > 0)
  const visible = new Map(groups.flatMap(section => section.children).map(item => [item.key, item]))
  const current = visible.get(selectedKey)
  const currentKey = current?.key
  const recentKey = scope + '.recent'
  useEffect(() => {
    if (currentKey) saveMenu(recentKey, [currentKey, ...readMenu(recentKey).filter(k => k !== currentKey)].slice(0, 10))
  }, [recentKey, currentKey])
  const shortcuts = (keys: string[], prefix: string) => keys.flatMap(key => {
    const item = visible.get(key)
    return item ? [{ ...item, key: prefix + key }] : []
  })
  const pinned = shortcuts(favorites, 'pin:')
  const recent = shortcuts(readMenu(recentKey).filter(k => k !== selectedKey && !favorites.includes(k)), 'recent:').slice(0, 5)
  const favorite = favorites.includes(selectedKey)

  if (backendVersion.isPending) return <div className="full-page-center"><Spin size="large" /></div>
  if (backendVersion.isError) return <div className="full-page-center"><Result status="error" title={t('compat.unavailable')} subTitle={backendVersion.error.message} extra={<Button onClick={() => void backendVersion.refetch()}>{t('common.retry')}</Button>} /></div>
  if (!supportsApiContract(backendVersion.data.api_contract_version)) return <div className="full-page-center"><Result status="warning" title={t('compat.incompatible')} subTitle={t('compat.detail', { web: `${SUPPORTED_API_CONTRACT_MAJOR}.x`, api: displayApiContractVersion(backendVersion.data.api_contract_version, t('compat.notReported')) })} /></div>

  return (
    <Layout className="app-layout">
      <Sider className={rail ? 'app-sidebar rail' : 'app-sidebar'} width={rail ? 72 : 232} onBreakpoint={setMobile} breakpoint="lg" collapsedWidth={0}>
        <button className="brand" type="button" onClick={() => void navigate('/overview')}>
          <img src="/favicon.svg" alt="" width="31" />
          <strong>OwnDock</strong>
        </button>
        {!rail && <button type="button" className="scope-picker" aria-haspopup="dialog"
          title={project?.name ?? (english ? 'Choose a project' : '选择项目')}
          aria-label={project ? (english ? 'Switch project, ' : '切换项目，') + project.name : (english ? 'Choose a project' : '选择项目')}
          onClick={() => setDestination({ key: '', label: projectId ? (english ? 'Switch project' : '切换项目') : (english ? 'Choose a project' : '选择项目') })}>
          <FolderKanban size={16} />
          <span>{project?.name ?? (english ? 'Choose a project' : '选择项目')}</span>
          <ChevronDown size={15} />
        </button>}
        <div className="sidebar-scroll" ref={menu}>
          <Menu className="app-menu" mode="inline" selectedKeys={[selectedKey]} items={rail ? groups.flatMap(section => section.children.map(item => ({
            ...item, title: item.label, icon: <span title={item.label}>{item.icon}</span>,
          }))) : groups.map(section => {
            const index = section.children[0]!.key
            const active = section.children.some(item => item.key === selectedKey)
            const open = active || !folded.includes(index)
            return { ...section, key:index + '-group',
              label:<button type="button" className="nav-section" aria-expanded={open} disabled={active}
                onClick={() => setFolded(old => open ? [...old,index] : old.filter(n => n !== index))}>
                {section.label}{!active && <ChevronDown size={13} />}
              </button>, children:open ? section.children : [] }
          })} />
        </div>
        <div className="sidebar-footnote">
          {!rail && <span>API v{backendVersion.data.api_contract_version}</span>}
          {!mobile && <button className="rail-toggle" type="button"
            aria-label={rail ? (english ? 'Expand menu' : '展开菜单') : (english ? 'Collapse menu' : '收起菜单')}
            onClick={() => {
              saveMenu(scope + '.layout', rail ? [] : ['compact'])
              setCompact(!rail)
            }}>
            {rail ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>}
        </div>
      </Sider>
      <Modal open={!!destination} destroyOnHidden onCancel={() => setDestination(undefined)} footer={null}
        title={destination?.key ? destination.label + (english ? ' · Choose a project' : ' · 选择项目') : destination?.label}>
        {destination && <ProjectPicker current={projectId} switching={!destination.key} english={english}
              onSelect={id => {
                if (destination.key) void navigate(projectPath(id, destination.key))
                else switchProject(id)
                setDestination(undefined)
              }}
              onBrowse={() => { setDestination(undefined); void navigate('/projects') }} />}
      </Modal>
      <Layout>
        <Header className="app-header">
          <div className="header-path">
            <Typography.Text type="secondary" className="header-eyebrow">
              {project?.name ?? t('shell.organization')}
            </Typography.Text>
            <span aria-hidden="true">/</span>
            <Typography.Text className="header-title">
              {current?.label ?? (selectedKey === 'account' ? t('shell.account') : t('shell.operationCenter'))}
            </Typography.Text>
          </div>
          <Space size={10}>
          <Suspense fallback={null}><GlobalSearch scope={scope} menus={[...visible.values()]} recent={[...pinned,...recent].slice(0,5)} /></Suspense>
          <Dropdown trigger={['click']} menu={{ items: [
            ...(current ? [{
              key: 'toggle', icon: <Star size={15} />,
              label: favorite ? (english ? 'Remove from favorites' : '取消收藏') : (english ? 'Add to favorites' : '收藏当前菜单'),
              onClick: () => setFavorites(old => old.includes(selectedKey) ? old.filter(k => k !== selectedKey) : [selectedKey, ...old]),
            }] : []),
            ...(pinned.length ? [{ type: 'group' as const, key: 'pins', label: english ? 'Favorites' : '常用菜单', children: pinned }] : []),
            ...(recent.length ? [{ type: 'group' as const, key: 'history', label: english ? 'Recently visited' : '最近访问', children: recent }] : []),
          ] }}>
            <Button type="text" aria-label={english ? 'Menu shortcuts' : '快捷菜单'} title={english ? 'Menu shortcuts' : '快捷菜单'}
              icon={<Star size={17} fill={favorite ? 'currentColor' : 'none'} />} />
          </Dropdown>
          <ThemeToggle />
          <LocaleSwitcher compact />
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'settings',
                  icon: <Settings size={15} />,
                  label: t('shell.account'),
                  onClick: () => void navigate('/account'),
                },
                { type: 'divider' },
                {
                  key: 'logout',
                  icon: <LogOut size={15} />,
                  label: t('shell.logout'),
                  onClick: () => void logout(),
                },
              ],
            }}
          >
            <Button type="text" className="account-button" title={user?.email ?? ''}>
              <Space>
                <span className="account-avatar" aria-hidden="true">{(user?.display_name || user?.email)?.slice(0, 1).toUpperCase()}</span>
                <span className="account-copy">
                  <strong>{user?.display_name || user?.email}</strong>
                  <small>{enumLabel(user?.role, english)}</small>
                </span>
                <ChevronDown size={15} />
              </Space>
            </Button>
          </Dropdown>
          </Space>
        </Header>
        <Content className="app-content" key={location.pathname}>
          {projectId && <DeploymentNotifications project={projectId} english={english} />}
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
