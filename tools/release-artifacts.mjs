import { createHash } from 'node:crypto'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { readStableArtifact, validateNewArtifact, writeImmutableArtifact } from './release-artifact-lib.mjs'
import { isOpenAPIDigest, isReleaseCommit, isSemVer, isUTCDateTime } from './release-metadata.mjs'

const fail = (message) => { throw new Error(`release artifact generation failed: ${message}`) }
const imagePattern = /^ghcr\.io\/owndock\/owndock-web$/
const digestPattern = /^sha256:[0-9a-f]{64}$/

const argumentsByName = (values) => {
  if (values.length % 2 !== 0) fail('arguments must be --name value pairs')
  const result = new Map()
  for (let index = 0; index < values.length; index += 2) {
    const name = values[index]
    if (!/^--[a-z][a-z-]*$/.test(name) || result.has(name)) fail('arguments are invalid or duplicated')
    result.set(name, values[index + 1])
  }
  return result
}

const exactArguments = (received, expected) => {
  if (received.size !== expected.length || expected.some((name) => !received.has(name))) {
    fail(`expected exactly ${expected.join(', ')}`)
  }
}

export async function createImageManifest({ image, digest, output }) {
  if (!imagePattern.test(image) || !digestPattern.test(digest)) fail('Web image or digest is invalid')
  await writeImmutableArtifact(output, `${image}@${digest}\n`)
}

const validateReleaseManifest = (value, version, commit) => {
  let manifest
  try { manifest = JSON.parse(value.toString('utf8')) } catch { fail('release.json is not valid JSON') }
  if (typeof manifest !== 'object' || manifest === null || Array.isArray(manifest)) {
    fail('release.json must be an object')
  }
  const keys = Object.keys(manifest).sort()
  const expected = ['api_contract_major', 'build_time', 'commit', 'openapi_sha256', 'schema_version', 'version']
  if (JSON.stringify(keys) !== JSON.stringify(expected) || manifest.schema_version !== '1.0.0' ||
      manifest.version !== version || manifest.commit !== commit || manifest.api_contract_major !== 1 ||
      !isOpenAPIDigest(manifest.openapi_sha256) || !isUTCDateTime(manifest.build_time)) {
    fail('release.json does not match the exact release identity and schema')
  }
}

export async function createReleaseBundle({ imageManifest, releaseManifest, outputDirectory, version, commit }) {
  if (!isSemVer(version) || !isReleaseCommit(commit)) fail('release version or commit is invalid')
  const releaseOutput = path.join(outputDirectory, 'release.json')
  const checksumOutput = path.join(outputDirectory, 'SHA256SUMS')
  await Promise.all([validateNewArtifact(releaseOutput), validateNewArtifact(checksumOutput)])
  const [imageValue, releaseValue] = await Promise.all([
    readStableArtifact(imageManifest, 1024),
    readStableArtifact(releaseManifest, 64 * 1024),
  ])
  if (!/^ghcr\.io\/owndock\/owndock-web@sha256:[0-9a-f]{64}\n$/.test(imageValue.toString('utf8'))) {
    fail('WEB_IMAGE.txt is not the exact immutable Web image reference')
  }
  validateReleaseManifest(releaseValue, version, commit)
  const checksum = [
    `${createHash('sha256').update(imageValue).digest('hex')}  WEB_IMAGE.txt`,
    `${createHash('sha256').update(releaseValue).digest('hex')}  release.json`,
    '',
  ].join('\n')
  await writeImmutableArtifact(releaseOutput, releaseValue)
  await writeImmutableArtifact(checksumOutput, checksum)
}

async function main() {
  const [command, ...values] = process.argv.slice(2)
  const args = argumentsByName(values)
  if (command === 'image') {
    exactArguments(args, ['--image', '--digest', '--output'])
    await createImageManifest({ image: args.get('--image'), digest: args.get('--digest'), output: args.get('--output') })
    return
  }
  if (command === 'bundle') {
    exactArguments(args, ['--image-manifest', '--release-manifest', '--output-directory', '--version', '--commit'])
    await createReleaseBundle({
      imageManifest: args.get('--image-manifest'), releaseManifest: args.get('--release-manifest'),
      outputDirectory: args.get('--output-directory'), version: args.get('--version'), commit: args.get('--commit'),
    })
    return
  }
  fail('command must be image or bundle')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
