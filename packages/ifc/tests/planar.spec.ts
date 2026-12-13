import { describe, it, expect } from 'vitest'
import {
  area,
  reconstruct,
  regions,
  resolveOpenings,
} from '../src/spaces/planar'
import type { XZ } from '../src/spaces/section'

function chain(points: XZ[], id = 1) {
  return points.slice(1).map((b, i) => ({ id, a: points[i], b }))
}
describe('free floor regions', () => {
  const square: XZ[] = [
    [0, 0],
    [5, 0],
    [5, 5],
    [0, 5],
  ]
  it('keeps a column hole in a concave room and removes overlapping floor seams', () => {
    const room: XZ[] = [
      [0, 0],
      [5, 0],
      [5, 2],
      [2, 2],
      [2, 4],
      [0, 4],
    ]
    const col: XZ[] = [
      [1, 1],
      [1.5, 1],
      [1.5, 1.5],
      [1, 1.5],
    ]
    const outer: XZ[] = [
      [-1, -1],
      [6, -1],
      [6, 6],
      [-1, 6],
    ]
    const result = regions(
      [square, square],
      [
        { id: 1, rings: [outer, room] },
        { id: 2, rings: [col] },
      ],
      [],
      1e-6,
    )
    expect(result.errors).toBe(0)
    expect(result.regions).toHaveLength(1)
    expect(result.regions[0]).toMatchObject({
      m2: 13.75,
      external: false,
      holes: [expect.any(Array)],
    })
  })
  it('clips a diagonal wall and identifies both open sides as exterior', () => {
    const barrier: XZ[] = [
      [0, 0],
      [1, 0],
      [5, 4],
      [5, 5],
    ]
    const result = regions([square], [{ id: 2, rings: [barrier] }], [], 1e-6)
    expect(result.errors).toBe(0)
    expect(result.regions.map((r) => [r.external, r.m2])).toEqual([
      [true, 12.5],
      [true, 8],
    ])
  })
  it('preserves uncertain openings instead of sealing them', () => {
    const voidRing: XZ[] = [
      [1, 0],
      [2, 0],
      [2, 5],
      [1, 5],
    ]
    const result = resolveOpenings(
      [{ id: 3, host: 1, kind: 'unknown' }],
      [{ id: 1, rings: [square] }],
      [{ id: 3, rings: [voidRing] }],
      1e-6,
    )
    expect(result.uncertain).toEqual([3])
    expect(result.closures).toHaveLength(0)
  })
})
describe('IFC section topology', () => {
  it('repairs an isolated 2 mm gap only within the repair distance', () => {
    const edges = chain([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0.002],
    ])
    const before = reconstruct(edges, 1e-6, 0.001)
    expect(before.gaps).toHaveLength(2)
    expect(before.contours[0].rings).toHaveLength(0)
    const after = reconstruct(edges, 1e-6, 0.002)
    expect(after.repairs).toEqual([{ id: 1, a: [0, 0], b: [0, 0.002] }])
    expect(after.gaps).toHaveLength(0)
    expect(after.contours[0].rings.map(area)).toEqual([1])
  })
  it('splits crossing edges and ignores reversed partial duplicates', () => {
    const edges = chain([
      [0, 0],
      [2, 2],
      [0, 2],
      [2, 0],
      [0, 0],
    ])
    edges.push(
      ...chain([
        [1, 0],
        [2, 0],
      ]),
    )
    expect(reconstruct(edges, 1e-6, 0).contours[0].rings.map(area)).toEqual([
      1, 1,
    ])
  })
  it('keeps ambiguous and unrelated endpoints open', () => {
    const edges = [
      ...chain([
        [0, 0],
        [1, 0],
      ]),
      ...chain(
        [
          [0, 0.001],
          [1, 0.001],
        ],
        2,
      ),
    ]
    expect(reconstruct(edges, 1e-6, 0.002).repairs).toEqual([])
    expect(
      reconstruct(
        edges.map((e) => ({ ...e, id: 1 })),
        1e-6,
        2,
      ).repairs,
    ).toEqual([])
  })
})
