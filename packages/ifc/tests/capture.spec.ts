import { afterEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
vi.mock('@thatopen/components', () => ({ Hider: class {} }))
vi.mock('@thatopen/components-front', () => ({ Plans: class {} }))
import {
  createCapture,
  type CaptureScreenshotOptions,
} from '../src/capture/index'
import { register, type Context } from '../src/internal/context'
import type { IfcViewer } from '../src/core/index'

afterEach(() => vi.unstubAllGlobals())
it.each((['structural', 'model', 'current-view'] as const).flatMap(colors =>
  (['render failure', 'success', 'encoding failure'] as const).map(outcome => ({ colors, outcome })),
))(
  'preserves $colors capture policy and a live animation loop after $outcome',
  async ({ colors, outcome }) => {
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
      // The SDK stops scheduling frames if components.enabled is false here.
      expect(ctx.components.enabled).toBe(true)
      expect(ctx.world.enabled).toBe(false)
      callback()
      return 1
    })
    vi.stubGlobal('ImageData', class { constructor(..._args: unknown[]) {} })
    vi.stubGlobal('document', { createElement: () => ({
      getContext: () => ({ putImageData: vi.fn() }),
      toBlob: (callback: (blob: Blob | null) => void) => callback(
        outcome === 'encoding failure' ? null : new Blob(['png'], { type: 'image/png' }),
      ),
    }) })
    const camera = new THREE.OrthographicCamera(-3, 3, 2, -2)
    camera.position.set(1, 2, 3)
    const initialCamera = camera.clone()
    const material = new THREE.MeshBasicMaterial({ color: 'red' })
    const cloneMaterial = vi.spyOn(material, 'clone')
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material)
    const fragment = {
      mesh,
      hiddenItems: new Set([7]),
      setVisibility: vi.fn(function (visible: boolean, ids?: Set<number>) {
        if (visible) fragment.hiddenItems.clear()
        else for (const id of ids ?? []) fragment.hiddenItems.add(id)
      }),
    }
    const renderer = {
      autoClear: false,
      getClearColor: (v: THREE.Color) => v.set('blue'),
      getClearAlpha: () => 0.5,
      getPixelRatio: () => 2,
      getSize: (v: THREE.Vector2) => v.set(900, 600),
      getRenderTarget: () => null,
      getViewport: (v: THREE.Vector4) => v.set(1, 2, 900, 600),
      getScissor: (v: THREE.Vector4) => v.set(3, 4, 100, 100),
      getScissorTest: () => true,
      setClearColor: vi.fn(),
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
      setRenderTarget: vi.fn(),
      setViewport: vi.fn(),
      setScissor: vi.fn(),
      setScissorTest: vi.fn(),
      render: vi.fn(() => {
        if (outcome === 'render failure') throw new Error('GPU failure')
      }),
      readRenderTargetPixels: vi.fn(),
    }
    const background = new THREE.Color('white')
    const controls = {
      getPosition: (v: THREE.Vector3) => v.copy(camera.position),
      getTarget: (v: THREE.Vector3) => v.set(0, 0, 0),
      fitToSphere: vi.fn(async (_sphere: THREE.Sphere, _animate: boolean) => {
        camera.position.set(10, 20, 30)
        camera.zoom = 3
      }),
      zoomTo: vi.fn(async (zoom: number, _animate: boolean) => { camera.zoom = zoom }),
      setLookAt: vi.fn(async () => {}),
    }
    const hider = { set: vi.fn(() => fragment.hiddenItems.add(8)) }
    const ctx = {
      world: {
        enabled: true,
        renderer: { three: renderer },
        scene: { three: { background } },
        camera: { three: camera, controls },
      },
      model: {
        items: [fragment],
        boundingBox: new THREE.Box3(
          new THREE.Vector3(-1, -1, -1),
          new THREE.Vector3(1, 1, 1),
        ),
        getFragmentMap: () => ({}),
      },
      grid: { visible: false },
      components: {
        enabled: true,
        get: (type: any) =>
          type.name === 'Hider' ? hider : { currentPlan: {}, list: [] },
      },
      classifier: { find: () => ({ a: new Set([8]) }) },
      fragments: { list: new Map([['a', fragment]]) },
      assertReady: () => {},
      run: (work: () => Promise<unknown>) => work(),
    } as unknown as Context
    const viewer = {} as IfcViewer
    register(viewer, ctx)
    const policy: CaptureScreenshotOptions =
      colors === 'model'
        ? {
            colors,
            framing: 'origin-scaled',
            resolution: { mode: 'viewport', scale: 4 },
          }
        : colors === 'current-view' ? {colors:'model',framing:'current-view'} : {}
    const capture = createCapture(viewer).capture('test.ifc', {
        hiddenElementIds: [8],
        ...policy,
        ...(outcome !== 'render failure' ? { resolution: { mode: 'longest-edge' as const, pixels: 4 } } : {}),
      })
    if (outcome === 'success') {
      expect((await capture).name).toBe('test.png')
    } else {
      await expect(capture).rejects.toThrow(outcome === 'render failure' ? 'GPU failure' : 'PNG encoding failed')
    }
    expect(cloneMaterial.mock.calls.length > 0).toBe(colors === 'structural')
    expect(controls.zoomTo).toHaveBeenCalledWith(initialCamera.zoom, false)
    expect(camera.zoom).toBe(initialCamera.zoom)
    if (colors === 'current-view') expect(controls.fitToSphere).not.toHaveBeenCalled()
    else expect(controls.fitToSphere.mock.calls[0]![0].radius).toBeCloseTo(
        colors === 'model' ? 0.8 : Math.sqrt(12) * 0.6,
      )
    expect(renderer.setViewport).toHaveBeenCalledWith(
      0,
      0,
      outcome !== 'render failure' ? 4 : colors === 'model' ? 3600 : 4000,
      outcome !== 'render failure' ? 2 : colors === 'model' ? 2400 : 2666,
    )
    expect(mesh.material).toBe(material)
    expect(fragment.hiddenItems).toEqual(new Set([7]))
    expect(ctx.grid!.visible).toBe(false)
    expect(ctx.components.enabled).toBe(true)
    expect(ctx.world.enabled).toBe(true)
    expect(ctx.world.scene.three.background).toBe(background)
    expect(camera.position).toEqual(initialCamera.position)
    expect(camera.left).toBe(initialCamera.left)
    expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null)
    expect(renderer.setViewport).toHaveBeenLastCalledWith(
      new THREE.Vector4(1, 2, 900, 600),
    )
    expect(renderer.setScissorTest).toHaveBeenLastCalledWith(true)
    expect(renderer.setPixelRatio).toHaveBeenLastCalledWith(2)
    expect(renderer.autoClear).toBe(false)
    vi.unstubAllGlobals()
  },
)
