import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { extract } from './extract.mjs'
import { analysisUrl } from './bundle.mjs'
import assert from 'node:assert/strict'

const { analyzeFloor, flatVolume, surfaces, inside, headroom } = await import(
  analysisUrl
)
const source = new URL(
  '../../../api/src/demo/assets/farroupilha/',
  import.meta.url,
)
const output = new URL('../../dist/spaces/audit/', import.meta.url)
mkdirSync(output, { recursive: true })
const models = readdirSync(source)
  .filter((f) => f.endsWith('.ifc'))
  .sort()
for (const file of models) {
  const bytes = readFileSync(new URL(file, source))
  const start = performance.now()
  const data = await extract(bytes)
  const loaded = performance.now()
  const input = {
    ...data,
    level: data.levels[0],
    model: file,
    storeyId: String(data.levels[0].doorStoreys[0] ?? data.storeys[0].id),
  }
  const result = analyzeFloor(input)
  const elapsed = performance.now() - loaded
  const rooms = result.regions
  const faces = surfaces(data.parts)
  for (const r of rooms) {
    for (const { eye, target } of r.views) {
      const shape = r.footprints.find((f) => inside(f, [eye[0], eye[2]]))
      assert.ok(shape, file + ' ' + r.id + ' eye')
      assert.ok(headroom([eye[0], eye[2]], r.floorY, faces) >= 1.75)
      for (let i = 0; i <= 100; i++) {
        const p = (j) => eye[j] + ((target[j] - eye[j]) * i) / 100
        assert.ok(
          inside(shape, [p(0), p(2)]),
          file + ' ' + r.id + ' sight line',
        )
      }
    }
    for (const l of r.links.filter((l) => l.kind === 'internal')) {
      assert.ok(
        rooms
          .find((other) => other.id === l.to)
          ?.links.some((back) => back.doorId === l.doorId && back.to === r.id),
      )
    }
  }
  const links = rooms.flatMap((r) => r.links)
  const summary = {
    file,
    floorY: input.level.y,
    rooms: rooms.length,
    views: rooms.filter((r) => r.views.length).length,
    internal: links.filter((l) => l.kind === 'internal').length / 2,
    external: links.filter((l) => l.kind === 'external').length,
    doors: data.counts.door,
    volumes: rooms.filter((r) => r.volumeM3 !== undefined).length,
    readMs: Math.round(loaded - start),
    analysisMs: Math.round(elapsed),
    status: result.status,
  }
  console.log(
    file.slice(0, 8),
    Object.values(summary).slice(1).join(' '),
    result.warnings,
  )
  writeFileSync(
    new URL(file + '.json', output),
    JSON.stringify({ summary, result }, null, 2),
  )
}

const sheet = (h, end = h) => ({
  id: 1,
  geometryId: 1,
  kind: 'slab',
  points: [
    [0, h, 0],
    [5, end, 0],
    [5, end, 4],
    [0, h, 4],
  ],
  indices: [0, 1, 2, 0, 2, 3],
})
const box = {
  floorY: 0,
  footprints: [
    {
      outer: [
        [0, 0],
        [5, 0],
        [5, 4],
        [0, 4],
      ],
      holes: [],
    },
  ],
}
for (const ceiling of [sheet(2.5), sheet(2, 3)]) {
  const faces = surfaces([sheet(0), ceiling])
  const t = performance.now()
  let volume
  for (let i = 0; i < 200; i++) volume = flatVolume(box, faces)
  console.log('200 calls', performance.now() - t, 'ms', volume)
}
