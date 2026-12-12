import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { layoutDimensions, orientedBounds, type DimensionValue } from '../src/dimensions/geometry'

describe('IFC dimensions', () => {
  const corners = [0, 5].flatMap(x => [0, 2.5].flatMap(y => [0, 0.15].map(z =>
    new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 4),
  )))
  const bounds = orientedBounds(corners)
  const values: DimensionValue[] = [
    { axis: 'x', name: 'Comprimento', value: 5, approximate: true },
    { axis: 'y', name: 'Altura', value: 2.5, approximate: true },
    { axis: 'z', name: 'Espessura', value: 0.15, approximate: true },
  ]

  it('measures a diagonal wall in its own axes', () => {
    expect(bounds.ranges[0]?.length).toBeCloseTo(5)
    expect(bounds.ranges[1]?.length).toBeCloseTo(2.5)
    expect(bounds.ranges[2]?.length).toBeCloseTo(0.15)
  })

  it('keeps only horizontal cotas in plan and separates the labels', () => {
    const project = (point: Vector3) => ({ x: 240 + point.x * 45, y: 250 + point.z * 45 })
    const lines = layoutDimensions(bounds, values, project, 640, 480, 1.35)
    expect(lines.map(({ axis }) => axis)).toEqual(['x', 'z'])
    expect(lines[0]?.label).not.toEqual(lines[1]?.label)
  })
})
