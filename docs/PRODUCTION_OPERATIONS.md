# OwnDock Web production operations

Last reviewed: 2026-10-03.

## Deployment boundary

Serve the generated `dist/` directory and proxy `/api/` to the OwnDock Server on the same public origin. The checked-in `deploy/nginx.conf` is a hardened reference for the static tier. Replace the internal upstream name with the deployment's service discovery name; do not expose Prometheus, Loki, MongoDB, BuildKit, Docker, or Agent endpoints to the browser. An optional Grafana link may be shown only to Organization Owners; Grafana must sit behind its own administrator SSO/IAP and the link must never carry an OwnDock token.

TLS must terminate at the public load balancer or reverse proxy. That layer owns certificate rotation and `Strict-Transport-Security`; enable HSTS only after every subdomain included by the policy is HTTPS-ready. Preserve `Host`, `Origin`, `X-Forwarded-Proto`, and client address headers. WebSocket upgrade must be enabled only for the terminal connect path, while the Logs SSE path must disable response buffering.

The frontend CSP permits same-origin scripts and connections plus `wss:` terminal connections. Ant Design currently requires inline style attributes, so `style-src 'unsafe-inline'` is the sole intentional relaxation. Do not add `unsafe-eval`, third-party script hosts, remote fonts, analytics, or broad wildcard connection sources.

## Cache and source-map policy

- Hashed `/assets/*` files: `public, max-age=31536000, immutable`.
- `index.html` and SPA fallbacks: never immutable; revalidate on every navigation.
- API responses: the OwnDock Server supplies `no-store`; the proxy must not override or cache them.
- Production source maps are disabled. Debug symbols may be built in an isolated release job, access-controlled there, and must never include environment files, tokens, request bodies, log events, or terminal data.

`npm run build` executes type checking, lint, unit tests, a production build, and per-asset budgets. CI separately verifies that the reviewed OpenAPI snapshot and generated client are byte-consistent.

The repository ships a multi-stage, digest-pinned `Dockerfile`: Node 22.23.2 builds the assets and Nginx 1.30.5 serves them as the unprivileged `nginx` user on port 8080. A production image requires immutable release metadata:

```bash
docker build \
  --build-arg VERSION=1.2.3 \
  --build-arg COMMIT=<full-lowercase-git-sha> \
  --build-arg BUILD_TIME=2026-10-03T00:00:00Z \
  --tag owndock-web:1.2.3 .
npm run test:container
```

The build writes `/release.json` with schema `1.0.0`, version, commit, UTC build time, accepted API contract major and the SHA-256 of the reviewed OpenAPI snapshot. Nginx serves it with `no-store`; the image health check uses the same endpoint. CI starts the real image and verifies the non-root identity, health, SPA fallback, CSP/frame/cache headers, manifest identity and absence of production source maps.

## Immutable release workflow

A protected `vMAJOR.MINOR.PATCH[-prerelease]` tag runs the complete Web gates, starts a single-architecture image carrying the exact release version and commit through the real-container checks, then builds `linux/amd64` and `linux/arm64` images by digest. It emits SBOM and provenance, signs the immutable digest with the release workflow's OIDC identity, and only then promotes the exact SemVer image tag. The workflow publishes `WEB_IMAGE.txt`, `/release.json`, their exact `SHA256SUMS`, and offline-verifiable Sigstore bundles; it never publishes `latest` or rewrites a SemVer tag to another digest. These three unsigned source manifests are created only in clean existing directories through exclusive non-following file descriptors, synced before use, and revalidated for path, inode, mode and metadata stability. The bundle generator accepts only the fixed Web image repository, an immutable digest, the exact release schema and the requested version/commit, so shell redirection or a permissive copy cannot silently replace release identity.

Stable Web tags fail closed unless `owndock/owndock` already has the same non-draft, non-prerelease backend tag. The Web release job does not trust asset names alone: it verifies the backend workflow signature over `COMMUNITY_SHA256SUMS`, checks the exact backend evidence verifier and container manifest against that signed checksum, verifies the production bundle and receipt against the configured independent reviewer identity, resolves the backend tag to its commit, and reruns the signed verifier against the exact Server digest. This prevents a production-labeled Web release from preceding the customer-equivalent backend evidence gate or accepting replaced same-name assets. A prerelease Web tag remains independently usable with a compatible API 1.x backend and is always marked as a GitHub pre-release. If the stable backend Release finishes after the Web tag workflow, rerun `Release Web` manually with the existing immutable tag; the workflow still refuses to replace an existing Web Release or image digest.

Configure `OWNDOCK_PRODUCTION_EVIDENCE_CERTIFICATE_IDENTITY` and `OWNDOCK_PRODUCTION_EVIDENCE_CERTIFICATE_OIDC_ISSUER` as variables in the Web repository's protected `release` environment. Their values must match the independent signer accepted by the backend release environment. They are public identity constraints, not signing credentials; never replace them with a wildcard or regular expression.

Run manual recovery from the exact release tag using the same release_tag input. Branch dispatches fail before signing so the installer can verify the exact tag identity.

## Upgrade and rollback

1. Back up the deployed image digest, `/release.json`, runtime configuration, CSP/proxy configuration, and the previous `index.html`. The Web tier has no database and no user-authored persistent state to back up.
2. Verify the target Web against the target API's `GET /api/v1/meta/version`. Current Web accepts API contract major `1` and fails closed on an incompatible or unavailable handshake.
3. Verify `WEB_IMAGE.txt` and its Sigstore bundle, deploy the immutable image digest, then switch traffic atomically. Never deploy by a mutable tag or overwrite hashed assets in place.
4. Run authenticated smoke journeys for login/session revocation, Overview, Monitoring, Logs historical/live, Alerts, Artifact evidence, and constrained Terminal WSS.
5. Roll back by restoring the previous immutable Web image and proxy configuration. If the backend contract major changed incompatibly, roll back the API and Web as one release unit.

## Frontend observability and privacy

Use only aggregate route performance, availability, Web Vitals, build version, and opaque correlation IDs. Before export, drop Authorization/Cookie headers, URLs containing one-time IDs where applicable, form values, API bodies, log lines, terminal bytes, secrets, key references, repository URLs, and user identifiers. Error monitoring must not record DOM text or replay sessions on Logs, Terminal, Security, Credentials, Builds, or Artifact evidence screens.

Alert on asset load failures, compatibility-handshake failure rate, API 5xx/429 rate by reviewed route template, SSE reconnect/overflow state, and WSS close-code categories. Do not treat provider-unavailable responses as zero or healthy.

## Disaster recovery

The Web tier is rebuilt from the repository lockfile and reviewed contract snapshot. Recovery inputs are the immutable Web image (or build source), public TLS/proxy configuration, DNS/load-balancer configuration, and backend service location. No browser session or one-time token is recoverable by design. After recovery, invalidate any partially exposed one-time Build/Agent/Terminal credentials through the backend and rerun the smoke journeys above.
