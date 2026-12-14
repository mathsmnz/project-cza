import { expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { register, type Context } from '../src/internal/context'
import type { IfcViewer } from '../src/core'
import { createVisibilityControls } from '../src/visibility'
import { setupBoundingBox } from '../src/internal/bounds'
import { prepareClipGeometry } from '../src/plans/clipGeometry'

it('indexes late clipping meshes once and excludes empty fragments', () => {
  const geometry = Object.assign(new THREE.BoxGeometry(), {
    boundsTree: undefined as object | undefined,
    computeBoundsTree: vi.fn(() => {
      geometry.boundsTree = {}
    }),
  })
  expect(prepareClipGeometry(geometry)).toBe(true)
  expect(prepareClipGeometry(geometry)).toBe(true)
  expect(geometry.computeBoundsTree).toHaveBeenCalledOnce()
  expect(prepareClipGeometry(new THREE.BufferGeometry())).toBe(false)
})

vi.mock('@thatopen/components', () => ({
  Hider: class {},
  BoundingBoxer: class {},
  Classifier: class {},
}))

it('combines manual exclusions with all roofs including roof slabs', async () => {
  const viewer = {} as IfcViewer
  const loaded = new Set<() => Promise<void>>()
  const hidden = new Set<number>()
  register(viewer, {
    loaded,
    cleared: new Set(),
    isCurrent: () => true,
    assertReady: () => {},
    run: (fn: () => Promise<void>) => fn(),
    classifier: {
      find: ({ entities: [entity] }: { entities: string[] }) => ({
        fragment: new Set(entity === 'IFCROOF' ? [3] : [1, 2, 4]),
      }),
    },
    model: {
      getProperties: async (id: number) => ({
        PredefinedType: { value: id === 2 ? 'ROOF' : 'FLOOR' },
      }),
      getFragmentMap: (ids: number[]) => ids,
    },
    components: {
      get: () => ({
        set: (visible: boolean, ids: number[]) =>
          ids.forEach((id) => (visible ? hidden.delete(id) : hidden.add(id))),
      }),
    },
  } as unknown as Context)
  const controls = createVisibilityControls(viewer)
  for (const load of loaded) await load()
  await controls.applyHiddenElements([1, 3], true)
  expect(hidden).toEqual(new Set([1, 2, 3]))
  await controls.applyHiddenElements([1, 3], false)
  expect(hidden).toEqual(new Set([1, 3]))
  await controls.applyHiddenElements([], false)
  expect(hidden.size).toBe(0)
})

it('retains the actual centre of offset IFC geometry in both profiles', () => {
  const box = new THREE.Box3(
    new THREE.Vector3(2, 1, 7),
    new THREE.Vector3(8, 3, 15),
  )
  const model = { uuid: 'sample', boundingBox: new THREE.Box3() }
  const camera = new THREE.PerspectiveCamera()
  const ctx = {
    components: {
      get: () => ({
        reset: vi.fn(),
        byModel: vi.fn(),
        byEntity: vi.fn(),
        find: () => ({}),
        add: vi.fn(),
        get: () => box.clone(),
      }),
    },
    world: { camera: { three: camera } },
  } as unknown as Context
  for (const profile of ['architectural', 'all'] as const) {
    setupBoundingBox(ctx, model as Context['model'], profile)
    expect(model.boundingBox.getCenter(new THREE.Vector3()).toArray()).toEqual([
      5, 2, 11,
    ])
    expect(camera.position.z).toBeGreaterThan(box.max.z)
  }
})
