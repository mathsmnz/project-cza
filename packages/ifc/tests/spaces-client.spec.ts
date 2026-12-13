import { it, expect, vi } from 'vitest'
import { createSpaceAnalysis, type SpaceRequest } from '../src/spaces/client'
import { empty } from '../src/spaces/examples'
import { signal } from '../src/internal/signal'
import type { IfcViewer, ViewerState } from '../src/core'

const request: SpaceRequest = {
  model: 'A',
  storeyId: '36',
  revision: 'v1',
  bytes: new ArrayBuffer(4),
  coordination: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
}
function setup() {
  const viewer = signal<ViewerState>({ status: 'ready' })
  const workers: Worker[] = []
  const create = () => {
    const worker = {
      postMessage: vi.fn(),
      terminate: vi.fn(),
    } as unknown as Worker
    workers.push(worker)
    return worker
  }
  const respond = (i: number, model: string) =>
    workers[i].onmessage?.(
      new MessageEvent('message', {
        data: { result: { ...empty, model, storeyId: '36' } },
      }),
    )
  return {
    viewer,
    workers,
    respond,
    ...createSpaceAnalysis({ state: viewer } as IfcViewer, create),
  }
}
it('isolates buffers, rejects stale responses and clears on viewer reload', () => {
  const { analyze, viewer, state, workers, respond } = setup()
  analyze(request)
  expect(state.value.status).toBe('loading')
  expect(vi.mocked(workers[0].postMessage).mock.calls[0][0].bytes).not.toBe(
    request.bytes,
  )
  analyze({ ...request, model: 'B' })
  expect(workers[0].terminate).toHaveBeenCalledOnce()
  respond(0, 'A')
  expect(state.value.model).toBe('B')
  expect(state.value.status).toBe('loading')
  respond(1, 'B')
  expect(state.value.status).toBe('empty')
  viewer.value = { status: 'loading' }
  expect(state.value.status).toBe('idle')
  viewer.value = { status: 'ready' }
  analyze(request)
  viewer.value = { status: 'disposed' }
  respond(2, 'A')
  expect(state.value.status).toBe('idle')
  expect(workers[2].terminate).toHaveBeenCalledOnce()
  expect(() => analyze(request)).toThrow()
})
it('invalidates cache by revision, matrix, storey and parameters and recovers from errors', () => {
  const { analyze, workers, state, respond, dispose } = setup()
  analyze(request)
  respond(0, 'A')
  analyze(request)
  expect(workers.length).toBe(1)
  for (const change of [
    { revision: '2' },
    { height: 0.8 },
    { storeyId: '37' },
    { coordination: request.coordination.map((v, i) => (i === 12 ? 5 : v)) },
  ])
    analyze({ ...request, ...change })
  expect(workers.length).toBe(5)
  workers[4].onmessage?.(
    new MessageEvent('message', { data: { error: 'IFC inválido' } }),
  )
  expect(state.value.status).toBe('error')
  analyze(request)
  expect(state.value.status).toBe('empty')
  dispose()
})
