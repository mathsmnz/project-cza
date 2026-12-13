import { Vector3 } from 'three'
import * as IFC from 'web-ifc'
import { describe, expect, it, vi } from 'vitest'
import {
  assessHorizontalRegularity,
  layoutDimensions,
  orientedBounds,
  type DimensionValue,
} from '../src/dimensions/geometry'
import { indexElementQuantities, isQuantityCompatible } from '../src/dimensions/quantities'

describe('IFC dimensions and quantities (N3.4)', () => {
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

  it('distinguishes regular rectangular slabs from irregular L-shaped slabs', () => {
    const rectVerts = [0, 6].flatMap(x => [0, 0.15].flatMap(y => [0, 4].map(z => new Vector3(x, y, z))))
    const rectBounds = orientedBounds(rectVerts)
    expect(assessHorizontalRegularity(rectVerts, rectBounds, 24).regular).toBe(true)

    // 14 m² L-shaped slab inside 5x4 = 20 m² OBB -> fillRatio = 0.70 -> irregular!
    const lRing = [[0, 0], [5, 0], [5, 2], [2, 2], [2, 4], [0, 4]] as const
    const lVerts = lRing.flatMap(([x, z]) => [new Vector3(x, 0, z), new Vector3(x, 0.15, z)])
    const lBounds = orientedBounds(lVerts)
    const assessed = assessHorizontalRegularity(lVerts, lBounds, 14)
    expect(assessed.regular).toBe(false)
    expect(assessed.fillRatio).toBeCloseTo(0.7)
  })

  it('indexes compatible IFC element quantities and rejects wildly mismatched values', async () => {
    const model = {
      getAllPropertiesOfType: vi.fn(async (type: number) => {
        if (type === IFC.IFCRELDEFINESBYPROPERTIES) {
          return {
            1: { RelatingPropertyDefinition: { value: 10 }, RelatedObjects: [{ value: 100 }] },
          }
        }
        if (type === IFC.IFCELEMENTQUANTITY) {
          return {
            10: { Quantities: [{ value: 11 }, { value: 12 }, { value: 13 }] },
          }
        }
        if (type === IFC.IFCQUANTITYLENGTH) {
          return {
            11: { Name: { value: 'Length' }, LengthValue: { value: 4.85 } },
            12: { Name: { value: 'Height' }, LengthValue: { value: 2.8 } },
          }
        }
        if (type === IFC.IFCQUANTITYAREA) {
          return {
            13: { Name: { value: 'NetSideArea' }, AreaValue: { value: 13.58 } },
          }
        }
        return undefined
      }),
    }
    const map = await indexElementQuantities(model, 1)
    expect(map.get(100)).toEqual({ length: 4.85, height: 2.8, area: 13.58 })
    expect(isQuantityCompatible(4.85, 4.9)).toBe(true)
    expect(isQuantityCompatible(4850, 4.9)).toBe(false)
    expect(isQuantityCompatible(0, 4.9)).toBe(false)
  })
})
