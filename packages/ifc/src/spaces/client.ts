import { signal, type Readable } from '../internal/signal'
import { spaceVersion, type SpaceResult } from './contract'
import type { IfcViewer } from '../core'
import { contextOf } from '../internal/context'
import type { Reference } from './references'

export interface SpaceRequest {
  model: string
  revision: string
  storeyId: string
  bytes: ArrayBuffer
  coordination: number[]
  references?: Reference[]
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

// Publishing parses the IFC once for all remaining floors. Keep the interactive
// worker independent so the selected room and navigation state don't change.
export async function analyzeStoreys(
  request: Pick<SpaceRequest, 'model' | 'bytes' | 'coordination' | 'references'>,
  storeyIds: string[],
  signal: AbortSignal,
) {
  if (!storeyIds.length) return []
  signal.throwIfAborted()
  const worker = workerFactory()
  let abort: () => void = () => {}
  try {
    return await new Promise<SpaceResult[]>((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      worker.onerror = worker.onmessageerror = () =>
        reject(Error('Falha no Worker IFC'))
      worker.onmessage = ({ data }) => {
        const results: SpaceResult[] = data.results
        if (
          !Array.isArray(results) ||
          results.length !== storeyIds.length ||
          results.some(
            (r, i) =>
              r.model !== request.model ||
              r.version !== spaceVersion ||
              r.storeyId !== storeyIds[i],
          )
        )
          return reject(Error(data.error || 'Resposta de análise incompatível'))
        resolve(results)
      }
      const bytes = request.bytes.slice(0)
      worker.postMessage({ ...request, bytes, storeyIds }, [bytes])
    })
  } finally {
    signal.removeEventListener('abort', abort)
    worker.terminate()
  }
}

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
