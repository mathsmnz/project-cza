import { signal, type Readable } from '../internal/signal'
import { spaceVersion, type SpaceResult } from './contract'
import type { IfcViewer } from '../core'
import { contextOf } from '../internal/context'

export interface SpaceRequest {
  model: string
  revision: string
  storeyId: string
  bytes: ArrayBuffer
  coordination: number[]
  floorY?: number
  height?: number
  epsilon?: number
  repair?: number
}

export type SpaceState =
  | SpaceResult
  | {
      status: 'idle' | 'loading' | 'error'
      model: string
      storeyId: string
      regions: []
      warnings: string[]
    }

const idle = (): SpaceState => ({
  status: 'idle',
  model: '',
  storeyId: '',
  regions: [],
  warnings: [],
})
const workerFactory = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })

export function createSpaceAnalysis(
  viewer?: IfcViewer,
  createWorker = workerFactory,
) {
  const state = signal<SpaceState>(idle())
  const cache = new Map<string, SpaceResult>()
  let active: Worker | undefined
  let disposed = false
  function cancel() {
    active?.terminate()
    active = undefined
    state.value = idle()
  }
  let unsubscribe: (() => void) | undefined
  function dispose() {
    if (disposed) return
    disposed = true
    unsubscribe?.()
    cache.clear()
    cancel()
  }
  function analyze(
    request: Omit<SpaceRequest, 'coordination'> & { coordination?: number[] },
  ) {
    if (disposed) throw Error('Análise encerrada')
    if (viewer && viewer.state.value.status !== 'ready')
      throw Error('Modelo indisponível')
    const {
      bytes,
      model,
      storeyId,
      revision,
      floorY,
      height,
      epsilon,
      repair,
    } = request
    const coordination =
      request.coordination ??
      (viewer
        ? contextOf(viewer).model.coordinationMatrix.toArray()
        : undefined)
    active?.terminate()
    active = undefined
    const pending = {
      model,
      storeyId,
      regions: [] as [],
      warnings: [] as string[],
    }
    function fail(message: string) {
      active?.terminate()
      active = undefined
      state.value = { ...pending, status: 'error', warnings: [message] }
    }
    if (!revision || !model || !storeyId)
      return fail('Informe modelo, versão e pavimento')
    if (
      !coordination ||
      coordination.length !== 16 ||
      !coordination.every(Number.isFinite)
    )
      return fail('Matriz do modelo indisponível')
    const key = JSON.stringify([
      spaceVersion,
      model,
      revision,
      storeyId,
      coordination,
      floorY,
      height,
      epsilon,
      repair,
    ])
    const cached = cache.get(key)
    if (cached) {
      state.value = structuredClone(cached)
      return
    }
    try {
      const worker = createWorker()
      active = worker
      worker.onmessage = ({
        data,
      }: {
        data: { result?: SpaceResult; error?: string }
      }) => {
        if (worker !== active) return
        const { result } = data
        if (
          !result ||
          result.model !== model ||
          result.storeyId !== storeyId ||
          result.version !== spaceVersion
        )
          return fail(data.error ?? 'Resposta de análise incompatível')
        worker.terminate()
        active = undefined
        if (cache.size >= 4) cache.delete(cache.keys().next().value!)
        cache.set(key, structuredClone(result))
        state.value = result
      }
      worker.onerror = (event) => {
        if (worker === active) fail(event.message || 'Falha no Worker IFC')
      }
      worker.onmessageerror = () => {
        if (worker === active) fail('Resposta inválida do Worker IFC')
      }
      // Only transfer the private copy. The caller may still own the viewer buffer.
      const copy = bytes.slice(0)
      worker.postMessage({ ...request, coordination, bytes: copy }, [copy])
      state.value = { ...pending, status: 'loading' }
    } catch (error) {
      fail(String(error))
    }
  }
  unsubscribe = viewer?.state.subscribe(({ status }) => {
    if (status === 'disposed') dispose()
    else if (status !== 'ready') cancel()
  })
  if (disposed) unsubscribe?.()
  return { state: state as Readable<SpaceState>, analyze, cancel, dispose }
}
