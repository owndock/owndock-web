import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import ts from 'typescript'

const root = resolve(import.meta.dirname, '..')
const contract = readFileSync(join(root, 'contracts', 'openapi.yaml'), 'utf8')

// These operations intentionally do not have a typed browser API call. Keeping
// the classification next to the gate makes every future omission explicit and
// reviewable instead of silently treating an unreferenced operation as covered.
const intentionalNonUICoverage = new Map([
  ['getLiveness', 'deployment/platform health probe'],
  ['getReadiness', 'deployment/platform readiness probe'],
  ['startOIDCLogin', 'browser navigation redirects through the configured identity provider'],
  ['completeOIDCCallback', 'identity-provider browser callback redirects to the fixed Web login route'],
  ['downloadLogExport', 'authenticated binary download uses a direct same-origin fetch'],
  ['streamRuntimeLogs', 'mediated SSE uses a direct same-origin fetch with explicit event parsing and reconnect control'],
  ['connectTerminalSession', 'the fixed subprotocol WebSocket transport is constructed directly'],
  ['getTerminalSession', 'session creation returns the complete safe record used by the live terminal; lifecycle is updated by the socket'],
  ['exchangeAgentEnrollment', 'Agent-to-Server bootstrap transport, never a browser operation'],
  ['exchangeInternalRegistryToken', 'OCI client token exchange using short-lived Basic credentials, never a browser session operation'],
  ['receiveInternalRegistryEvents', 'authenticated Distribution callback, never a browser session operation'],
  ['triggerExternalBuild', 'external automation token endpoint, managed but not invoked by the browser'],
  ['receiveBuildWebhook', 'Git provider callback, managed but not invoked by the browser'],
  ['downloadArtifactEvidence', 'authenticated integrity-checked attachment uses a direct same-origin fetch'],
])

const operations = []
let currentPath = ''
let currentMethod = ''
for (const line of contract.split(/\r?\n/)) {
  const pathMatch = line.match(/^ {2}(\/.*):$/)
  if (pathMatch) {
    currentPath = pathMatch[1]
    currentMethod = ''
    continue
  }
  const methodMatch = line.match(/^ {4}(get|post|put|patch|delete):$/)
  if (methodMatch) {
    currentMethod = methodMatch[1].toUpperCase()
    continue
  }
  const operationMatch = line.match(/^ {6}operationId: (\S+)$/)
  if (operationMatch) {
    if (!currentPath || !currentMethod) throw new Error(`Cannot resolve path/method for ${operationMatch[1]}`)
    operations.push({ id: operationMatch[1], method: currentMethod, path: currentPath })
  }
}

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'generated' || entry.name === 'test') return []
      return sourceFiles(path)
    }
    return ['.ts', '.tsx'].includes(extname(entry.name)) && !entry.name.includes('.test.') ? [path] : []
  })
}

const productionFiles = new Set(sourceFiles(join(root, 'src')).map((file) => resolve(file)))

function resolveSourceImport(importer, specifier) {
  if (!specifier.startsWith('.')) return undefined
  const base = resolve(dirname(importer), specifier)
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    const absolute = resolve(candidate)
    if (existsSync(absolute) && productionFiles.has(absolute)) return absolute
  }
  return undefined
}

function runtimeImportSpecifiers(path) {
  const content = readFileSync(path, 'utf8')
  const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const specifiers = []

  function visit(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause
      const namedBindings = clause?.namedBindings
      const onlyNamedTypeImports = namedBindings && ts.isNamedImports(namedBindings) && namedBindings.elements.length > 0 && namedBindings.elements.every((item) => item.isTypeOnly)
      if (!clause?.isTypeOnly && !onlyNamedTypeImports) specifiers.push(node.moduleSpecifier.text)
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && !node.isTypeOnly) {
      specifiers.push(node.moduleSpecifier.text)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0])) {
      specifiers.push(node.arguments[0].text)
    }
    ts.forEachChild(node, visit)
  }

  visit(source)
  return specifiers
}

const entrypoint = resolve(root, 'src', 'main.tsx')
const reachableFiles = new Set()
const pendingFiles = [entrypoint]
while (pendingFiles.length > 0) {
  const file = pendingFiles.pop()
  if (!file || reachableFiles.has(file)) continue
  reachableFiles.add(file)
  for (const specifier of runtimeImportSpecifiers(file)) {
    const dependency = resolveSourceImport(file, specifier)
    if (dependency && !reachableFiles.has(dependency)) pendingFiles.push(dependency)
  }
}

const source = [...reachableFiles].map((file) => readFileSync(file, 'utf8')).join('\n')
const missing = []
for (const operation of operations) {
  if (intentionalNonUICoverage.has(operation.id)) continue
  const escapedPath = operation.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const typedCall = new RegExp(`apiClient\\.${operation.method}\\s*\\(\\s*['"]${escapedPath}['"]`)
  if (!typedCall.test(source)) missing.push(operation)
}

const knownOperationIDs = new Set(operations.map((operation) => operation.id))
const staleExceptions = [...intentionalNonUICoverage.keys()].filter((id) => !knownOperationIDs.has(id))
if (staleExceptions.length) throw new Error(`Stale API-surface exceptions: ${staleExceptions.join(', ')}`)
if (missing.length) {
  throw new Error(`OpenAPI operations without a typed browser call or an explicit non-UI classification:\n${missing.map((item) => `- ${item.method} ${item.path} (${item.id})`).join('\n')}`)
}

console.log(`Web API surface reviewed from ${reachableFiles.size} reachable modules: ${operations.length - intentionalNonUICoverage.size} typed UI operations, ${intentionalNonUICoverage.size} intentional transport/non-UI operations.`)
