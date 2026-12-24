import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

const browserLanguage = globalThis.navigator?.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US'
const storedLanguage = globalThis.sessionStorage?.getItem('owndock.locale')

export type AppLocale = 'zh-CN' | 'en-US'

function normalizeLocale(value: string | null): AppLocale {
  return value === 'en-US' ? 'en-US' : value === 'zh-CN' ? 'zh-CN' : browserLanguage
}

void i18n.use(initReactI18next).init({
  lng: normalizeLocale(storedLanguage),
  fallbackLng: 'en-US',
  interpolation: { escapeValue: false },
  resources: {
    'zh-CN': {
      translation: {
        common: { retry: '重试', requestId: '请求 ID', all: '全部', details: '详情', pageLoadFailed: '页面加载失败', returnToConsole: '返回控制台', loadingPage: '正在加载页面…' },
        compat: { unavailable: '无法验证后端兼容性', incompatible: '前后端版本不兼容', detail: '此 Web 支持 API {{web}}，当前后端为 {{api}}。请升级或回滚其中一端。', notReported: '未报告（可能是旧版后端）' },
        locale: { label: '界面语言', chinese: '中文', english: 'English', saveFailed: '无法保存语言' },
        nav: {
          workspace: '工作空间', operations: '运行与可观测', governance: '治理与管理', overview: '运行总览', projects: '项目', cicd: 'CI/CD 总览', terminal: '在线终端', templates: '模板管理', hosts: '主机', opsTools: '诊断工具', monitoring: '监控', slos: '服务目标', logs: '日志', traces: '链路追踪', alerts: '告警中心', members: '成员与邀请', audit: '审计事件', settings: '组织设置', projectApplications: '应用交付', projectArtifacts: '构建与镜像', projectRuntime: '运行资源', projectManagement: '项目管理',
          projectOverview: '项目概览', applications: '应用', releases: '发布版本', repositories: '代码仓库', buildConfigurations: '构建配置', pipelines: '流水线', builds: '构建历史',
          artifacts: '构建制品', registry: '镜像仓库', environments: '环境', targets: '运行目标', containers: '容器', containerHealth: '容器与健康', deployments: '部署',
          routes: '应用路由', security: '策略与证据', projectMembers: '项目成员', credentials: '集成与凭据', projectSettings: '项目设置',
        },
        shell: { organization: '组织', project: '项目', overview: '控制台总览', projectSpace: '项目空间', operationCenter: '运行与可观测', governanceCenter: '安全与治理', projectWorkbench: '项目工作台', account: '账户与会话', logout: '退出登录' },
        search: {
          open: '搜索', title: '搜索资源', placeholder: '搜索项目、应用、环境、运行目标或主机', minimum: '至少输入 2 个字符', empty: '没有找到可访问的资源', truncated: '结果较多，请输入更具体的关键词。', project: '项目',
          types: { project: '项目', application: '应用', environment: '环境', runtimeTarget: '运行目标', managedHost: '主机' },
        },
        overview: {
          subtitle: '从项目到运行目标，掌握当前交付与基础设施状态。', enterProjects: '进入项目空间',
          projects: '项目', applications: '应用', targets: '运行目标', containers: '容器', deployments: '部署记录', health: '运行健康',
          recentDeployments: '最近部署', recentProjects: '最近项目', recentActivity: '最近活动', allProjects: '全部项目',
          activeDeployments: '进行中的部署', failedRecords: '{{count}} 个失败记录', noDeployments: '还没有部署记录',
          quickStart: '首次部署', continueSetup: '继续配置', createProject: '创建项目', addApplication: '添加应用', connectTarget: '连接运行目标', startDeployment: '发起部署',
        },
        host: {
          title: '主机详情', back: '返回主机', disable: '禁用主机', rotate: '轮换证书', connection: '连接与身份', runtime: '运行资源', activity: '最近活动', targets: '绑定运行目标',
        },
        auth: {
          login: '登录 OwnDock',
          loginHint: '管理应用部署与运行状态',
          email: '邮箱',
          password: '密码',
          submit: '登录',
          storyTitle: '从代码到上线', storyLead: '连接 Git 仓库，构建镜像，部署应用，随时查看日志和运行状态。',
          immutableRelease: '版本可追溯', deployRecover: '部署、重试与回滚', accessAudit: '项目权限与审计', firstInstall: '首次安装？', initializeOwner: '初始化 Owner', forgotPassword: '忘记密码？', useResetLink: '使用 Owner 或运维人员提供的重置链接',
          setupStoryTitle: '建立你的 OwnDock 控制面。', setupStoryLead: '初始化只执行一次：创建 Organization、Owner 与第一个安全会话。',
          tokenSafety: 'Bootstrap Token 仅发送给同源 OwnDock API，不会写入浏览器存储。', setupTitle: '初始化 OwnDock', setupHint: '使用服务端配置的 Bootstrap Token 创建首个 Owner。',
          organizationName: '组织名称', ownerName: 'Owner 姓名', ownerNamePlaceholder: '请输入姓名', ownerEmail: 'Owner 邮箱', ownerPassword: 'Owner 密码', confirmPassword: '确认密码', passwordMismatch: '两次输入的密码不一致', createOwner: '创建 Owner', alreadyInitialized: '已经初始化？', backToLogin: '返回登录', validatingSession: '正在验证会话…', setupFailed: '无法完成初始化', connectionFailed: '无法连接 OwnDock API', protectionUnavailableHint: '系统正在恢复请求保护，请在 {{seconds}} 秒后重试。', rateLimitedHint: '登录尝试过多，请在 {{seconds}} 秒后重试。', ssoSubmit: '使用 {{provider}} 登录', orLocalAccount: '或使用 OwnDock 账号', ssoAccountNotProvisioned: '此账号尚未加入 OwnDock，请联系管理员。', ssoCancelled: '单点登录已取消。', ssoUnavailable: '单点登录暂时不可用，请稍后重试或使用 OwnDock 账号。', ssoFailed: '单点登录失败，请重新尝试。',
        },
      },
    },
    'en-US': {
      translation: {
        common: { retry: 'Retry', requestId: 'Request ID', all: 'All', details: 'Details', pageLoadFailed: 'Page failed to load', returnToConsole: 'Return to console', loadingPage: 'Loading page…' },
        compat: { unavailable: 'Unable to verify backend compatibility', incompatible: 'Web and API versions are incompatible', detail: 'This Web supports API {{web}}, but the backend reports {{api}}. Upgrade or roll back one side.', notReported: 'not reported (possibly an older backend)' },
        locale: { label: 'Language', chinese: '中文', english: 'English', saveFailed: 'Could not save language' },
        nav: {
          workspace: 'Workspace', operations: 'Operations & observability', governance: 'Governance & admin', overview: 'Operations overview', projects: 'Projects', cicd: 'CI/CD overview', terminal: 'Terminal', templates: 'Template management', hosts: 'Hosts', opsTools: 'Diagnostics', monitoring: 'Monitoring', slos: 'Service objectives', logs: 'Logs', traces: 'Traces', alerts: 'Alerts', members: 'Members & invitations', audit: 'Audit events', settings: 'Organization settings', projectApplications: 'Application delivery', projectArtifacts: 'Build & images', projectRuntime: 'Runtime resources', projectManagement: 'Project management',
          projectOverview: 'Project overview', applications: 'Applications', releases: 'Releases', repositories: 'Repositories', buildConfigurations: 'Build configurations', pipelines: 'Pipelines', builds: 'Build history',
          artifacts: 'Artifacts', registry: 'Registry', environments: 'Environments', targets: 'Runtime targets', containers: 'Containers', containerHealth: 'Containers & health', deployments: 'Deployments',
          routes: 'Application routes', security: 'Policies & evidence', projectMembers: 'Project members', credentials: 'Integrations & credentials', projectSettings: 'Project settings',
        },
        shell: { organization: 'Organization', project: 'Project', overview: 'Control overview', projectSpace: 'Project space', operationCenter: 'Operations & observability', governanceCenter: 'Security & governance', projectWorkbench: 'Project workbench', account: 'Account & sessions', logout: 'Sign out' },
        search: {
          open: 'Search', title: 'Search resources', placeholder: 'Search projects, applications, environments, runtime targets, or hosts', minimum: 'Enter at least 2 characters', empty: 'No accessible resources found', truncated: 'More results are available. Use a more specific query.', project: 'Project',
          types: { project: 'Project', application: 'Application', environment: 'Environment', runtimeTarget: 'Runtime target', managedHost: 'Host' },
        },
        overview: {
          subtitle: 'Understand delivery and infrastructure health from projects to runtime targets.', enterProjects: 'Open project space',
          projects: 'Projects', applications: 'Applications', targets: 'Runtime targets', containers: 'Containers', deployments: 'Deployments', health: 'Runtime health',
          recentDeployments: 'Recent deployments', recentProjects: 'Recent projects', recentActivity: 'Recent activity', allProjects: 'All projects',
          activeDeployments: 'Active deployments', failedRecords: '{{count}} failed records', noDeployments: 'No deployments yet',
          quickStart: 'First deployment', continueSetup: 'Continue setup', createProject: 'Create project', addApplication: 'Add application', connectTarget: 'Connect runtime target', startDeployment: 'Start deployment',
        },
        host: {
          title: 'Host details', back: 'Back to hosts', disable: 'Disable host', rotate: 'Rotate certificate', connection: 'Connection & identity', runtime: 'Runtime resources', activity: 'Recent activity', targets: 'Bound runtime targets',
        },
        auth: {
          login: 'Sign in to OwnDock',
          loginHint: 'Continue to application delivery and runtime targets',
          email: 'Email',
          password: 'Password',
          submit: 'Sign in',
          storyTitle: 'From code to production', storyLead: 'Connect Git, build images, deploy services and track their health.',
          immutableRelease: 'Immutable releases', deployRecover: 'Deploy, retry, and roll back', accessAudit: 'Project access and audit', firstInstall: 'First installation?', initializeOwner: 'Initialize Owner', forgotPassword: 'Forgot password?', useResetLink: 'Use a reset link from your Owner or operator',
          setupStoryTitle: 'Establish your OwnDock control plane.', setupStoryLead: 'Bootstrap runs once to create the Organization, Owner, and first secure session.',
          tokenSafety: 'The Bootstrap Token is sent only to the same-origin OwnDock API and is never stored by the browser.', setupTitle: 'Initialize OwnDock', setupHint: 'Create the first Owner with the server-configured Bootstrap Token.',
          organizationName: 'Organization name', ownerName: 'Owner name', ownerNamePlaceholder: 'Enter your name', ownerEmail: 'Owner email', ownerPassword: 'Owner password', confirmPassword: 'Confirm password', passwordMismatch: 'The passwords do not match', createOwner: 'Create Owner', alreadyInitialized: 'Already initialized?', backToLogin: 'Back to sign in', validatingSession: 'Validating session…', setupFailed: 'Could not initialize OwnDock', connectionFailed: 'Could not connect to the OwnDock API', protectionUnavailableHint: 'Request protection is recovering. Try again in {{seconds}} seconds.', rateLimitedHint: 'Too many sign-in attempts. Try again in {{seconds}} seconds.', ssoSubmit: 'Continue with {{provider}}', orLocalAccount: 'or use an OwnDock account', ssoAccountNotProvisioned: 'This account has not been added to OwnDock. Contact an administrator.', ssoCancelled: 'Single sign-on was cancelled.', ssoUnavailable: 'Single sign-on is temporarily unavailable. Try again or use an OwnDock account.', ssoFailed: 'Single sign-on failed. Try again.',
        },
      },
    },
  },
})

export function getApiLanguage() {
  return i18n.resolvedLanguage === 'zh-CN' ? 'zh-CN' : 'en-US'
}

export async function changeAppLanguage(locale: AppLocale) {
  sessionStorage.setItem('owndock.locale', locale)
  await i18n.changeLanguage(locale)
}

export default i18n
