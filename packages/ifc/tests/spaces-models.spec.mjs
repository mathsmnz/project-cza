import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { extract } from '../scripts/spaces/extract.mjs'
import { analyzeFloor } from '../src/spaces/analyze'
import { levelForStorey, selectStorey } from '../src/spaces/read'

it('uses the assigned millimetres exactly once even with another SI unit listed first', async () => {
  const file = readFileSync(
    new URL('./fixtures/declared.ifc', import.meta.url),
    'utf8',
  )
    .replace(
      '#3=IFCUNITASSIGNMENT((#1,#2))',
      '#21=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);\n#3=IFCUNITASSIGNMENT((#21,#2))',
    )
    .replace('.ELEMENT.,0.', '.ELEMENT.,4000.')
    .replace('4.,3.', '4000.,3000.')
    .replace('#11,2.5', '#11,2500.')
  const geometry = await extract(Buffer.from(file))
  expect(geometry.storeys[0].elevation).toBe(4)
  const result = analyzeFloor({
    model: 'mm',
    ...selectStorey(geometry, geometry.declared, '9'),
  })
  expect(result.regions.map((r) => r.area.m2)).toEqual([12, 4.5])
})

const haus = new URL('../../../../Sistema-CZA/Haus.ifc', import.meta.url)
it('keeps an IFC4 declaration without geometry alongside a measured space', async () => {
  const data = await extract(
    readFileSync(new URL('./fixtures/declared.ifc', import.meta.url)),
  )
  const result = analyzeFloor({
    ...data,
    model: 'fixture',
    storeyId: '9',
    level: { y: 0, slabs: [], doors: [] },
  })
  expect(result.status).toBe('partial')
  expect(result.regions).toHaveLength(2)
  expect(result.regions[0]).toMatchObject({
    name: 'Sala',
    area: { source: 'estimated', m2: 12 },
  })
  expect(result.regions[1]).toMatchObject({
    name: 'Hall',
    footprints: [],
    area: { source: 'ifc', m2: 4.5 },
  })
})
const base = new URL(
  '../../api/src/demo/assets/farroupilha/base.ifc',
  import.meta.url,
)
it('separates the cut reference from the occupied floor on 8cbe831d', async () => {
  const file =
    '8cbe831d4b3b38b281ed5a57c5e1b3b98dfbcb74f16308a52db47b51f20f9375.ifc'
  const geometry = await extract(readFileSync(new URL(file, base)))
  expect(geometry.storeys.map((s) => s.id)).toEqual([36, 40])
  expect(levelForStorey(geometry.levels, '36', true)).toBeUndefined()
  expect(
    analyzeFloor({ model: file, ...selectStorey(geometry, [], '36') }).regions,
  ).toHaveLength(0)
  expect(
    analyzeFloor({ model: file, ...selectStorey(geometry, [], '40') }).regions,
  ).toHaveLength(5)
  const level = levelForStorey(geometry.levels, '40', true)
  expect(level.doors).toHaveLength(7)
  expect(
    analyzeFloor({ ...geometry, model: file, storeyId: '40', level }).regions,
  ).toHaveLength(5)
  expect(() => levelForStorey([level, { ...level, y: 3 }], '40', true)).toThrow(
    'elevação',
  )
})
it('includes direct IfcRoof bodies when checking the extended floor', async () => {
  const geometry = await extract(
    readFileSync(
      new URL(
        '7d0e869a646a7d6d83b8fc390ef62c394ebe01763e84982740b7f095bebd57c8.ifc',
        base,
      ),
    ),
  )
  expect(geometry.roofs).toContain(190557)
  const result = analyzeFloor({
    ...geometry,
    model: 'extended',
    storeyId: String(geometry.storeys[0].id),
    level: geometry.levels[0],
  })
  expect(result.regions.map((r) => r.views.length)).toEqual([1, 1, 1, 1, 1, 1])
})
it('keeps inferred regions when Farroupilha has no IfcSpace', async () => {
  const matrix = [
    1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -8.003710369604795, -0.6588000000000002,
    10.355754753195937, 1,
  ]
  const geometry = await extract(readFileSync(base), matrix)
  const result = analyzeFloor({
    ...geometry,
    model: 'farroupilha/base.ifc',
    storeyId: '36',
    level: geometry.levels[0],
  })
  expect(geometry.levels[0].y).toBeCloseTo(-0.5588)
  expect(result.warnings).toEqual([])
  expect(result.status).toBe('success')
  for (const room of result.regions) {
    expect(room.views).toHaveLength(1)
    expect(room.views[0].eye[1] - room.floorY).toBeCloseTo(1.55)
    for (const link of room.links) {
      expect(room.elements.doors).toContain(link.doorId)
      if (link.kind !== 'internal') continue
      const neighbor = result.regions.find((r) => r.id === link.to)
      expect(neighbor.links).toContainEqual({
        doorId: link.doorId,
        kind: 'internal',
        to: room.id,
      })
    }
  }
  expect(
    result.regions[0].links
      .filter((l) => l.kind === 'external')
      .map((l) => l.doorId),
  ).toEqual([602, 147404])
  expect(
    result.regions[0].links.filter((l) => l.kind === 'internal'),
  ).toHaveLength(3)
  for (const r of result.regions.slice(0, 3)) {
    expect(r.heightM).toBeCloseTo(2.3)
    expect(r.volumeM3).toBeCloseTo(2.3 * r.area.m2)
  }
  expect(result.regions[3].volumeM3).toBeUndefined()
  expect(result.regions.map((r) => r.source)).toEqual(Array(4).fill('inferred'))
  expect(result.regions.map((r) => r.area.m2.toFixed(3))).toEqual([
    '16.328',
    '7.797',
    '7.487',
    '4.843',
  ])
  const fixture = new URL('../src/spaces/farroupilha.json', import.meta.url)
  const snapshot = JSON.parse(
    JSON.stringify(result, (_, value) =>
      typeof value === 'number' ? +value.toFixed(6) : value,
    ),
  )
  if (process.env.UPDATE_SPACE_EXAMPLE === '1')
    writeFileSync(fixture, JSON.stringify(snapshot, null, 2) + '\n')
  expect(snapshot).toEqual(JSON.parse(readFileSync(fixture, 'utf8')))
})
it.skipIf(!existsSync(haus))(
  'reads IFC4 spaces and preserves virtual divisions on both Haus floors',
  async () => {
    const data = await extract(readFileSync(haus))
    const { declared, levels } = data
    expect(declared).toHaveLength(7)
    expect(declared.flatMap((s) => s.boundaries)).toHaveLength(81)
    const input = { ...data, model: 'Haus', storeyId: '479', level: levels[0] }
    const all = analyzeFloor(input)
    expect(all.warnings).toEqual([])
    expect(all.regions).toHaveLength(6)
    expect(
      all.regions.every(
        (r) =>
          r.source === 'ifc' && r.area.source === 'ifc' && r.footprints.length,
      ),
    ).toBe(true)
    expect(all.regions.find((r) => r.name === 'Küche').area.m2).toBeCloseTo(
      16.30545,
    )
    const upper = analyzeFloor({
      ...input,
      storeyId: '35065',
      level: levels[1],
    })
    expect(upper.regions.map((r) => r.name)).toEqual(['Galerie'])
    const partial = analyzeFloor({
      ...input,
      declared: declared.filter((s) => s.id !== 34763),
    })
    expect(partial.regions.map((r) => r.source)).toEqual([
      ...Array(5).fill('ifc'),
      'inferred',
    ])
    expect(partial.regions.at(-1).area.m2).toBeCloseTo(16.30545)
    const incomplete = analyzeFloor({
      ...input,
      parts: data.parts.filter((p) => p.id !== 34763),
    })
    expect(incomplete.status).toBe('partial')
    expect(incomplete.regions).toHaveLength(6)
    expect(incomplete.regions.find((r) => r.name === 'Küche')).toMatchObject({
      footprints: [],
      area: { source: 'ifc' },
    })
  },
)
