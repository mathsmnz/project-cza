import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { analysisUrl as url } from './bundle.mjs'
import { extract } from './extract.mjs'
const { diagnose } = await import(url)

const input =
  process.argv[2] ??
  fileURLToPath(
    new URL(
      '../../../api/src/demo/assets/farroupilha/base.ifc',
      import.meta.url,
    ),
  )
const bytes = readFileSync(input)
const hash = createHash('sha256').update(bytes).digest('hex')
const dir = fileURLToPath(
  new URL('../../dist/spaces/' + hash + '/', import.meta.url),
)
const start = performance.now()
const { parts, ...info } = await extract(bytes)
const { levels } = info
if (!levels.length) throw Error('Nenhum piso horizontal identificado no modelo')
const geometry = parts.filter((p) => p.kind !== 'space')
const { svg, segments, ...analysis } = diagnose(
  geometry,
  levels[0],
  1.2,
  1e-6,
  info.openings,
)
const summary = {
  hash,
  ...info,
  instances: parts.length,
  heightM: 1.2,
  epsilonM: 1e-6,
  repairM: 0,
  version: 3,
  segments: segments.length,
  ms: Math.round(performance.now() - start),
}
mkdirSync(dir, { recursive: true })
writeFileSync(resolve(dir, 'section.svg'), svg)
writeFileSync(
  resolve(dir, 'report.json'),
  JSON.stringify({ ...summary, segments, ...analysis }, null, 2),
)
const template = readFileSync(new URL('lab.html', import.meta.url), 'utf8')
const code = [
  'import {diagnose} from ' + JSON.stringify(url),
  'const geometry=' + JSON.stringify(geometry),
  'const levels=' + JSON.stringify(levels),
  'const openings=' + JSON.stringify(info.openings),
].join('\n')
writeFileSync(
  resolve(dir, 'index.html'),
  template
    .replace('/* analysis */', () => code)
    .replace('<!-- hash -->', hash.slice(0, 12)),
)
console.log(
  hash,
  summary.ms + ' ms',
  info.counts,
  segments.length,
  analysis.closures.length,
  analysis.warnings,
  analysis.regions.map((r) => [r.name, r.m2, r.warnings]),
  resolve(dir, 'index.html'),
)
