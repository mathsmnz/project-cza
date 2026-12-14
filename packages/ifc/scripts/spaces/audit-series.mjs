// Run from packages/ifc. The only manual reference is the furnished 0001 base.
// Outputs are kept in dist, never in the supplied project.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { IfcAPI } from 'web-ifc'
import { readGeometry, selectStorey } from '../../src/spaces/read.ts'
import { declarations } from '../../src/spaces/declared.ts'

const folder = process.argv[2]
assert(folder, 'Informe a pasta da série IFC 0001')
const out = resolve('dist/spaces/series-0001')
const require = createRequire(
  new URL('../../../../apps/sistema-cza/package.json', import.meta.url),
)
const { createServer } = await import(
  pathToFileURL(require.resolve('vite')).href
)
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const load = (module) => vite.ssrLoadModule('/src/spaces/' + module + '.ts')
const api = new IfcAPI()
const reviewed = [
  ['Sala e cozinha', 14.87],
  ['Quarto de casal', 9.25],
  ['Quarto de solteiro', 7.29],
  ['Banheiro', 3.16],
]
try {
  const { analyzeFloor } = await load('analyze')
  const { archiveKey, nameKey, parseArchive } = await load('archive')
  const { readFixtures } = await load('fixtures')
  const { suggestNames } = await load('naming')
  const { projectReferences } = await load('references')
  const { inside } = await load('interior')
  await api.Init()
  function analyze(model, bytes) {
    const handle = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true })
    try {
      const geo = readGeometry(api, handle)
      const declared = declarations(api, handle)
      const floors = geo.storeys.map(({ id }) =>
        analyzeFloor({ model, ...selectStorey(geo, declared, String(id)) }),
      )
      return {
        floors,
        coordination: geo.coordination,
        objects: readFixtures(api, handle, geo.coordination),
      }
    } finally {
      api.CloseModel(handle)
    }
  }
  const model = 'base.ifc'
  const bytes = readFileSync(join(folder, model))
  const { hash, filename } = await archiveKey(model, bytes)
  assert.equal(
    hash,
    '8a73a07907c321bcffaa5276d4eaebb7fc096022a01513d8431d937d9112c1eb',
    'Base diferente da revisada',
  )
  const { floors, coordination } = analyze(model, bytes)
  const names = {}
  const rooms = floors.flatMap((f) => f.regions)
  assert.equal(rooms.length, reviewed.length)
  for (const [i, [name, area]] of reviewed.entries()) {
    const room = rooms.find((r) => r.id === 'inferred:112:' + (i + 1))
    assert.equal(Number(room.area.m2.toFixed(2)), area)
    names[nameKey(room)] = name
  }
  const text = JSON.stringify({
    version: floors[0].version,
    model,
    hash,
    coordination,
    floors,
    names,
  })
  assert(parseArchive(text, hash, model, coordination))
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, filename), text)
  console.log('Reference', filename, names)
  const results = []
  const seen = new Set([hash])
  for (const file of readdirSync(folder)
    .filter((file) => file.endsWith('.ifc'))
    .sort()) {
    const input = readFileSync(join(folder, file))
    const key = await archiveKey(file, input)
    if (seen.has(key.hash)) continue
    seen.add(key.hash)
    const data = analyze(file, input)
    const refs = await projectReferences(
      {
        model: file,
        list: async () => [filename],
        read: async (name) => {
          assert.equal(name, filename)
          return new Blob([text])
        },
      },
      key.hash,
      data.coordination,
      new AbortController().signal,
    )
    assert.equal(refs.length, reviewed.length)
    const run = (objects, refs) =>
      data.floors.flatMap(
        (f) => suggestNames(structuredClone(f), objects, refs).regions,
      )
    const onlyObjects = run(data.objects, [])
    const onlyCache = run({ fixtures: [], garageDoors: new Set() }, refs)
    const combined = run(data.objects, refs)
    // Hide the sofas only in the control run to isolate the contribution of
    // compatible references when an exporter has omitted the furniture.
    const incomplete = {
      ...data.objects,
      fixtures: data.objects.fixtures.filter((f) => f.kind !== 'sofa'),
    }
    const withoutSofa = run(incomplete, [])
    const withReference = run(incomplete, refs)
    const outside = data.objects.fixtures
      .filter(
        ({ center: [x, , z] }) =>
          !combined.some((r) => r.footprints.some((p) => inside(p, [x, z]))),
      )
      .map((o) => o.kind)
    const rows = combined.map((r, i) => {
      const fixtures = data.objects.fixtures
        .filter(
          ({ center: [x, y, z] }) =>
            y >= r.floorY - 0.05 &&
            y < r.floorY + 2.5 &&
            r.footprints.some((p) => inside(p, [x, z])),
        )
        .map((o) => o.kind)
      return {
        room: r.id,
        area: Number(r.area.m2.toFixed(2)),
        fixtures,
        objects: onlyObjects[i].suggestion?.name ?? null,
        cache: onlyCache[i].suggestion?.name ?? null,
        combined: r.suggestion?.name ?? null,
        source: r.suggestion?.source ?? null,
        withoutSofa: withoutSofa[i].suggestion?.name ?? null,
        withReference: withReference[i].suggestion?.name ?? null,
        footprints: r.footprints,
      }
    })
    const warnings = data.floors.flatMap((f) => f.warnings)
    results.push({
      file,
      hash: key.hash,
      warnings,
      rows,
      outside,
      fixtures: data.objects.fixtures,
    })
    console.log(
      'Variant',
      file.slice(0, 8),
      rows
        .map((r) =>
          [r.area, r.combined || '-', r.withReference || '-'].join('/'),
        )
        .join(' | '),
      'Outside',
      outside,
    )
  }
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2))
  const all = results.flatMap((r) => r.rows)
  console.log('Compared', {
    changedByCache: all.filter((r) => r.objects !== r.combined).length,
    matchedBoth: all.filter((r) => r.cache && r.cache === r.combined).length,
    conflicts: all.filter(
      (r) => r.cache && r.combined && r.cache !== r.combined,
    ).length,
    integrated: all.filter((r) => r.combined === 'Sala e cozinha').length,
    completedByCacheWithoutSofa: all.filter(
      (r) => r.withReference !== r.withoutSofa,
    ).length,
    outside: results
      .filter((r) => r.outside.length)
      .map((r) => [r.file.slice(0, 8), r.outside]),
  })
  console.log(
    'Summary',
    results.length,
    all.length,
    Object.fromEntries(
      ['objects', 'cache', 'combined', 'withoutSofa', 'withReference'].map(
        (k) => [k, all.filter((r) => r[k]).length],
      ),
    ),
  )
} finally {
  api.Dispose()
  await vite.close()
}
