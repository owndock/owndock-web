![OwnDock — Build. Deploy. Observe.](docs/assets/banner.png)

# OwnDock Web

[English](README.md) · [简体中文](README_CN.md) · [文档](https://github.com/owndock/owndock/blob/main/docs/README.md) · [Community RC](https://github.com/owndock/owndock-web/releases) · [Server](https://github.com/owndock/owndock)

[![CI](https://github.com/owndock/owndock-web/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/owndock/owndock-web/actions/workflows/verify.yml)
[![Release](https://github.com/owndock/owndock-web/actions/workflows/release.yml/badge.svg)](https://github.com/owndock/owndock-web/actions/workflows/release.yml)

OwnDock 的 Web 控制台。跟踪一次 Git 提交从构建到上线的全过程，在同一工作空间查看服务状态和回滚版本。

![运行总览与服务拓扑](docs/assets/overview.png)

**UI 2.7** 在搜索中选中应用，按 Shift + Enter 直达工作台。资源趋势可定位 CPU 和内存占用最高的实例并查看日志，容器列表支持本页异常优先排序。

*截图均来自实际控制台，使用模拟数据。*

## 本地开发

使用 Node.js 22.12–24.x 和 npm 10+。先在 8000 端口[启动 API](https://github.com/owndock/owndock/blob/main/docs/engineering/development.md)，再运行

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

打开 Vite 输出的地址，在后端配置中允许这个浏览器来源。详见[本地开发](docs/development.md)和[生产部署](docs/PRODUCTION_OPERATIONS.md)。

根据提示选择项目。点击顶栏星标收藏常用页面，点击侧栏底部按钮切换图标模式。查看[导航说明](docs/INFORMATION_ARCHITECTURE.md)。

## 系统架构

```mermaid
flowchart LR
  UI[Web Console] --> API[OwnDock API]
  Git[GitHub / GitLab] -->|Webhook| API
  API --> DB[(MongoDB)]
  API -->|Build job| Worker[Build Worker]
  Git -->|Source| Worker
  Worker -->|Push| Registry[OCI Registry]
  API -->|Deploy| Agent[Host Agent]
  Agent --> Docker[Docker Engine]
  Registry -->|Image| Docker
  Docker -.->|Telemetry| Obs[Prometheus / Loki]
  API -->|Query| Obs
  classDef control fill:#13375c,stroke:#4acfff,color:#fff
  classDef runtime fill:#0b4049,stroke:#47dfc7,color:#fff
  class UI,API,Worker control
  class Agent,Docker,Obs runtime
```

<details>
<summary>浏览控制台 · 8 张截图</summary>

### Git 快速部署

多服务仓库可填写 `services/api/Dockerfile`，并选择 `services/api` 作为构建目录。如果 COPY 需要读取公共文件，请保留根目录 `.`。构建前请核对分支和部署目标。

维护者在流水线页选择应用，指定已接入的 Git 仓库、分支、Dockerfile、镜像地址和一台或两台不同的就绪 Agent 主机。确认后保存流水线并立即构建。之后该流水线每次构建成功都会更新所选开发环境。组织所有者可在「系统巡检」查看节点余量和异常项。

![Git 快速部署向导](docs/assets/quick.png)

### 流水线

查看 Git 分支、检查步骤、镜像地址和自动部署目标数。

![流水线](docs/assets/pipeline.png)

### 构建详情

查看阶段进度，点击当前或失败阶段筛选日志。

![构建详情](docs/assets/delivery.png)

### 应用工作台

切换环境，查看最近更新的部署，对照请求延迟、CPU、内存和网络趋势，打开相关日志。

![应用工作台](docs/assets/applications.png)

### 容器管理

按状态筛选容器，再按名称、ID 或镜像查找当前页的容器。按需查看近一小时的指标，或开启每 30 秒刷新。

![容器与健康](docs/assets/containers.png)

### 全局搜索

按 Ctrl+K 或 ⌘K 搜索菜单，或输入至少两个字符，按项目、应用、环境、运行目标和主机筛选。用方向键选择，按回车打开。

![全局搜索](docs/assets/search.png)

### 灾备中心

查看平台和双节点状态。备份与恢复、流量与负载均衡各有独立入口。

![灾备中心](docs/assets/monitoring.png)

### 诊断工具

检查镜像、运行目标和应用地址，查看历史诊断结果。

![诊断工具](docs/assets/tools.png)

</details>

[前端开发](docs/development.md) · [设计规范](DESIGN.md) · [API 契约](contracts/README.md) · [交付验收](docs/DELIVERY_ACCEPTANCE.md)
