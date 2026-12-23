import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { writeImmutableArtifact } from './release-artifact-lib.mjs'
import { isReleaseCommit, isSemVer, isUTCDateTime } from './release-metadata.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const release = process.env.OWNDOCK_WEB_RELEASE === '1'
const version = process.env.OWNDOCK_WEB_VERSION || 'dev'
const commit = process.env.OWNDOCK_WEB_COMMIT || 'unknown'
const buildTime = process.env.OWNDOCK_WEB_BUILD_TIME || new Date().toISOString()

if (release) {
  if (!isSemVer(version)) {
    throw new Error('OWNDOCK_WEB_VERSION must be SemVer without a v prefix')
  }
  if (!isReleaseCommit(commit)) {
    throw new Error('OWNDOCK_WEB_COMMIT must be a full lowercase Git commit')
  }
  if (!isUTCDateTime(buildTime)) {
    throw new Error('OWNDOCK_WEB_BUILD_TIME must be an RFC 3339 UTC timestamp')
  }
}

const contract = await readFile(path.join(root, 'contracts/openapi.yaml'))
const manifest = {
  schema_version: '1.0.0',
  version,
  commit,
  build_time: buildTime,
  api_contract_major: 1,
  openapi_sha256: `sha256:${createHash('sha256').update(contract).digest('hex')}`,
}

await writeImmutableArtifact(path.join(root, 'dist/release.json'), `${JSON.stringify(manifest, null, 2)}\n`)
