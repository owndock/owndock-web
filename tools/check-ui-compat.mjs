import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import process from 'node:process'
import ts from 'typescript'

const root = process.cwd()
const sourceRoot = join(root, 'src')
const failures = []

const deprecatedProps = new Map([
  ['Alert', new Map([['message', 'title']])],
  ['Drawer', new Map([['width', 'size'], ['maskClosable', 'mask.closable'], ['destroyOnClose', 'destroyOnHidden']])],
  ['Modal', new Map([['maskClosable', 'mask.closable'], ['destroyOnClose', 'destroyOnHidden']])],
  ['Space', new Map([['direction', 'orientation'], ['split', 'separator']])],
])

function files(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

function directTagName(node) {
  return ts.isIdentifier(node.tagName) ? node.tagName.text : undefined
}

for (const path of files(sourceRoot)) {
  if (!path.endsWith('.tsx') || path.includes('/generated/')) continue
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const display = relative(root, path)

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = directTagName(node)
      const props = tag ? deprecatedProps.get(tag) : undefined
      if (props) {
        for (const attribute of node.attributes.properties) {
          if (!ts.isJsxAttribute(attribute)) continue
          const replacement = props.get(attribute.name.text)
          if (!replacement) continue
          const { line } = source.getLineAndCharacterOfPosition(attribute.getStart(source))
          failures.push(`${display}:${line + 1}: ${tag}.${attribute.name.text} is deprecated; use ${replacement}`)
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(source)
}

if (failures.length > 0) {
  console.error(failures.join('\n'))
  process.exit(1)
}

console.log('UI dependency compatibility checks passed.')
