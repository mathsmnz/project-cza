import { describe, expect, it } from 'vitest'
import { section, type Part, type Point } from '../src/spaces/section'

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
