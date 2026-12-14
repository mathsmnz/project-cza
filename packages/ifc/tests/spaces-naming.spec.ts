import { expect, it, vi } from 'vitest'
import { concave } from '../src/spaces/examples'
import { fixtureKind, suggestNames, type Fixture } from '../src/spaces/naming'
import {
  consensus,
  namedReferences,
  projectReferences,
  type Reference,
} from '../src/spaces/references'
import { nameKey, type Archive } from '../src/spaces/archive'

const target = concave.regions[0]!
const ref: Reference = {
  x: 2.5,
  z: 2,
  y: 0,
  width: 5,
  depth: 4,
  area: 14,
  name: 'Ateliê',
  hash: 'a',
}
function predict(fixtures: Fixture[], refs: Reference[] = [], room = target) {
  const floor = structuredClone({ ...concave, regions: [room] })
  return suggestNames(floor, { fixtures, garageDoors: new Set() }, refs)
    .regions[0]!
}
it('preserves declared space names and uses objects before inconsistent references', () => {
  const bed: Fixture = { kind: 'double', center: [1, 0.6, 1] }
  expect(
    predict([bed], [ref], { ...target, source: 'ifc', name: 'Suíte' })
      .suggestion,
  ).toBeUndefined()
  expect(predict([bed], [ref]).suggestion).toEqual({
    name: 'Quarto de casal',
    source: 'objects',
  })
  expect(
    predict([bed, { kind: 'bath', center: [1, 1, 2] }], [ref]).suggestion,
  ).toBeUndefined()
  expect(fixtureKind('Cama-Padrão: Casal')).toBe('double')
  expect(fixtureKind('M_Pia da cozinha-Ilha')).toBe('kitchen')
  expect(fixtureKind('Mesa-Cabeceira')).toBeUndefined()
  expect(fixtureKind('Lavadora de louça')).toBe('dishwasher')
})
it.each([
  ['Sofa2:3 lugares', 'sofa'],
  ['M_SOFÁ-03', 'sofa'],
  ['Sofá-cama de casal', 'sofa'],
  ['BunkBed_02', 'single'],
  ['QueenSizeBed1', 'double'],
  ['Cama_Box_Solteiro', 'single'],
  ['M_CookTop4', 'kitchen'],
  ['Refrigerador 400L', 'fridge'],
  ['Lava-louças_01', 'dishwasher'],
  ['Máquina de lavar roupas', 'washer'],
  ['OfficeChair', 'officeChair'],
  ['Bedside table', undefined],
  ['Tanque de água', undefined],
  ['Escada', undefined],
])('recognizes the IFC family %s', (label, kind) => {
  expect(fixtureKind(label!)).toBe(kind)
})

