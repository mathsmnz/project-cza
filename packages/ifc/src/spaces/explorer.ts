import type { IfcViewer, Readable } from '../core'
import { signal } from '../internal/signal'
import { analyzeStoreys, createSpaceAnalysis, type SpaceState } from './client'
import {
  archiveKey,
  nameKey,
  readArchive,
  type Archive,
  type SpaceFiles,
} from './archive'
export type { SpaceFiles } from './archive'
import { getSpaceStoreys } from './storeys'
import { projectReferences, type Reference } from './references'
import { spaceVersion, type SpaceResult } from './contract'
import { contextOf } from '../internal/context'
import { roomHighlight } from './highlight'
import { showRoomContext, type SpaceMode } from './context'

/** Keeps the published IFC available for lazy analysis, without a second download. */
export function createSpaceExplorer(
  viewer: IfcViewer,
  setCutHeight?: (planId: string, y: number) => void,
) {
  const analysis = createSpaceAnalysis(viewer)
  const state = signal<SpaceState>(analysis.state.value)
  const available = signal(false)
  const freshMetadata = () => ({
    names: {} as Record<string, string>,
    dirty: false,
    stored: false,
  })
  const metadata = signal(freshMetadata())
  type Source = {
    model: string
    bytes: ArrayBuffer
    revision: string
    files?: SpaceFiles
    references?: Promise<Reference[]>
    floors: Map<string, SpaceResult>
    pending?: Promise<Awaited<ReturnType<typeof archiveKey>>>
    abort: AbortController
  }
  let source: Source | undefined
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
  let highlight: ReturnType<typeof roomHighlight> | undefined
  function mark(id?: string, xray = false) {
    highlight?.dispose()
    highlight = undefined
    if (!id || disposed) return
    const room = state.value.regions.find((r) => r.id === id)
    if (!room?.footprints.length) return
    highlight = roomHighlight(room, xray)
    contextOf(viewer).world.scene.three.add(highlight.floor)
  }
  function publish(next: SpaceState) {
    state.value = next
    const floor = next.regions.find((r) => r.footprints.length)
    if (floor && activePlan) setCutHeight?.(activePlan, floor.floorY + 1.2)
  }
  const stopAnalysis = analysis.state.subscribe((next) => {
    if ('version' in next && source?.files)
      source.floors.set(next.storeyId, next)
    publish(next)
  })

  function close() {
    context()
    mark()
    ++request
    analysis.cancel()
  }
  function reset() {
    source?.abort.abort()
    source = undefined
    metadata.value = freshMetadata()
    available.value = false
    close()
  }
  function attach(bytes: ArrayBuffer, model: string, files?: SpaceFiles) {
    if (disposed || viewer.state.value.status !== 'ready') return
    reset()
    // A local replacement can have exactly the same filename and byte length.
    source = {
      bytes,
      model: files?.model ?? model,
      revision: String(++revision),
      files,
      floors: new Map(),
      abort: new AbortController(),
    }
    available.value = true
  }
  function coordination() {
    return contextOf(viewer).model.coordinationMatrix.toArray()
  }
  function load(current: Source, files: SpaceFiles, storeyIds: string[]) {
    return (current.pending ??= (async () => {
      const key = await archiveKey(current.model, current.bytes)
      current.abort.signal.throwIfAborted()
      const cached = await readArchive(files, key, coordination())
      current.abort.signal.throwIfAborted()
      if (cached) {
        for (const floor of cached.floors)
          current.floors.set(floor.storeyId, floor)
        const { dirty, names } = metadata.value
        metadata.value = {
          names: { ...cached.names, ...names },
          dirty,
          stored: storeyIds.every((id) =>
            cached.floors.some((floor) => floor.storeyId === id),
          ),
        }
      }
      return key
    })().catch((error) => {
      current.pending = undefined
      throw error
    }))
  }
  function references(current: Source, hash?: string) {
    if (!current.files?.write) return
    if (!hash) return []
    return (current.references ??= projectReferences(
      current.files,
      hash,
      coordination(),
      current.abort.signal,
    ).catch(() => []))
  }
  function rename(id: string, value: string) {
    const room = state.value.regions.find((r) => r.id === id)
    if (!room || !source?.files?.write) return
    metadata.value = {
      ...metadata.value,
      dirty: true,
      names: { ...metadata.value.names, [nameKey(room)]: value.slice(0, 80) },
    }
  }
  async function save() {
    const current = source
    const files = current?.files
    if (!current || !files?.write) throw Error('IFC sem projeto')
    const signal = current.abort.signal
    const ids = (await getSpaceStoreys(viewer)).map((s) => s.storeyId)
    signal.throwIfAborted()
    if (!ids.length) throw Error('IFC sem pavimentos')
    const key = await load(current, files, ids)
    signal.throwIfAborted()
    const matrix = coordination()
    const missing = ids.filter((id) => !current.floors.has(id))
    const hints = missing.length
      ? await references(current, key.hash)
      : undefined
    signal.throwIfAborted()
    const results = await analyzeStoreys(
      {
        model: current.model,
        bytes: current.bytes,
        coordination: matrix,
        references: hints,
      },
      missing,
      signal,
    )
    signal.throwIfAborted()
    for (const result of results) current.floors.set(result.storeyId, result)
    const before = metadata.value
    const floors = ids.map((id) => {
      const floor = current.floors.get(id)!
      return {
        ...floor,
        regions: floor.regions.map((room) =>
          room.suggestion && nameKey(room) in before.names
            ? { ...room, suggestion: undefined }
            : room,
        ),
      }
    })
    const names: Record<string, string> = {}
    const rooms = floors.flatMap((f) => f.regions)
    for (const room of rooms) {
      const id = nameKey(room)
      const name = before.names[id]?.trim()
      if (name) names[id] = name
    }
    if (!before.stored || before.dirty || missing.length) {
      const archive: Archive = {
        version: spaceVersion,
        model: current.model,
        hash: key.hash,
        floors,
        coordination: matrix,
        names,
      }
      await files.write(
        new File([JSON.stringify(archive)], key.filename, {
          type: 'application/json',
        }),
      )
      signal.throwIfAborted()
      if (metadata.value === before) {
        for (const floor of floors) current.floors.set(floor.storeyId, floor)
        if ('version' in state.value) {
          const updated = current.floors.get(state.value.storeyId)
          if (updated) state.value = updated
        }
        metadata.value = { names, stored: true, dirty: false }
      }
    }
    return rooms.length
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
      const current = source
      let hints: Reference[] | undefined
      if (current.files) {
        // Old projects and unavailable storage still allow local inspection.
        const key = await load(
          current,
          current.files,
          floors.map((f) => f.storeyId),
        ).catch(() => undefined)
        if (ticket !== request) return
        const saved = current.floors.get(floor.storeyId)
        if (saved) return publish(saved)
        hints = await references(current, key?.hash)
        if (ticket !== request) return
      }
      const { model, bytes, revision } = current
      analysis.analyze({
        model,
        bytes,
        revision,
        storeyId: floor.storeyId,
        references: hints,
      })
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
    save,
    rename,
    metadata: metadata as Readable<typeof metadata.value>,
    open,
    close,
    dispose,
    available: available as Readable<boolean>,
    state: state as Readable<SpaceState>,
  }
}

export type SpaceExplorer = ReturnType<typeof createSpaceExplorer>
