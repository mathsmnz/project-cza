// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { IfcAPI } from 'web-ifc'
import { readGeometry, selectStorey } from '../src/spaces/read'
import { analyzeFloor } from '../src/spaces/analyze'
import { declarations } from '../src/spaces/declared'
import { archiveKey, nameKey } from '../src/spaces/archive'
import { projectReferences } from '../src/spaces/references'
import { readFixtures } from '../src/spaces/fixtures'
import { suggestNames } from '../src/spaces/naming'

it('evaluates each imported Farroupilha IFC using only the other models as references', async () => {
  const root = new URL('../../api/src/demo/', import.meta.url)
  const seed = JSON.parse(readFileSync(new URL('seed.json', root), 'utf8'))
  const asset = (name) =>
    readFileSync(new URL('assets/farroupilha/' + name, root))
  const files = new Map(
    seed.files
      .filter((f) => f.asset.startsWith('spaces/'))
      .map((f) => [f.fileName, new Blob([asset(f.asset)])]),
  )
  const api = new IfcAPI()
  await api.Init()
  const score = { objects: 0, similar: 0, unknown: 0, wrong: 0 }
  try {
    for (const { fileName: model } of seed.files.filter((f) =>
      f.fileName.endsWith('.ifc'),
    )) {
      const bytes = asset(model)
      const { hash, filename } = await archiveKey(model, bytes)
      const handle = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true })
      try {
        const geo = readGeometry(api, handle)
        const fixtures = readFixtures(api, handle, geo.coordination)
        const declared = declarations(api, handle)
        const read = async (key) => {
          if (key === filename) throw Error('Reference leak')
          return files.get(key)
        }
        const refs = await projectReferences(
          { model, read, list: async () => [...files.keys()] },
          hash,
          geo.coordination,
          new AbortController().signal,
        )
        expect(refs.some((r) => r.hash === hash)).toBe(false)
        expect(new Set(refs.map((r) => r.hash)).size).toBe(16)
        const predicted = geo.storeys.flatMap((s) => {
          const floor = analyzeFloor({
            model,
            ...selectStorey(geo, declared, String(s.id)),
          })
          return suggestNames(floor, fixtures, refs).regions
        })
        const expected = JSON.parse(await files.get(filename).text()).names
        expect(predicted.length).toBe(Object.keys(expected).length)
        for (const room of predicted) {
          const hint = room.suggestion
          const actual = expected[nameKey(room)]
          if (!hint || hint.name !== actual) {
            console.log(
              'Review',
              model.slice(0, 8),
              room.id,
              actual,
              hint?.name,
            )
            score[hint ? 'wrong' : 'unknown']++
          } else score[hint.source]++
        }
      } finally {
        api.CloseModel(handle)
      }
    }
  } finally {
    api.Dispose()
  }
  console.log('Farroupilha', score)
  expect(score.objects + score.similar).toBeGreaterThanOrEqual(84)
  expect(score.similar).toBeGreaterThan(0)
  expect(score.wrong).toBe(0)
}, 60000)
