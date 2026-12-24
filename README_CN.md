![OwnDock — Build. Deploy. Observe.](docs/assets/banner.png)

# OwnDock Web

[English](README.md) · [简体中文](README_CN.md) · [文档](https://github.com/owndock/owndock/blob/main/docs/README.md) · [Community RC](https://github.com/owndock/owndock-web/releases) · [Server](https://github.com/owndock/owndock)

[![CI](https://github.com/owndock/owndock-web/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/owndock/owndock-web/actions/workflows/verify.yml)
[![Release](https://github.com/owndock/owndock-web/actions/workflows/release.yml/badge.svg)](https://github.com/owndock/owndock-web/actions/workflows/release.yml)

OwnDock 的 Web 控制台。跟踪一次 Git 提交从构建到上线的全过程，在同一工作空间查看服务状态和回滚版本。

![交付总览](docs/assets/overview.png)

*截图来自实际 Web 控制台，使用模拟演示数据。*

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
<summary>浏览控制台 · 5 张截图</summary>

### 交付流程

![交付流程](docs/assets/delivery.png)

### 流水线配置

![流水线配置](docs/assets/pipeline.png)

### 应用管理

![应用管理](docs/assets/applications.png)

### 服务监控

![服务监控](docs/assets/monitoring.png)

### 诊断工具

![诊断工具](docs/assets/tools.png)

</details>

[前端开发](docs/development.md) · [设计规范](DESIGN.md) · [API 契约](contracts/README.md) · [交付验收](docs/DELIVERY_ACCEPTANCE.md)
