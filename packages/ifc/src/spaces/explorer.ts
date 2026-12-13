import type { IfcViewer, Readable } from '../core'
import { signal } from '../internal/signal'
import { createSpaceAnalysis, type SpaceState } from './client'
import { getSpaceStoreys } from './storeys'
import { spaceVersion } from './contract'
import { contextOf } from '../internal/context'
import { floorHighlight } from './highlight'
import { showRoomContext, type SpaceMode } from './context'

/** Keeps the published IFC available for lazy analysis, without a second download. */
export function createSpaceExplorer(
  viewer: IfcViewer,
  setCutHeight?: (planId: string, y: number) => void,
) {
  const analysis = createSpaceAnalysis(viewer)
  const state = signal<SpaceState>(analysis.state.value)
  const available = signal(false)
  let source:
    | { model: string; bytes: ArrayBuffer; revision: string }
    | undefined
  let revision = 0
  let request = 0
  let disposed = false
  let activePlan = ''
  let restore: (() => void) | undefined
  function context(id?: string, mode?: SpaceMode) {
    restore?.()
    restore = undefined
    if (disposed || !mode || !id) return
    const room = state.value.regions.find((r) => r.id === id)
    if (room) restore = showRoomContext(contextOf(viewer), room, mode)
  }
  let highlight: ReturnType<typeof floorHighlight> | undefined
  function mark(id?: string) {
    if (highlight) {
      highlight.removeFromParent()
      highlight.geometry.dispose()
      highlight.material.dispose()
      highlight = undefined
    }
    if (!id || disposed) return
    const room = state.value.regions.find((r) => r.id === id)
    if (!room?.footprints.length) return
    highlight = floorHighlight(room.footprints, room.floorY)
    contextOf(viewer).world.scene.three.add(highlight)
  }
  const stopAnalysis = analysis.state.subscribe((next) => {
    state.value = next
    const floor = next.regions.find((r) => r.footprints.length)
    if (floor && activePlan) setCutHeight?.(activePlan, floor.floorY + 1.2)
  })

  function close() {
    context()
    mark()
    ++request
    analysis.cancel()
  }
  function reset() {
    source = undefined
    available.value = false
    close()
  }
  function attach(bytes: ArrayBuffer, model: string) {
    if (disposed || viewer.state.value.status !== 'ready') return
    close()
    // A local replacement can have exactly the same filename and byte length.
    source = { bytes, model, revision: String(++revision) }
    available.value = true
  }
  async function open(planId: string) {
    close()
    if (!source || disposed) return
    const ticket = request
    const pending = {
      model: source.model,
      storeyId: '',
      regions: [] as [],
      warnings: [] as string[],
    }
    state.value = { ...pending, status: 'loading' }
    try {
      const floors = await getSpaceStoreys(viewer)
      if (ticket !== request) return
      const floor = floors.find((f) => f.planId === planId)
      if (!floor) {
        state.value = {
          ...pending,
          status: 'empty',
          version: spaceVersion,
          warnings: ['Pavimento sem correspondência no IFC.'],
        }
        return
      }
      activePlan = floor.planId
      analysis.analyze({ ...source, storeyId: floor.storeyId })
    } catch {
      if (ticket === request)
        state.value = {
          ...pending,
          status: 'error',
          warnings: ['Não foi possível consultar este pavimento.'],
        }
    }
  }
  let unsubscribe: (() => void) | undefined
  function dispose() {
    if (disposed) return
    disposed = true
    reset()
    unsubscribe?.()
    stopAnalysis()
    analysis.dispose()
  }
  unsubscribe = viewer.state.subscribe(({ status }) => {
    if (status === 'disposed') dispose()
    else if (status !== 'ready') reset()
  })
  if (disposed) unsubscribe()
  return {
    context,
    mark,
    attach,
    open,
    close,
    dispose,
    available: available as Readable<boolean>,
    state: state as Readable<SpaceState>,
  }
}

export type SpaceExplorer = ReturnType<typeof createSpaceExplorer>
