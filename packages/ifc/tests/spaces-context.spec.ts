import { expect, it, vi } from 'vitest'
import { Box3, MeshStandardMaterial, Scene, Vector3 } from 'three'
import { showRoomContext } from '../src/spaces/context'
import { floorHighlight, roomHighlight } from '../src/spaces/highlight'
import { concave } from '../src/spaces/examples'
import type { Context } from '../src/internal/context'

it('restores shared materials and shadows without undoing an intervening style change', () => {
  const pen = {
    scale: vi.fn(),
    translate: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
  }
  vi.stubGlobal('document', {
    createElement: () => ({ getContext: () => pen }),
  })
  try {
    const original = [new MeshStandardMaterial()]
    const items = [true, false].map((castShadow) => ({
      mesh: { material: original, castShadow, receiveShadow: true },
    }))
    const ctx = { model: { items } } as unknown as Context
    const restore = showRoomContext(ctx, concave.regions[0], 'isolate')!
    const first = items[0].mesh,
      second = items[1].mesh
    expect(first.material[0]).not.toBe(original[0])
    expect(first.material[0]).toBe(second.material[0])
    expect(first.castShadow).toBe(false)
    const dispose = vi.spyOn(first.material[0], 'dispose')
    const changed = [new MeshStandardMaterial()]
    second.material = changed
    restore()
    expect(first.material).toBe(original)
    expect(first.castShadow).toBe(true)
    expect(first.receiveShadow).toBe(true)
    expect(second.material).toBe(changed)
    expect(dispose).toHaveBeenCalledOnce()
    expect(pen.fill).toHaveBeenCalledWith('evenodd')
  } finally {
    vi.unstubAllGlobals()
  }
})
it('shows an x-ray selection through the model and releases every layer', () => {
  const scene = new Scene()
  const room = { ...concave.regions[0], floorY: 3, heightM: 2.7 }
  const { floor, dispose } = roomHighlight(room, true)
  scene.add(floor)
  const bounds = new Box3().setFromObject(floor)
  expect(bounds.min.y).toBeCloseTo(3.012)
  expect(bounds.max.y).toBeCloseTo(5.68)
  expect(floor.children).toHaveLength(2)
  const released = vi.fn()
  floor.traverse((object) => {
    const layer = object as typeof floor
    expect(layer.material.depthTest).toBe(false)
    expect(layer.material.depthWrite).toBe(false)
    layer.geometry.addEventListener('dispose', released)
    layer.material.addEventListener('dispose', released)
  })
  dispose()
  expect(scene.children).toHaveLength(0)
  expect(released).toHaveBeenCalledTimes(6)
  const plan = roomHighlight(room, false)
  expect(plan.floor.children).toHaveLength(0)
  expect(plan.floor.material.depthTest).toBe(true)
  plan.dispose()
})
it('preserves holes, XZ scale and floor offset in a plan highlight', () => {
  const mark = floorHighlight(
    [
      {
        outer: [
          [1, 2],
          [5, 2],
          [5, 6],
          [1, 6],
        ],
        holes: [
          [
            [2, 3],
            [3, 3],
            [3, 4],
            [2, 4],
          ],
        ],
      },
    ],
    -1,
  )
  mark.updateMatrixWorld()
  const positions = mark.geometry.attributes.position
  const indices = mark.geometry.index!
  const point = (i: number) =>
    new Vector3()
      .fromBufferAttribute(positions, indices.getX(i))
      .applyMatrix4(mark.matrixWorld)
  let area = 0
  for (let i = 0; i < indices.count; i += 3) {
    const a = point(i),
      b = point(i + 1),
      c = point(i + 2)
    expect(a.y).toBeCloseTo(-0.988)
    expect(a.z).toBeGreaterThanOrEqual(2)
    area += b.sub(a).cross(c.sub(a)).length() / 2
  }
  expect(area).toBeCloseTo(15)
  mark.geometry.dispose()
  mark.material.dispose()
})
