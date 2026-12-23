import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, stat, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createImageManifest, createReleaseBundle } from './release-artifacts.mjs'
import { writeImmutableArtifact } from './release-artifact-lib.mjs'
import { isSemVer, isUTCDateTime } from './release-metadata.mjs'

const digest = `sha256:${'a'.repeat(64)}`
const commit = 'b'.repeat(40)

test('writes one immutable public artifact and permits only one concurrent writer', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'owndock-web-artifact-'))
  const output = path.join(directory, 'artifact.txt')
  const results = await Promise.allSettled([
    writeImmutableArtifact(output, 'first\n'),
    writeImmutableArtifact(output, 'second\n'),
  ])
  assert.equal(results.filter((item) => item.status === 'fulfilled').length, 1)
  assert.match(await readFile(output, 'utf8'), /^(first|second)\n$/)
  assert.equal((await stat(output)).mode & 0o777, 0o644)
  await assert.rejects(writeImmutableArtifact(output, 'replacement\n'), /immutable/)
})

test('creates exact image and release manifests with stable checksums', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'owndock-web-release-'))
  const sourceDirectory = path.join(directory, 'source')
  const outputDirectory = path.join(directory, 'output')
  await Promise.all([mkdir(sourceDirectory), mkdir(outputDirectory)])
  const imageManifest = path.join(outputDirectory, 'WEB_IMAGE.txt')
  await createImageManifest({ image: 'ghcr.io/owndock/owndock-web', digest, output: imageManifest })
  const releaseValue = `${JSON.stringify({
    schema_version: '1.0.0', version: '1.2.3', commit,
    build_time: '2026-10-04T00:00:00Z', api_contract_major: 1,
    openapi_sha256: `sha256:${'c'.repeat(64)}`,
  }, null, 2)}\n`
  const releaseManifest = path.join(sourceDirectory, 'release.json')
  await writeFile(releaseManifest, releaseValue, { mode: 0o644 })
  await createReleaseBundle({ imageManifest, releaseManifest, outputDirectory, version: '1.2.3', commit })
  assert.equal(await readFile(path.join(outputDirectory, 'release.json'), 'utf8'), releaseValue)
  const imageValue = `ghcr.io/owndock/owndock-web@${digest}\n`
  const expected = `${createHash('sha256').update(imageValue).digest('hex')}  WEB_IMAGE.txt\n` +
    `${createHash('sha256').update(releaseValue).digest('hex')}  release.json\n`
  assert.equal(await readFile(path.join(outputDirectory, 'SHA256SUMS'), 'utf8'), expected)
  await assert.rejects(
    createReleaseBundle({ imageManifest, releaseManifest, outputDirectory, version: '1.2.3', commit }),
    /immutable/,
  )
})

test('rejects mutable image references and symlink inputs', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'owndock-web-unsafe-release-'))
  await assert.rejects(
    createImageManifest({ image: 'ghcr.io/owndock/owndock-web', digest: 'latest', output: path.join(directory, 'bad.txt') }),
    /invalid/,
  )
  const source = path.join(directory, 'source.json')
  const linked = path.join(directory, 'linked.json')
  await writeFile(source, '{}\n', { mode: 0o644 })
  await symlink(source, linked)
  const outputDirectory = path.join(directory, 'output')
  await mkdir(outputDirectory)
  const imageManifest = path.join(outputDirectory, 'WEB_IMAGE.txt')
  await createImageManifest({ image: 'ghcr.io/owndock/owndock-web', digest, output: imageManifest })
  await assert.rejects(
    createReleaseBundle({ imageManifest, releaseManifest: linked, outputDirectory, version: '1.2.3', commit }),
    /unsafe/,
  )
})

test('rejects release manifests with fields outside the exact schema', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'owndock-web-extra-release-'))
  const outputDirectory = path.join(directory, 'output')
  await mkdir(outputDirectory)
  const imageManifest = path.join(outputDirectory, 'WEB_IMAGE.txt')
  await createImageManifest({ image: 'ghcr.io/owndock/owndock-web', digest, output: imageManifest })
  const releaseManifest = path.join(directory, 'release.json')
  await writeFile(releaseManifest, `${JSON.stringify({
    schema_version: '1.0.0', version: '1.2.3', commit,
    build_time: '2026-10-04T00:00:00Z', api_contract_major: 1,
    openapi_sha256: `sha256:${'c'.repeat(64)}`,
    unexpected: true,
  })}\n`, { mode: 0o644 })
  await assert.rejects(
    createReleaseBundle({ imageManifest, releaseManifest, outputDirectory, version: '1.2.3', commit }),
    /exact release identity and schema/,
  )
})

test('accepts only strict SemVer and real UTC calendar timestamps', () => {
  for (const value of ['0.0.0', '1.2.3-alpha.1', '1.2.3+build.7', '1.2.3-rc.1+build.7']) {
    assert.equal(isSemVer(value), true, value)
  }
  for (const value of ['v1.2.3', '1.2', '1.2.3-01', '1.2.3-alpha..1', '1.2.3+', '1.2.3-']) {
    assert.equal(isSemVer(value), false, value)
  }
  for (const value of ['2026-10-04T00:00:00Z', '2026-10-04T00:00:00.123Z']) {
    assert.equal(isUTCDateTime(value), true, value)
  }
  for (const value of ['2026-02-30T00:00:00Z', '2026-10-04T24:00:00Z', '2026-10-04T00:00:00+08:00']) {
    assert.equal(isUTCDateTime(value), false, value)
  }
})

test('rejects a non-object release manifest before inspecting its keys', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'owndock-web-array-release-'))
  const outputDirectory = path.join(directory, 'output')
  await mkdir(outputDirectory)
  const imageManifest = path.join(outputDirectory, 'WEB_IMAGE.txt')
  await createImageManifest({ image: 'ghcr.io/owndock/owndock-web', digest, output: imageManifest })
  const releaseManifest = path.join(directory, 'release.json')
  await writeFile(releaseManifest, 'null\n', { mode: 0o644 })
  await assert.rejects(
    createReleaseBundle({ imageManifest, releaseManifest, outputDirectory, version: '1.2.3', commit }),
    /must be an object/,
  )
})
