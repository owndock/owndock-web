import { readFileSync, writeFileSync } from 'node:fs'
import { deepEqual, ok } from 'node:assert/strict'
import { load } from 'js-yaml'

const source = readFileSync('DESIGN.md', 'utf8').replaceAll('\r\n', '\n')
const { colors, typography, spacing, rounded, motion, components } = load(source.split('\n---\n')[0])
deepEqual(Object.keys(colors.dark).sort(), Object.keys(colors.light).sort())
const px = value => {
  ok(/^\d+px$/.test(value), value)
  return parseInt(value, 10)
}
ok(px(spacing.action) >= 8)
function luminance(hex) {
  ok(/^#[0-9a-f]{6}$/i.test(hex), hex)
  return hex.slice(1).match(/../g).reduce((sum, pair, i) => {
    const channel = parseInt(pair, 16) / 255
    return sum + [0.2126, 0.7152, 0.0722][i] * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
  }, 0)
}
function checkContrast(a,b) {
  const [lo, hi] = [a,b].map(luminance).sort((x,y) => x-y)
  ok((hi + 0.05) / (lo + 0.05) >= 4.5, a + ' / ' + b)
}
function resolve(ref) {
  return ref.slice(1,-1).split('.').reduce((node,key) => node[key], { colors })
}
for (const component of Object.values(components)) {
  if (component.textColor) checkContrast(resolve(component.textColor),resolve(component.backgroundColor))
}
for (const mode of [colors.dark, colors.light]) {
  for (const key of ['ink','muted','accent','good','danger','warning','cyan']) checkContrast(mode[key], mode.surface)
}
deepEqual(components['button-primary'], {backgroundColor:'{colors.primary}', textColor:'{colors.on-primary}', rounded:'{rounded.control}'})
function vars(group, prefix = '') {
  return Object.entries(group).map(([key,value]) => '  --' + prefix + key + ': ' + value + ';').join('\n')
}
const css = [
  '/* Generated from DESIGN.md by npm run design:generate */',
  ':root {', '  color-scheme: dark;', vars(colors.dark), vars(spacing,'space-'), vars(rounded,'radius-'),
  vars({ 'heading-size': typography.heading.fontSize, 'heading-weight': typography.heading.fontWeight, 'heading-line': typography.heading.lineHeight, 'font-code': typography.code.fontFamily, 'code-size': typography.code.fontSize, 'code-line': typography.code.lineHeight, feedback: motion.feedback.duration + ' ' + motion.feedback.timingFunction }),
  '}', ':root[data-theme="light"] {', '  color-scheme: light;', vars(colors.light), '}', ''
].join('\n')
for (const [name, body] of Object.entries({'tokens.css': css, 'tokens.json': JSON.stringify({colors,typography,spacing,rounded},null,2)+'\n'})) {
  const path = 'src/design-system/' + name
  if (process.argv.includes('--write')) writeFileSync(path, body)
  else deepEqual(readFileSync(path,'utf8'),body, 'Run npm run design:generate for ' + path)
}
