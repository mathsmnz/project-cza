import { describe, expect, it } from 'vitest'
import { createGroundFloorAreaAccumulator } from '../src/area/ground-floor.js'

const add = (m: ReturnType<typeof createGroundFloorAreaAccumulator>, y: number, visible = true) =>
  m.addTriangle({x:0,y,z:0}, {x:0,y,z:2}, {x:3,y,z:0}, visible)

describe('ground-floor slab area', () => {
  it('includes floors at 0.10 m and excludes upper slabs', () => {
    const m = createGroundFloorAreaAccumulator()
    add(m, 0.100000001); add(m, 0.1001); add(m, 2.48)
    expect(m.result().value).toBe(6)
  })
  it('is independent of the model elevation', () => {
    const m = createGroundFloorAreaAccumulator()
    add(m, 122.5); add(m, 125)
    expect(m.result()).toEqual({value:3,elevation:122.5})
  })
  it('does not promote an upper slab when the ground floor is hidden', () => {
    const m = createGroundFloorAreaAccumulator()
    add(m, 0.1, false); add(m, 2.48)
    expect(m.result().value).toBe(0)
  })
  it('rejects missing floors, vertical faces, and undersides instead of using a bounding box', () => {
    const m = createGroundFloorAreaAccumulator()
    m.addTriangle({x:0,y:0,z:0}, {x:3,y:0,z:0}, {x:0,y:0,z:2})
    m.addTriangle({x:0,y:0,z:0}, {x:0,y:3,z:0}, {x:0,y:0,z:2})
    expect(() => m.result()).toThrow('FLOOR')
  })
})
