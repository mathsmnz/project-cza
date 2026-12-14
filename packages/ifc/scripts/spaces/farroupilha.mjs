// Run from packages/ifc with Node 24. Names were reviewed against the furnished
// IFCs and reference plans. Never apply them to a different export by area alone.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { selectStorey } from '../../src/spaces/read.ts'
import { analysisUrl } from './bundle.mjs'
import { extract } from './extract.mjs'

const { analyzeFloor, archiveKey, nameKey, parseArchive } = await import(
  analysisUrl
)
const demo = new URL('../../../api/src/demo/', import.meta.url)
const dir = new URL('assets/farroupilha/', demo)
const read = (name) => JSON.parse(readFileSync(new URL(name, demo), 'utf8'))
const seed = read('seed.json')
const { models } = read('area-measurements.json')
const living = 'Sala e cozinha'
const twin = 'Quarto de solteiro'
const double = 'Quarto de casal'
const bathroom = 'Banheiro'
const garage = 'Garagem e lavanderia'
const rear = 'Cômodo dos fundos'
const side = 'Cômodo lateral e lavanderia'

// Pairs are keyed by the reviewed region number in the occupied storey.
// Rounded areas guard against a different segmentation or ordering.
const base = [
  [living, 16.33],
  [twin, 7.8],
  [double, 7.49],
  [bathroom, 4.84],
]
const front = [[living, 26.92], ...base.slice(1)]
const lateral = [
  [twin, 7.8],
  [double, 7.49],
  [bathroom, 4.9],
]
const extended = [[twin, 11.73], [rear, 8.28], ...lateral.slice(1)]
const layouts = {
  BASE: base,
  AF: front,
  AFG: [[garage, 22.36], ...base],
  AFI01: [front[0], [side, 13.99], ...front.slice(1)],
  AFIC01: [front[0], [garage, 22.36], ...front.slice(1)],
  AFIC02: [[living, 30.02], [garage, 20.76], ...base.slice(1)],
  AFCC01: [front[0], [garage, 22.36], [rear, 12.21], ...front.slice(1)],
  AFCC02: [
    front[0],
    [garage, 22.36],
    [twin, 11.6],
    [rear, 8.41],
    ...front.slice(2),
  ],
  AFPI: [front[0], [rear, 24.62], [garage, 22.36], ...front.slice(1)],
  ALC01: [base[0], [garage, 13.93], ...lateral],
  ALI01: [base[0], [garage, 13.93], ...extended],
  ALI02: [base[0], [garage, 13.93], [rear, 12.21], ...lateral],
  ALP01: [base[0], ...extended],
  ALP02: [base[0], [rear, 12.21], ...lateral],
  ALR01: [['Sala, cozinha e lavanderia', 32.99], ...base.slice(1)],
  ALR02: [['Sala, cozinha e lavanderia', 28.86], ...base.slice(1)],
  AP: [[rear, 24.62], ...base],
}
const files = seed.files.filter((f) => !f.asset?.startsWith('spaces/'))
const output = new Map()
for (const { id, label } of [
  { id: 'base', label: 'BASE' },
  ...seed.schemas[0].selections,
]) {
  const code = label.split(' ')[0]
  const model = id + '.ifc'
  const bytes = readFileSync(new URL(model, dir))
  const { hash, filename } = await archiveKey(model, bytes)
  if (!layouts[code] || models.find((m) => m.code === code)?.sha256 !== hash)
    throw Error('Revisar o IFC de ' + code)
  const geo = await extract(bytes)
  const floors = geo.storeys.map((s) =>
    analyzeFloor({
      model,
      ...selectStorey(geo, geo.declared, String(s.id)),
    }),
  )
  const rooms = floors.flatMap((f) => f.regions)
  const storey = code === 'ALC01' ? '40' : '36'
  if (rooms.length !== layouts[code].length)
    throw Error('Revisar planta de ' + code)
  const names = {}
  for (const [i, [name, area]] of layouts[code].entries()) {
    const room = rooms.find(
      (r) =>
        r.storeyId === storey && r.id === 'inferred:' + storey + ':' + (i + 1),
    )
    if (Number(room?.area?.m2.toFixed(2)) !== area)
      throw Error('Revisar ambiente ' + (i + 1) + ' de ' + code)
    names[nameKey(room)] = name
  }
  const { coordination } = geo
  // Keep the byte count in seed.json stable on CRLF checkouts.
  const text = JSON.stringify({
    version: floors[0].version,
    hash,
    model,
    coordination,
    floors,
    names,
  })
  if (!parseArchive(text, hash, model, coordination))
    throw Error('Cache inválido em ' + code)
  const asset = 'spaces/' + code + '.json'
  output.set(asset, text)
  files.push({
    projectId: seed.projects[0].id,
    fileName: filename,
    asset,
    size: Buffer.byteLength(text),
    type: 'application/json',
  })
  console.log(code, rooms.length, 'ambientes')
}
if (output.size !== Object.keys(layouts).length)
  throw Error('Catálogo incompleto')
mkdirSync(new URL('spaces/', dir), { recursive: true })
for (const [asset, text] of output) writeFileSync(new URL(asset, dir), text)
writeFileSync(
  new URL('seed.json', demo),
  JSON.stringify({ ...seed, files }, null, 2) + '\n',
)