const item = (kind: Fixture['kind']): Fixture => ({ kind, center: [1, 1, 1] })
it('prefers beds even with a sofa, repeated seating, a TV and a weak conflicting reference', () => {
  const kinds = [
    item('sofa'),
    item('television'),
    item('single'),
    item('dining'),
    ...Array(12).fill(item('sofa')),
  ]
  for (const fixtures of [kinds, [...kinds].reverse()]) {
    expect(
      predict(fixtures, [{ ...ref, name: 'Sala de estar' }]).suggestion?.name,
    ).toBe('Quarto de solteiro')
  }
  expect(predict([item('bed'), item('sofa')]).suggestion?.name).toBe('Quarto')
  expect(predict([item('double'), item('sofa')]).suggestion?.name).toBe(
    'Quarto de casal',
  )
})
it('combines distinct supporting fixtures and leaves ambiguous scores unnamed', () => {
  expect(predict(Array(12).fill(item('television'))).suggestion).toBeUndefined()
  expect(predict([item('fridge')]).suggestion).toBeUndefined()
  expect(predict([item('fridge'), item('oven')]).suggestion?.name).toBe(
    'Cozinha',
  )
  expect(predict([item('desk'), item('officeChair')]).suggestion?.name).toBe(
    'Escritório',
  )
  expect(
    predict([item('desk'), item('officeChair'), item('sofa')]).suggestion,
  ).toBeUndefined()
  expect(
    predict([item('kitchen'), item('sofa'), item('washer')]).suggestion?.name,
  ).toBe('Sala, cozinha e lavanderia')
})
it('completes a compatible use without replacing stronger or contradictory evidence', () => {
  const integrated = { ...ref, name: 'Sala e cozinha' }
  expect(predict([item('kitchen')], [integrated]).suggestion).toEqual({
    name: integrated.name,
    source: 'objects',
    matches: 1,
  })
  expect(predict([item('sofa')], [integrated]).suggestion?.name).toBe(
    integrated.name,
  )
  expect(
    predict([item('kitchen')], [integrated, { ...ref, hash: 'b' }]).suggestion
      ?.name,
  ).toBe('Cozinha')
  expect(
    predict([item('kitchen'), item('sofa')], [{ ...ref, name: 'Cozinha' }])
      .suggestion?.name,
  ).toBe(integrated.name)
  expect(
    predict([item('bed')], [{ ...ref, name: 'Quarto de hóspedes' }]).suggestion
      ?.name,
  ).toBe('Quarto de hóspedes')
  expect(
    predict([item('bed'), item('bath')], [{ ...ref, name: 'Banheiro' }])
      .suggestion,
  ).toBeUndefined()
})
it('numbers repeated suggestions on the same floor without changing IFC names', () => {
  const rooms = structuredClone([
    target,
    { ...target, id: 'B' },
    {
      ...target,
      id: 'C',
      source: 'ifc' as const,
      name: 'Quarto de solteiro 01',
    },
  ])
  for (const point of rooms[1]!.footprints[0]!.outer) point[0] += 6
  const floor = suggestNames(
    { ...concave, regions: rooms },
    {
      fixtures: [item('single'), { kind: 'single', center: [7, 1, 1] }],
      garageDoors: new Set(),
    },
    [],
  )
  expect(floor.regions.map((r) => r.suggestion?.name ?? r.name)).toEqual([
    'Quarto de solteiro 02',
    'Quarto de solteiro 03',
    'Quarto de solteiro 01',
  ])
})
it('ignores other storeys, holes and areas outside a concave footprint', () => {
  const room = {
    ...target,
    footprints: [
      {
        ...target.footprints[0]!,
        holes: [
          [
            [0.5, 0.5],
            [1.5, 0.5],
            [1.5, 1.5],
            [0.5, 1.5],
          ] as [number, number][],
        ],
      },
    ],
  }
  expect(
    predict(
      [
        { kind: 'bath', center: [1, 1, 1] },
        { kind: 'sofa', center: [3, 1, 3] },
        { kind: 'bed', center: [1, 3, 3] },
      ],
      [],
      room,
    ).suggestion,
  ).toBeUndefined()
})
it('requires agreement and compatible position, level, area and dimensions', () => {
  const moved = { ...ref, x: 2.7 }
  expect(consensus(target, [moved, moved])).toBeUndefined()
  expect(consensus(target, [moved, { ...ref, hash: 'b' }])).toEqual({
    name: 'Ateliê',
    source: 'similar',
    matches: 2,
  })
  expect(
    consensus(target, [ref, { ...ref, name: 'Cozinha', hash: 'c' }]),
  ).toBeUndefined()
  for (const change of [{ z: 4 }, { y: 3 }, { width: 3 }, { area: 7 }])
    expect(consensus(target, [{ ...ref, ...change }])).toBeUndefined()
})
it('never uses automatic labels as training data and filters duplicate or malformed archive paths', async () => {
  const hash = 'a'.repeat(64)
  const archive: Archive = {
    version: 1,
    model: concave.model,
    hash,
    coordination: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    names: {},
    floors: [{ ...concave, regions: [predict([], [ref])] }],
  }
  expect(namedReferences(archive)).toEqual([])
  archive.names[nameKey(target)] = 'Sala de leitura'
  expect(namedReferences(archive)[0]?.name).toBe('Sala de leitura')
  const key = 'base.spaces-v1-' + hash + '.json'
  const read = vi.fn(async () => {
    throw Error('unavailable')
  })
  const list = async () => [
    key,
    'copy.' + key,
    '../' + key.replace(hash, 'c'.repeat(64)),
    key.replace(hash, 'b'.repeat(64)),
  ]
  const refs = await projectReferences(
    { model: 'other.ifc', read, list },
    'b'.repeat(64),
    archive.coordination,
    new AbortController().signal,
  )
  expect(refs).toEqual([])
  expect(read).toHaveBeenCalledExactlyOnceWith(key)
})
