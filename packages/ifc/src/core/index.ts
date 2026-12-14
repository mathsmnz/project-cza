import * as THREE from 'three'
import * as OBC from '@thatopen/components'
import * as OBCF from '@thatopen/components-front'
import * as WEBIFC from 'web-ifc'
import wasmUrl from 'web-ifc/web-ifc.wasm?url'
import threadedWasmUrl from 'web-ifc/web-ifc-mt.wasm?url'
import { register, type Context } from '../internal/context'
import { signal, type Readable } from '../internal/signal'
import { createSession } from '../internal/session'
import { setupBoundingBox } from '../internal/bounds'
export type { Readable } from '../internal/signal'

export type ViewerStatus =
  | 'initializing'
  | 'empty'
  | 'loading'
  | 'ready'
  | 'error'
  | 'disposed'
export interface ViewerState {
  status: ViewerStatus
  error?: { operation: 'initialize' | 'load'; cause: unknown }
}
export interface IfcViewer {
  readonly state: Readable<ViewerState>
  initialize(container: HTMLElement): Promise<void>
  load(bytes: ArrayBuffer, name: string): Promise<boolean>
  dispose(): Promise<void>
}
export const reinforcedEntityExclusions = [
  WEBIFC.IFCTENDONANCHOR,
  WEBIFC.IFCREINFORCINGBAR,
  WEBIFC.IFCREINFORCINGELEMENT,
]
export const architecturalEntityExclusions = [
  ...reinforcedEntityExclusions,
  WEBIFC.IFCSPACE,
  WEBIFC.IFCSITE,
  WEBIFC.IFCGRID,
  WEBIFC.IFCANNOTATION,
]

export function createIfcViewer(
  options: {
    excludedCategories?: readonly number[]
    bounds?: 'architectural' | 'all'
  } = {},
): IfcViewer {
  const components = new OBC.Components()
  const fragments = components.get(OBC.FragmentsManager)
  const loader = components.get(OBC.IfcLoader)
  const state = signal<ViewerState>({ status: 'initializing' })
  let observer: ResizeObserver | undefined
  let initialization: Promise<void> | undefined
  const ctx = {
    components,
    fragments,
    classifier: components.get(OBC.Classifier),
    highlighter: components.get(OBCF.Highlighter),
    initialized: new Set(),
    loaded: new Set(),
    cleared: new Set(),
    cleanup: new Set(),
    modelName: '',
    isCurrent: () => false,
  } as unknown as Context
  async function clearModel() {
    for (const clear of ctx.cleared) await clear()
    ctx.highlighter.clear()
    ctx.classifier.list = {}
    if (ctx.model) {
      ctx.world.scene.three.remove(ctx.model)
      fragments.disposeGroup(ctx.model)
      ctx.model = undefined!
    }
  }
  const session = createSession(() => {
    observer?.disconnect()
    try {
      for (const cleanup of ctx.cleanup) cleanup()
    } finally {
      ctx.cleanup.clear()
      components.dispose()
    }
  })
  ctx.run = session.run
  ctx.assertReady = () => {
    if (state.value.status !== 'ready')
      throw new Error('IFC model is not ready')
  }
  const viewer: IfcViewer = {
    state,
    initialize(container) {
      if (session.disposed)
        return Promise.reject(new Error('IFC viewer is disposed'))
      return (initialization ??= session.run(async () => {
        try {
          const world = components
            .get(OBC.Worlds)
            .create<
              OBC.SimpleScene,
              OBC.OrthoPerspectiveCamera,
              OBCF.PostproductionRenderer
            >()
          ctx.world = world
          world.scene = new OBC.SimpleScene(components)
          world.renderer = new OBCF.PostproductionRenderer(
            components,
            container,
          )
          world.camera = new OBC.OrthoPerspectiveCamera(components)
          world.renderer.postproduction.enabled = true
          world.scene.setup()
          world.scene.three.background = new THREE.Color(0xffffff)
          await world.camera.controls.setLookAt(12, 6, 8, 0, 0, -10, false)
          ctx.grid = components.get(OBC.Grids).create(world)
          ctx.grid.three.position.y -= 1.5
          ctx.grid.config.color.setHex(0x000000)
          world.renderer.postproduction.customEffects.excludedMeshes.push(
            ctx.grid.three,
          )
          ctx.highlighter.setup({ world })
          ctx.highlighter.zoomToSelection = true
          for (const initialize of ctx.initialized) initialize()
          observer = new ResizeObserver(() => world.renderer?.resize())
          observer.observe(container)
          components.init()
          // Resolve the installed web-ifc binaries through Vite, without CDN discovery.
          await loader.setup({
            autoSetWasm: false,
            customLocateFileHandler: (file: string, prefix: string) => {
              if (file === 'web-ifc.wasm') return wasmUrl
              if (file === 'web-ifc-mt.wasm') return threadedWasmUrl
              return prefix + file
            },
          })
          for (const category of options.excludedCategories ??
            reinforcedEntityExclusions)
            loader.settings.excludedCategories.add(category)
          // Spaces are read independently. Their solids would obscure the rooms.
          loader.settings.excludedCategories.add(WEBIFC.IFCSPACE)
          loader.settings.webIfc.COORDINATE_TO_ORIGIN = true
          if (!session.disposed) state.value = { status: 'empty' }
        } catch (cause) {
          if (!session.disposed)
            state.value = {
              status: 'error',
              error: { operation: 'initialize', cause },
            }
          throw cause
        }
      }))
    },
    load(bytes, name) {
      const current = session.nextLoad()
      return session.run(async () => {
        if (!current()) return false
        if (!ctx.world)
          throw new Error('Initialize the IFC viewer before loading')
        ctx.isCurrent = current
        state.value = { status: 'loading' }
        try {
          await clearModel()
          if (!current()) return false
          const loaded = await loader.load(new Uint8Array(bytes))
          if (!current()) {
            fragments.disposeGroup(loaded)
            return false
          }
          ctx.model = loaded
          ctx.modelName = name
          loaded.name = name
          ctx.world.scene.three.add(loaded)
          setupBoundingBox(ctx, loaded, options.bounds)
          for (const update of ctx.loaded) {
            await update()
            if (!current()) {
              await clearModel()
              return false
            }
          }
          state.value = { status: 'ready' }
          return true
        } catch (cause) {
          if (current())
            state.value = {
              status: 'error',
              error: { operation: 'load', cause },
            }
          throw cause
        }
      })
    },
    dispose() {
      state.value = { status: 'disposed' }
      return session.dispose()
    },
  }
  register(viewer, ctx)
  return viewer
}
