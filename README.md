![OwnDock — Build. Deploy. Observe.](docs/assets/banner.png)

# OwnDock Web

[English](README.md) · [简体中文](README_CN.md) · [Guides](https://github.com/owndock/owndock/blob/main/docs/README.md) · [Community RC](https://github.com/owndock/owndock-web/releases) · [Server](https://github.com/owndock/owndock)

[![CI](https://github.com/owndock/owndock-web/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/owndock/owndock-web/actions/workflows/verify.yml)
[![Release](https://github.com/owndock/owndock-web/actions/workflows/release.yml/badge.svg)](https://github.com/owndock/owndock-web/actions/workflows/release.yml)

The browser console for OwnDock. Follow a Git commit from build to deployment, inspect a service, and roll back from the same workspace.

![Operations overview and service topology](docs/assets/overview.png)

**UI 2.7** opens an application workspace from search with Shift + Enter. Compare CPU and memory usage, inspect instance logs, or sort containers on the current page by health.

*All screenshots show the actual console with synthetic data.*

## Run locally

Use Node.js 22.12–24.x and npm 10+. Start the [API](https://github.com/owndock/owndock/blob/main/docs/engineering/development.md) on port 8000, then run

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Open the URL printed by Vite. Allow that exact browser origin in the API configuration. See [development](docs/development.md) and [production deployment](docs/PRODUCTION_OPERATIONS.md).

Choose a project when prompted. Use the star to pin a page and the sidebar footer to switch to icons. [Navigation guide](docs/INFORMATION_ARCHITECTURE.md)

## Architecture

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
<summary>Explore the console · 8 screenshots</summary>

### Quick Git deployment

For a monorepo, enter a path such as `services/api/Dockerfile`. Use `services/api` as the build context, or keep `.` if COPY needs shared files. Review the branch and destinations before starting.

On the Pipelines page, maintainers select an application, connected Git repository, branch, Dockerfile, image repository and one or two distinct ready Agent hosts. Confirm to save the pipeline and start a build. Each successful build updates the selected development environment. Organization owners can review node capacity and failures under System checks.

![Quick Git deployment wizard](docs/assets/quick.png)

### Pipelines

Review the Git ref, checks, image repository and automatic deployment targets.

![Pipelines](docs/assets/pipeline.png)

### Build details

Track stage progress and jump to the active or failed stage to filter its logs.

![Build details](docs/assets/delivery.png)

### Application workspace

Switch environments to check the latest deployment update, compare latency with CPU, memory and network trends, and open related logs.

![Application workspace](docs/assets/applications.png)

### Containers

Filter containers by state, then narrow the current page by name, ID or image. Open the last hour of metrics on demand or enable a 30-second refresh.

![Container health](docs/assets/containers.png)

### Global search

Press Ctrl+K or ⌘K to find a menu, or enter at least two characters to search projects, applications, environments, runtime targets and hosts. Use the arrow keys and Enter to open a result.

![Global search](docs/assets/search.png)

### Disaster recovery

Check platform and node health. Manage backups and traffic in separate views.

![Disaster recovery](docs/assets/monitoring.png)

### Diagnostics

Check images, deployment targets and application endpoints, then review previous results.

![Diagnostics](docs/assets/tools.png)

</details>

[Web development](docs/development.md) · [Design system](DESIGN.md) · [API contract](contracts/README.md) · [Testing](docs/DELIVERY_ACCEPTANCE.md)
