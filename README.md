![OwnDock — Build. Deploy. Observe.](docs/assets/banner.png)

# OwnDock Web

[English](README.md) · [简体中文](README_CN.md) · [Guides](https://github.com/owndock/owndock/blob/main/docs/README.md) · [Community RC](https://github.com/owndock/owndock-web/releases) · [Server](https://github.com/owndock/owndock)

[![CI](https://github.com/owndock/owndock-web/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/owndock/owndock-web/actions/workflows/verify.yml)
[![Release](https://github.com/owndock/owndock-web/actions/workflows/release.yml/badge.svg)](https://github.com/owndock/owndock-web/actions/workflows/release.yml)

The browser console for OwnDock. Follow a Git commit from build to deployment, inspect a service, and roll back from the same workspace.

![Delivery overview](docs/assets/overview.png)

*Captured in the Web console with synthetic demo data.*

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
<summary>Explore the console · 5 screenshots</summary>

### CI/CD

![CI/CD](docs/assets/delivery.png)

### Pipeline settings

![Pipeline settings](docs/assets/pipeline.png)

### Applications

![Applications](docs/assets/applications.png)

### Monitoring

![Monitoring](docs/assets/monitoring.png)

### Diagnostics

![Diagnostics](docs/assets/tools.png)

</details>

[Web development](docs/development.md) · [Design system](DESIGN.md) · [API contract](contracts/README.md) · [Testing](docs/DELIVERY_ACCEPTANCE.md)
