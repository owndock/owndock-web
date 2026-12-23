# OwnDock / OwnDock Web — ChatGPT context package

Use this document as the primary context for future OwnDock product, Web, and API work. It supersedes informal assumptions from earlier conversations. Never infer that a production-shaped prototype is backed by a real API.

## 1. Project identity

OwnDock is a self-hosted application delivery and operations platform for small and medium-sized teams without a dedicated platform-engineering department. Its primary users are developers, technical owners, platform operators, and security reviewers who need to build, release, run, observe, and troubleshoot applications without routinely logging into hosts over SSH.

Product line: **Own your apps. Run them anywhere.**

The desired Web product is an **All-in-One Ops Web**, not merely a deployment dashboard. The complete user loop is:

```text
detect a risk → identify the affected service → inspect metrics and change history
→ inspect correlated logs/evidence → take a constrained audited action → verify recovery
```

## First release acceptance

Source builds start from Git repositories only. Users choose a branch, tag or commit and can trigger a build manually or by webhook. Existing OCI images remain a separate deployment option.

Verify the following on a clean installation with a real sample service. Record the commit, image digest, deployment and outcome for each run.

- [x] Sign in, create a project and connect a Git repository.
- [x] Connect an independently deployed OCI registry and configure a pipeline in the Web console.
- [x] Push a commit and verify automatic build, image push and deployment to the selected development host.
- [x] Access the application by domain name and inspect build and runtime logs.
- [x] Verify request count, error rate, latency, CPU and memory using real traffic.
- [x] Push a second commit and verify the new version is serving traffic.
- [x] Trigger a controlled failed release, verify the alert notification and restore the previous version.

See the [local acceptance report](DELIVERY_ACCEPTANCE.md) and [run evidence](delivery-evidence.json). No Docker commands were needed for application delivery. The isolated infrastructure was provisioned separately. The local Git hook used signed GitHub-format push events and the test SMTP receiver stayed local.

## 2. Repositories and responsibilities

| Repository | Path | Responsibility |
| --- | --- | --- |
| OwnDock Web | `owndock-web/` | New browser console; active frontend target |
| OwnDock backend | `owndock/` | Go control plane, Agent, Workers, OpenAPI and backend documentation |

The Web builds from its own [contract snapshot](../contracts/openapi.yaml). Use `npm run contract:check` to verify its checksum, generated types and operation coverage. The backend owns `api/openapi.yaml`.

## 3. Product boundaries and non-negotiable principles

1. Project is the authorization and isolation boundary for applications, source, builds, releases, environments, targets, deployments, routes, policies, and credentials.
2. Managed Host is an Organization resource. A Project uses it only through an explicit Runtime Target binding; project access does not imply host-terminal access.
3. Release identity is an immutable OCI digest. Mutable tags are not deployment identity.
4. Stored credentials are never returned. Show newly issued one-time credentials only in their issuance flow. Keep them out of logs and persistent browser storage.
5. Terminal and diagnostic tools use fixed targets, typed operations, RBAC, time limits, and audit. The Web must not become an arbitrary SSH, Docker API, or shell proxy.
6. Monitoring answers “is it healthy?”, Logs answer “what happened?”, Alerts answer “what needs human action?”, and Audit answers “who changed what?”. They cross-link but remain separate concepts.
7. Every abnormal state should include severity, concrete evidence, affected scope, first/last occurrence, ownership, related changes, and the next safe action.
8. UI must distinguish real API data, unavailable data, insufficient permission, stale data, and demo data. Never convert missing telemetry into a green zero.
9. `zh-CN` and `en-US` are first-class. IDs, code values, user resource names, raw technical logs, Git refs, digests, and audit action codes are not translated.
10. The product is pre-release. Implemented code is not automatically production-certified; customer-equivalent evidence and the backend support matrix remain authoritative.

## 4. Domain model

```text
Installation
└── Organization
    ├── Users / Invitations / Sessions
    ├── Built-in and organization templates
    ├── Managed Hosts
    │   ├── Agent Identities
    │   ├── Runtime Inventory
    │   └── Host Terminal Sessions
    └── Projects
        ├── Members
        ├── Source Repositories / Credentials
        ├── Internal OCI Registry (`projects/<project-id>/...`)
        ├── Applications
        │   ├── Build Configurations → Builds → Artifacts
        │   └── Releases
        ├── Environments
        ├── Runtime Targets
        ├── Application Routes
        ├── Deployment / Signature / Vulnerability Policies
        ├── Deployments
        ├── Verified Containers / Health
        └── Container Terminal Sessions
```

An Application is the stable business/service boundary; a Container is ephemeral runtime state and remains a separate experience. Container health is part of Containers and feeds Monitoring/Alerts rather than becoming a duplicate menu. A Build creates an Artifact. An Artifact can become a Release. A Deployment applies one immutable Release to one Environment and Runtime Target. ApplicationRoute is the explicit ingress boundary; a running container alone does not prove public traffic is ready.

## 5. Code and workflows

- The router lives in `src/app/router`. The shell and [navigation guide](INFORMATION_ARCHITECTURE.md) describe organization and project scope.
- `src/modules/projects/ProjectResourcesPage.tsx` selects the project page. Resource components share layout and display helpers. The organization overview reads the aggregate endpoint.
- Only development environments support automatic deployment. Production deployments, retries and rollbacks require a different authorized reviewer.
- The project container list exposes start, stop and restart for verified containers on compatible online Agents. The built-in Registry supports preview and confirmed tag cleanup. Rules are browser-local and do not schedule jobs.
- See the [capability matrix](BACKEND_CAPABILITY_MATRIX.md) for feature boundaries and [open work](TODO.md) for remaining validation.

## 6. Verification and operations

Use the [development guide](../README.md) to install dependencies and run the Web. Run `npm run build`, `npm run contract:check` and `npm run test:e2e:hermetic` after changes. Keep [local demo instructions](LOCAL_CICD_DEMO.md) separate from [production operations](PRODUCTION_OPERATIONS.md).

The API uses stable error codes and request IDs. Keep the exact browser origin allowlist and same-origin terminal ticket flow. Do not forward session tokens to Grafana or include secrets in logs, telemetry or support bundles. The backend repository documents the full rules in `docs/browser-api-security.md`, `docs/terminal-sessions.md` and `SECURITY.md`.
