import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const root = resolve(import.meta.dirname, '..')
const contract = join(root, 'contracts', 'openapi.yaml')
const manifest = JSON.parse(readFileSync(join(root, 'contracts', 'manifest.json'), 'utf8'))
const actualHash = createHash('sha256').update(readFileSync(contract)).digest('hex')

if (actualHash !== manifest.openapi_sha256) {
  throw new Error(`OpenAPI checksum mismatch: manifest=${manifest.openapi_sha256} actual=${actualHash}`)
}

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'owndock-contract-'))
const generated = join(temporaryDirectory, 'schema.ts')
try {
  const command = process.platform === 'win32' ? 'openapi-typescript.cmd' : 'openapi-typescript'
  const executable = join(root, 'node_modules', '.bin', command)
  const result = spawnSync(executable, [contract, '-o', generated], { cwd: root, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || 'OpenAPI generation failed')
  const checkedIn = readFileSync(join(root, 'src', 'shared', 'api', 'generated', 'schema.ts'), 'utf8')
  const regenerated = readFileSync(generated, 'utf8')
  if (checkedIn !== regenerated) throw new Error('Generated API types are stale. Run npm run api:generate and commit the result.')
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true })
}

console.log(`OpenAPI snapshot verified: ${actualHash}`)
