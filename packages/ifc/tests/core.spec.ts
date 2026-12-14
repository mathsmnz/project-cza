import { beforeEach, describe, expect, it, vi } from 'vitest'
import { IfcLoader } from '@thatopen/components'
import wasmUrl from 'web-ifc/web-ifc.wasm?url'
import threadedWasmUrl from 'web-ifc/web-ifc-mt.wasm?url'
import * as THREE from 'three'

const mocks = vi.hoisted(() => ({
  instances: [] as any[],
  loads: [] as Array<Promise<any>>,
}))
vi.mock('@thatopen/components', () => {
  class FragmentsManager {}
  class IfcLoader {}
  class Classifier {}
  class Worlds {}
  class Grids {}
  class SimpleScene {
    three = new THREE.Scene()
    setup() {}
  }
  class OrthoPerspectiveCamera {
    controls = { setLookAt: vi.fn(async () => {}) }
  }
  class Components {
    enabled = false
    services = new Map<any, any>()
    dispose = vi.fn()
    init = vi.fn()
    constructor() {
      mocks.instances.push(this)
    }
    get(type: any) {
      if (!this.services.has(type)) {
        const service =
          type === IfcLoader
            ? {
                setup: vi.fn(async () => {}),
                settings: { excludedCategories: new Set(), webIfc: {} },
                load: vi.fn(() => mocks.loads.shift()),
              }
            : type === FragmentsManager
              ? { disposeGroup: vi.fn() }
              : type === Worlds
                ? { create: () => ({}) }
                : type === Grids
                  ? {
                      create: () => ({
                        three: new THREE.Object3D(),
                        config: { color: new THREE.Color() },
                      }),
                    }
                  : type === Classifier
                    ? { list: {} }
                    : { setup: vi.fn(), clear: vi.fn() }
        this.services.set(type, service)
      }
      return this.services.get(type)
    }
  }
  return {
    Components,
    FragmentsManager,
    IfcLoader,
    Classifier,
    Worlds,
    Grids,
    SimpleScene,
    OrthoPerspectiveCamera,
  }
})
vi.mock('@thatopen/components-front', () => ({
  Highlighter: class {},
  PostproductionRenderer: class {
    postproduction = { enabled: false, customEffects: { excludedMeshes: [] } }
    resize = vi.fn()
  },
}))
vi.mock('../src/internal/bounds', () => ({ setupBoundingBox: vi.fn() }))
import { createIfcViewer } from '../src/core/index'
import { contextOf } from '../src/internal/context'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const model = () => Object.assign(new THREE.Object3D(), { name: '', items: [] })
const observers: any[] = []
beforeEach(() => {
  mocks.instances.length = 0
  mocks.loads.length = 0
  observers.length = 0
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
      constructor() {
        observers.push(this)
      }
    },
  )
})

describe('viewer ownership and loading', () => {
  it('uses bundled IFC binaries without CDN discovery', async () => {
    const viewer = createIfcViewer()
    await viewer.initialize({} as HTMLElement)
    const loader = mocks.instances[0].get(IfcLoader)
    const options = loader.setup.mock.calls[0][0]
    expect(options.autoSetWasm).toBe(false)
    expect(options.customLocateFileHandler('web-ifc.wasm', '')).toBe(wasmUrl)
    expect(options.customLocateFileHandler('web-ifc-mt.wasm', '')).toBe(threadedWasmUrl)
    await viewer.dispose()
  })

  it('creates independent managers/worlds and disposes each exactly once', async () => {
    const a = createIfcViewer()
    const b = createIfcViewer()
    await Promise.all([
      a.initialize({} as HTMLElement),
      b.initialize({} as HTMLElement),
    ])
    expect(contextOf(a).components).not.toBe(contextOf(b).components)
    expect(contextOf(a).world).not.toBe(contextOf(b).world)
    await a.dispose()
    await a.dispose()
    expect(mocks.instances[0].dispose).toHaveBeenCalledTimes(1)
    expect(observers[0].disconnect).toHaveBeenCalledTimes(1)
    expect(b.state.value.status).toBe('empty')
    expect(mocks.instances[1].dispose).not.toHaveBeenCalled()
    await b.dispose()
  })

  it('discards an in-flight stale model and publishes only the latest load', async () => {
    const viewer = createIfcViewer()
    await viewer.initialize({} as HTMLElement)
    const old = deferred<any>()
    const staleModel = model()
    const latestModel = model()
    mocks.loads.push(old.promise, Promise.resolve(latestModel))
    const first = viewer.load(new ArrayBuffer(1), 'old.ifc')
    await vi.waitFor(() => expect(viewer.state.value.status).toBe('loading'))
    const second = viewer.load(new ArrayBuffer(1), 'new.ifc')
    old.resolve(staleModel)
    expect(await first).toBe(false)
    expect(await second).toBe(true)
    expect(contextOf(viewer).fragments.disposeGroup).toHaveBeenCalledWith(
      staleModel,
    )
    expect(contextOf(viewer).model).toBe(latestModel)
    expect(viewer.state.value.status).toBe('ready')
    await viewer.dispose()
  })

  it('defers engine destruction until parsing settles without publishing after unmount', async () => {
    const viewer = createIfcViewer()
    await viewer.initialize({} as HTMLElement)
    const parse = deferred<any>()
    mocks.loads.push(parse.promise)
    const load = viewer.load(new ArrayBuffer(1), 'pending.ifc')
    await vi.waitFor(() => expect(viewer.state.value.status).toBe('loading'))
    const dispose = viewer.dispose()
    expect(viewer.state.value.status).toBe('disposed')
    expect(mocks.instances[0].dispose).not.toHaveBeenCalled()
    const stale = model()
    parse.resolve(stale)
    expect(await load).toBe(false)
    await dispose
    expect(viewer.state.value.status).toBe('disposed')
    expect(mocks.instances[0].dispose).toHaveBeenCalledTimes(1)
    await expect(viewer.load(new ArrayBuffer(1), 'late.ifc')).rejects.toThrow(
      'disposed',
    )
  })

  it('exposes a load failure and permits a successful retry', async () => {
    const viewer = createIfcViewer()
    await viewer.initialize({} as HTMLElement)
    const failure = deferred<any>()
    mocks.loads.push(failure.promise)
    const load = viewer.load(new ArrayBuffer(1), 'broken.ifc')
    failure.resolve(Promise.reject(new Error('bad IFC')))
    await expect(load).rejects.toThrow('bad IFC')
    expect(viewer.state.value.error?.operation).toBe('load')
    mocks.loads.push(Promise.resolve(model()))
    expect(await viewer.load(new ArrayBuffer(1), 'valid.ifc')).toBe(true)
    expect(viewer.state.value).toEqual({ status: 'ready' })
    await viewer.dispose()
  })
})
