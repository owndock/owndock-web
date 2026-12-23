import { readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const load = (value) => readFile(path.join(root, value), 'utf8')
const fail = (message) => {
  throw new Error(`release supply-chain check failed: ${message}`)
}

const [releaseWorkflow, verifyWorkflow, dockerfile, releaseManifestWriter] = await Promise.all([
  load('.github/workflows/release.yml'),
  load('.github/workflows/verify.yml'),
  load('Dockerfile'),
  load('tools/write-release-manifest.mjs'),
])

const actions = [...`${releaseWorkflow}\n${verifyWorkflow}`.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)(?:\s+#.*)?$/gm)]
  .map((match) => match[1])
if (actions.length === 0) fail('no GitHub Actions were found')
for (const action of actions) {
  if (!/^[^@]+@[0-9a-f]{40}$/.test(action)) fail(`action is not pinned by full commit: ${action}`)
}

const bases = [...dockerfile.matchAll(/^FROM\s+(?:--platform=\$BUILDPLATFORM\s+)?([^\s]+)(?:\s+AS\s+\w+)?$/gim)]
  .map((match) => match[1])
const stages = dockerfile.match(/^[ \t]*FROM[ \t]+/gim) ?? []
if (stages.length !== 2 || bases.length !== stages.length || bases.some((base) => !/@sha256:[0-9a-f]{64}$/.test(base))) {
  fail('both production image stages must use immutable digests')
}
if (!dockerfile.includes('USER nginx') ||
    !dockerfile.includes('http://127.0.0.1:8080/release.json')) {
  fail('production image must remain non-root and health checked')
}

for (const required of [
  'environment: release',
  'provenance: mode=max',
  'sbom: true',
  'github.workflow_ref',
  'Start and verify the exact release container',
  'Verify the matching backend production release',
  'COMMUNITY_SHA256SUMS.sigstore.json',
  'PRODUCTION_EVIDENCE.sigstore.json',
  'PRODUCTION_EVIDENCE_VERIFICATION.sigstore.json',
  'verify-production-evidence',
  '-candidate-commit "${backend_commit}"',
  '-server-image "${server_image}"',
  '--offline',
  'push-by-digest=true',
  'tools/release-artifacts.mjs image',
  'tools/release-artifacts.mjs bundle',
]) {
  if (!releaseWorkflow.includes(required)) fail(`release invariant is missing: ${required}`)
}
if (/owndock-web:latest|--tag\s+latest|tags?:\s+latest/.test(releaseWorkflow)) {
  fail('mutable latest tag is forbidden')
}
if (releaseWorkflow.includes('--certificate-identity-regexp')) {
  fail('certificate identities must be exact, not regular expressions')
}
for (const forbidden of [
  '> web-digest/WEB_IMAGE.txt',
  'cp dist/release.json release/release.json',
  'sha256sum WEB_IMAGE.txt release.json > SHA256SUMS',
]) {
  if (releaseWorkflow.includes(forbidden)) fail(`overwritable release artifact operation is forbidden: ${forbidden}`)
}
if (!releaseManifestWriter.includes('writeImmutableArtifact')) {
  fail('the image release manifest must use the immutable artifact writer')
}

process.stdout.write('Release supply-chain invariants passed.\n')
