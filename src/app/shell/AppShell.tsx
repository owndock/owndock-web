import { projectsQuery } from '../../modules/projects/queries'
import { DeploymentNotifications } from "../../modules/projects/DeploymentNotifications"
import { multiWorkspace, workspaceBase } from '../../shared/config/workspace'
import { useQuery } from '@tanstack/react-query'
import { Button, Dropdown, Layout, Menu, Modal, Select, Result, Space, Spin, Typography } from 'antd'
import {
  PanelLeftClose, PanelLeftOpen, Star, SquareTerminal, ListChecks, DatabaseBackup, Container, Activity, AppWindow, BellRing, Boxes, ChevronDown, FileText, FolderKanban, Gauge, GitBranch, Hammer, HardDrive,
  KeyRound, Layers3, LayoutDashboard, Library, LogOut, PackageCheck, Rocket, Route, ScrollText, Server, Settings, ShieldCheck, Tags, Target, Users, Workflow, Wrench,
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
  const scope = JSON.stringify([workspaceBase, user?.organization_id, user?.id])
  return <WorkspaceShell key={scope} scope={'owndock.menu.' + scope} />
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
    ? pathSegments[2] ?? 'project-overview'
    : pathSegments[0] === 'projects'
      ? 'projects'
      : pathSegments[0] === 'overview' ? 'organization-overview' : pathSegments[0] ?? 'organization-overview'

  const projects = useQuery({ ...projectsQuery(), enabled: backendVersion.isSuccess && supportsApiContract(backendVersion.data.api_contract_version) })
  const project = projects.data?.find(item => item.id === projectId)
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
      ? void navigate('/projects/' + encodeURIComponent(projectId) + '/' + key)
      : setDestination({ key, label }),
  })
  const group = (label: string, children: ReturnType<typeof link>[]) => ({ type:'group' as const, label, children })
  const groups = [
    group(t('nav.workspace'), [
      link('organization-overview', LayoutDashboard, t('nav.overview'), '/overview'),
      link('projects', FolderKanban, t('nav.projects')),
      ...(projectId ? [link('project-overview', Boxes, t('nav.projectOverview'), '/projects/' + projectId)] : []),
    ]),
    group(english ? 'Applications' : '应用中心', [
      local('applications', AppWindow, t('nav.applications')),
      link('templates', Library, t('nav.templates')),
      local('environments', Layers3, t('nav.environments')),
      local('application-routes', Route, t('nav.routes')),
    ]),
    group('CI/CD', [
      link('cicd', Workflow, english ? 'CI/CD overview' : 'CI/CD 总览'),
      local('build-configurations', Workflow, t('nav.pipelines')),
      local('repositories', GitBranch, t('nav.repositories')),
      local('builds', Hammer, english ? 'Build history' : '构建历史'),
      local('deployments', Rocket, t('nav.deployments')),
      local('releases', Tags, t('nav.releases')),
    ]),
    group(english ? 'Images' : '镜像中心', [
      local('registry', Boxes, t('nav.registry')),
      local('artifacts', PackageCheck, english ? 'Artifacts' : '构建制品'),
    ]),
    group(english ? 'Infrastructure' : '基础设施', [
      local('containers', Container, t('nav.containerHealth')),
      local('runtime-targets', Server, t('nav.targets')),
      ...(infra ? [link('managed-hosts', HardDrive, t('nav.hosts')),link('infrastructure', Layers3, english ? 'Storage & networks' : '存储与网络')] : []),

    ]),
    group(english ? 'Monitoring & alerts' : '监控与告警', [
      link('monitoring', Gauge, t('nav.monitoring')),
      link('logs', FileText, t('nav.logs')),
      link('traces', Activity, t('nav.traces')),
      link('alerts', BellRing, t('nav.alerts')),
      link('slos', Target, t('nav.slos')),
    ]),
    group(english ? 'Operations' : '运维中心', [
      ...(admin ? [link('tasks', ListChecks, english ? 'Background tasks' : '任务中心')] : []),
      link('ops-tools', Wrench, english ? 'Diagnostics' : '诊断工具'),
      link('terminal', SquareTerminal, english ? 'Terminal' : '在线终端'),
      ...(admin ? [link('ops-center', DatabaseBackup, english ? 'Backup & health' : '备份与平台健康')] : []),
    ]),
    ...(projectId ? [group(t('nav.projectManagement'), [
      local('project-members', Users, t('nav.projectMembers')),
      local('credentials', KeyRound, t('nav.credentials')),
      local('security', ShieldCheck, t('nav.security')),
      local('project-settings', Settings, t('nav.projectSettings')),
    ])] : []),
    group(english ? 'Organization' : '组织管理', [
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
        {!rail && <Select className="scope-picker" showSearch optionFilterProp="label"
          aria-label={english ? 'Switch project' : '切换项目'}
          prefix={<FolderKanban size={16} />} value={projectId || ''}
          loading={projects.isLoading} popupMatchSelectWidth={260}
          options={[{value:'',label:english ? 'All projects' : '全部项目'}, ...(projects.data ?? []).map(({id,name}) => ({value:id,label:name}))]}
          onChange={switchProject} />}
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
      <Modal open={!!destination} onCancel={() => setDestination(undefined)} footer={null}
        title={(destination?.label ?? "") + (english ? ' · Choose a project' : ' · 选择项目')}>
        {projects.isError ? <Button onClick={() => void projects.refetch()}>{t('common.retry')}</Button>
          : projects.isPending || projects.data.length ? <Select showSearch optionFilterProp="label" style={{ width: '100%' }}
              placeholder={english ? 'Search projects' : '搜索项目'} loading={projects.isPending}
              options={(projects.data ?? []).map(({id,name}) => ({value:id,label:name}))}
              onChange={(id: string) => {
                if (destination) void navigate('/projects/' + encodeURIComponent(id) + '/' + destination.key)
                setDestination(undefined)
              }} />
          : <Button onClick={() => { setDestination(undefined); void navigate('/projects') }}>
              {english ? 'No projects available · View projects' : '暂无可用项目，前往项目列表'}
            </Button>}
      </Modal>
      <Layout>
        <Header className="app-header">
          <div className="header-path">
            <Typography.Text type="secondary" className="header-eyebrow">
              {project?.name ?? (workspaceBase ? (english ? 'CI/CD demo' : 'CI/CD 演示') : t('shell.organization'))}
            </Typography.Text>
            <span aria-hidden="true">/</span>
            <Typography.Text className="header-title">
              {current?.label ?? (selectedKey === 'account' ? t('shell.account') : t('shell.operationCenter'))}
            </Typography.Text>
          </div>
          <Space size={10}>
          <Suspense fallback={null}><GlobalSearch /></Suspense>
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
                ...(multiWorkspace ? [{
                  key: 'workspace',
                  label: workspaceBase ? (english ? 'Switch to development' : '切换到开发') : (english ? 'Switch to CI/CD demo' : '切换到 CI/CD 演示'),
                  onClick: () => window.location.assign(workspaceBase ? '/login' : '/demo/login'),
                }] : []),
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
