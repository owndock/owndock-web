import { readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const assetDirectory = resolve(import.meta.dirname, '..', 'dist', 'assets')
const budgets = {
  '.js': { raw: 350 * 1024, gzip: 100 * 1024 },
  '.css': { raw: 75 * 1024, gzip: 20 * 1024 },
}

const failures = []
let largest = { name: '', raw: 0, gzip: 0 }
for (const name of readdirSync(assetDirectory)) {
  const budget = budgets[extname(name)]
  if (!budget) continue
  const path = join(assetDirectory, name)
  const raw = statSync(path).size
  const gzip = gzipSync(readFileSync(path), { level: 9 }).length
  if (raw > largest.raw) largest = { name, raw, gzip }
  if (raw > budget.raw || gzip > budget.gzip) failures.push(`${name}: ${format(raw)} raw / ${format(gzip)} gzip; budget ${format(budget.raw)} / ${format(budget.gzip)}`)
}

if (failures.length > 0) throw new Error(`Bundle budget exceeded:\n${failures.join('\n')}`)
console.log(`Bundle budgets passed. Largest asset: ${largest.name} (${format(largest.raw)} raw / ${format(largest.gzip)} gzip).`)

function format(bytes) {
  return `${(bytes / 1024).toFixed(2)} KiB`
}
