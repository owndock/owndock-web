# OwnDock Web

OwnDock Web is the browser console for OwnDock. It is a standalone React application that consumes the versioned OwnDock `/api/v1` contract.

Product, architecture, API-coverage, and ChatGPT handoff documentation starts at [`docs/README.md`](docs/README.md). For a new conversation or engineer, use [`docs/CHATGPT_APP_CONTEXT.md`](docs/CHATGPT_APP_CONTEXT.md) as the self-contained context package.

## Navigation

Use the star in the sidebar to pin or unpin the current menu item and open up to five recently visited sections. Shortcuts follow the selected project and respect your current permissions. The browser stores menu identifiers separately for each user and workspace.

## Requirements

- Node.js 22.12–24.x
- npm 10+
- OwnDock API on `http://127.0.0.1:8000` by default

## Development

```bash
npm ci
npm run dev
```

Set `OWNDOCK_API_URL` to point the Vite proxy at another local API server. The browser still uses same-origin `/api/v1` requests.

The OwnDock server validates browser origins before the proxied request reaches a handler. Its local configuration must therefore include the exact Vite origin:

```yaml
server:
  http:
    cors_allowed_origins:
      - http://127.0.0.1:5173
```

Do not replace this with a wildcard. Use the exact hostname and port opened in the browser; `localhost` and `127.0.0.1` are different origins.

## Verification

```bash
npm run check
npm run build
npm run contract:check
npm run test:e2e:hermetic
npm run test:e2e:visual
```

The production container is also a required gate:

```bash
docker build \
  --build-arg VERSION=0.0.0-test \
  --build-arg COMMIT=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa \
  --build-arg BUILD_TIME=2026-10-03T00:00:00Z \
  --tag owndock-web:test .
npm run test:container
```

It uses digest-pinned Node and Nginx stages, runs Nginx as a non-root user, and exposes `/release.json` for immutable version/commit/OpenAPI identity and health checks. Protected SemVer tags build and sign the multi-architecture `ghcr.io/owndock/owndock-web` digest; stable tags additionally require the matching stable backend Release and its signed production-evidence assets.

The checked-in API snapshot lives in `contracts/`. Run `npm run api:generate` after deliberately updating it, then update `contracts/manifest.json`. CI verifies both the SHA-256 checksum and byte-for-byte generated TypeScript output.

With a bootstrapped OwnDock API running, the live browser smoke test creates a uniquely named Project and verifies server-side session revocation:

```bash
OWNDOCK_E2E_EMAIL='owner@example.com' \
OWNDOCK_E2E_PASSWORD='your-local-test-password' \
PLAYWRIGHT_CHANNEL='chrome' \
npm run test:e2e:live
```

Omit `PLAYWRIGHT_CHANNEL` when using the Chromium binary installed by Playwright.

To validate a completely fresh installation against the adjacent OwnDock backend repository, Docker, Go, and all Playwright browser dependencies must be available:

```bash
PLAYWRIGHT_CHANNEL='chrome' npm run test:e2e:disposable:stack
```

The runner builds an isolated backend image, creates random temporary secrets, starts a private MongoDB Replica Set, uses independent random loopback ports, and destroys its containers, volumes, image tag, and secrets on exit. Set `OWNDOCK_BACKEND_DIR` when the backend is not at `$GOPATH/src/owndock`. Omit `PLAYWRIGHT_CHANNEL` in Linux CI. The cross-browser visual suite uses reviewed Linux baselines for Chromium, Firefox, and WebKit; update them only inside the matching official Playwright Linux image after intentional UI review.

## Security

The current backend uses an opaque Bearer session. The browser keeps it in `sessionStorage`, so it is cleared when the tab closes. Tokens, secret values, terminal payloads, and request bodies must never be logged or sent to client-side error monitoring.

Production image/release identity, CSP, same-origin reverse proxy, WSS/SSE handling, cache policy, privacy-safe frontend observability, upgrade/rollback, and disaster recovery are documented in [`docs/PRODUCTION_OPERATIONS.md`](docs/PRODUCTION_OPERATIONS.md). Hardened Nginx main/server configurations are available under [`deploy/`](deploy/).
