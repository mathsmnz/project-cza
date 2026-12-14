import { describe, expect, it } from 'vitest'
import { section, type Part, type Point } from '../src/spaces/section'
import { wallSections } from '../src/spaces/planar'

it('uses a complete shared wall face but never spans an unsupported gap', () => {
  const chain = (id: number, points: [number, number][]) =>
    points.slice(1).map((b, i) => ({ id, a: points[i], b }))
  const open = chain(364, [
    [0, 2],
    [0, 0],
    [0.12, 0],
    [0.12, 2],
  ])
  const join = (x: number) =>
    chain(329, [
      [-1, 2],
      [0.05, 2],
      [x, 2],
      [x, 2.12],
      [-1, 2.12],
      [-1, 2],
    ])
  const closed = wallSections([...open, ...join(0.12)], 1e-6, 0)
  expect(closed.gaps).toHaveLength(0)
  expect(closed.contours.find((c) => c.id === 364)?.rings).toHaveLength(1)
  expect(wallSections([...open, ...join(0.11)], 1e-6, 0).gaps).toHaveLength(2)
  expect(wallSections(open, 1e-6, 0).gaps).toHaveLength(2)
})

function cut(points: Point[], epsilon?: number) {
  const part: Part = {
    id: 98,
    geometryId: 4,
    kind: 'wall',
    indices: [0, 1, 2],
    points,
  }
  return section([part], 1, epsilon)
}
describe('horizontal IFC sections in local metres', () => {
  it('interpolates XZ and keeps triangle provenance', () => {
    expect(
      cut([
        [2, 0, 2],
        [6, 2, 2],
        [2, 2, 6],
      ]),
    ).toEqual([{ id: 98, geometryId: 4, triangle: 0, a: [4, 2], b: [2, 4] }])
  })
  it('ignores coplanar faces and point contacts', () => {
    expect(
      cut([
        [0, 1, 0],
        [0, 1, 2],
        [2, 1, 0],
      ]),
    ).toEqual([])
    expect(
      cut([
        [0, 1, 0],
        [0, 2, 2],
        [2, 2, 0],
      ]),
    ).toEqual([])
  })
  it('takes a shared horizontal edge only from the upper triangle', () => {
    expect(
      cut([
        [0, 1, 0],
        [2, 1, 0],
        [0, 2, 1],
      ]),
    ).toHaveLength(1)
    expect(
      cut([
        [0, 1, 0],
        [2, 1, 0],
        [0, 0, 1],
      ]),
    ).toHaveLength(0)
  })
  it('snaps only within the supplied tolerance', () => {
    const points: Point[] = [
      [0, 1.00001, 0],
      [2, 1.00001, 0],
      [0, 2, 1],
    ]
    expect(cut(points)).toHaveLength(0)
    expect(cut(points, 0.0001)).toHaveLength(1)
    expect(() => cut(points, -1)).toThrow(RangeError)
  })
})
