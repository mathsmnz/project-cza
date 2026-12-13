import { expect, it } from 'vitest'
import {
  inside,
  interiorView,
  surfaces,
  headroom,
} from '../src/spaces/interior'
import { doorGraph } from '../src/spaces/doors'
import { flatVolume } from '../src/spaces/volume'
import { concave } from '../src/spaces/examples'
import type { Part, XZ } from '../src/spaces/section'
import type { SpaceRegion } from '../src/spaces/contract'

const rect = (x: number, z: number, w: number, d: number): XZ[] => [
  [x, z],
  [x + w, z],
  [x + w, z + d],
  [x, z + d],
]
function surface(y: number, far = y, width = 5): Part {
  return {
    id: 1,
    kind: 'slab',
    geometryId: 1,
    points: [
      [0, y, 0],
      [width, far, 0],
      [width, far, 4],
      [0, y, 4],
    ],
    indices: [0, 1, 2, 0, 2, 3],
  }
}
const floor = surface(0),
  ceiling = surface(2.5)
const room = (outer: XZ[], holes: XZ[][] = []): SpaceRegion => ({
  ...concave.regions[0],
  footprints: [{ outer, holes }],
  links: [],
  views: [],
  elements: { walls: [], windows: [], doors: [] },
})
const withColumn = room(rect(0, 0, 5, 4), [rect(2, 1.5, 1, 1)])
const camera = (r: SpaceRegion, parts = [floor, ceiling]) =>
  interiorView(r, parts, surfaces(parts), [])
it('keeps the entire sight line inside L and column rooms', () => {
  for (const r of [concave.regions[0], withColumn]) {
    const view = camera(r)!
    expect(view.eye[1]).toBeCloseTo(1.55)
    for (let i = 0; i <= 100; i++) {
      const p = (j: number) =>
        view.eye[j] + ((view.target[j] - view.eye[j]) * i) / 100
      expect(inside(r.footprints[0], [p(0), p(2)])).toBe(true)
    }
  }
})
it('omits unsafe positions when headroom, support or side clearance is missing', () => {
  expect(camera(room(rect(0, 0, 0.5, 4)))).toBeUndefined()
  for (const parts of [[floor], [ceiling], [floor, surface(1.65)]]) {
    expect(camera(withColumn, parts)).toBeUndefined()
  }
})
it('extrudes only under continuous level surfaces and deducts holes', () => {
  expect(flatVolume(withColumn, surfaces([floor, ceiling]))).toEqual({
    heightM: 2.5,
    volumeM3: 47.5,
  })
  expect(flatVolume(concave.regions[0], surfaces([floor, surface(5)]))).toEqual(
    { heightM: 5, volumeM3: 70 },
  )
  for (const parts of [
    [floor],
    [floor, surface(2, 3)],
    [floor, surface(2.5, 2.5, 4)],
    [floor, surface(2, 2, 1), ceiling],
    [floor, ceiling, surface(2, 3)],
  ]) {
    expect(flatVolume(withColumn, surfaces(parts))).toBeUndefined()
  }
  const slope = surfaces([floor, surface(2, 3)])
  expect(headroom([1, 1], 0, slope)).toBeCloseTo(2.2)
  expect(headroom([4, 1], 0, slope)).toBeCloseTo(2.8)
})
it('rejects an ambiguous doorway, low opening and a solid obstruction', () => {
  const strip = {
    kind: 'door',
    id: 9,
    element: 10,
    host: 11,
    duplicates: [],
    ring: rect(1, 2, 1, 0.1),
  }
  const wall: Part = {
    kind: 'wall',
    geometryId: 1,
    id: 11,
    points: [
      [1, 0, 2],
      [2, 0, 2],
      [2, 2, 2],
      [1, 2, 2],
    ],
    indices: [0, 1, 2, 0, 2, 3],
  }
  const opening = { ...wall, kind: 'opening', id: 9 }
  for (const [parts, reason] of [
    [[opening], 'ambíguos'],
    [[], 'insuficiente'],
    [[opening, wall], 'obstruída'],
  ] as const) {
    const r = room(rect(0, 0, 3, 2))
    const { rejected } = doorGraph([r], [], [strip], [...parts], 0)
    expect(rejected[0]).toContain(reason)
    expect(r.links).toEqual([{ doorId: 10, kind: 'unknown' }])
  }
})
