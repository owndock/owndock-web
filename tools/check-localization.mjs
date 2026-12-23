import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import process from 'node:process'

const root = process.cwd()
const sourceRoot = join(root, 'src')
const failures = []

function files(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

const pairedChinese = /english|resolvedLanguage|\bzh:|titleZh|bodyZh|zhTitle|zhDescription|\bt\(|\[[^\]]*'[^']*',\s*'/
const defaultLocalePatterns = [/DateTimeFormat\(undefined/, /\.toLocaleString\(\)/, /\.toLocaleTimeString\(\)/, /\.toLocaleDateString\(\)/]

for (const path of files(sourceRoot)) {
  if (!path.endsWith('.tsx') || path.endsWith('.test.tsx') || path.includes('/generated/')) continue
  const content = readFileSync(path, 'utf8')
  const display = relative(root, path)
  for (const [index, line] of content.split(/\r?\n/).entries()) {
    if (/\p{Script=Han}/u.test(line) && !pairedChinese.test(line)) {
      failures.push(`${display}:${index + 1}: Chinese UI text is not paired with an application-locale branch`)
    }
    if (/className=["'{][^\n}]*(?:demo-kicker|page-kicker|auth-kicker)/.test(line) && !/\benglish\b|\bt\(/.test(line)) {
      failures.push(`${display}:${index + 1}: product kicker text must follow the application locale`)
    }
    if (/<PanelTitle\s+eyebrow="[^"]+"/.test(line)) {
      failures.push(`${display}:${index + 1}: panel eyebrow text must follow the application locale`)
    }
    for (const pattern of defaultLocalePatterns) {
      if (pattern.test(line)) failures.push(`${display}:${index + 1}: date/time formatting must use the application locale`)
    }
  }
}

const demoRoot = join(sourceRoot, 'modules', 'demo')
if (existsSync(demoRoot) && readdirSync(demoRoot).length > 0) {
  failures.push('src/modules/demo: unreachable demo-data modules must not remain in the production source tree')
}

if (failures.length > 0) {
  console.error(failures.join('\n'))
  process.exit(1)
}

console.log('Localization source checks passed.')
