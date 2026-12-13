import { afterEach, expect, it, vi } from 'vitest'
import { createSpaceExplorer } from '../src/spaces/explorer'
import { signal } from '../src/internal/signal'
import { register, type Context } from '../src/internal/context'
import type { IfcViewer, ViewerState } from '../src/core'
import { empty } from '../src/spaces/examples'

afterEach(() => vi.unstubAllGlobals())

function setup() {
  const state = signal<ViewerState>({ status: 'ready' })
  const viewer = { state } as IfcViewer
  const lookup = vi.fn(async () => ({
    36: { GlobalId: { value: 'floor-a' } },
    40: { GlobalId: { value: 'floor-b' } },
  }))
  register(viewer, {
    assertReady: vi.fn(),
    isCurrent: () => true,
    model: {
      getAllPropertiesOfType: lookup,
      coordinationMatrix: { toArray: () => Array(16).fill(1) },
    },
  } as unknown as Context)
  const send = vi.fn(),
    terminate = vi.fn()
  let respond: () => void
  vi.stubGlobal(
    'Worker',
    class {
      terminate = terminate
      onmessage?: (event: MessageEvent) => void
      postMessage(data: { model: string; storeyId: string }) {
        send(data)
        respond = () =>
          this.onmessage?.(
            new MessageEvent('message', {
              data: {
                result: {
                  ...empty,
                  model: data.model,
                  storeyId: data.storeyId,
                },
              },
            }),
          )
      }
    },
  )
  const explorer = createSpaceExplorer(viewer)
  explorer.attach(new ArrayBuffer(4), 'same.ifc')
  return { explorer, lookup, send, terminate, state, finish: () => respond() }
}

it('reads only on demand and never reuses an earlier revision of the same filename', async () => {
  const { explorer, send, finish } = setup()
  expect(send).not.toHaveBeenCalled()
  await Promise.all([explorer.open('floor-a'), explorer.open('floor-b')])
  expect(send).toHaveBeenCalledTimes(1)
  expect(send.mock.calls[0][0].storeyId).toBe('40')
  finish()
  explorer.close()
  await explorer.open('floor-b')
  expect(explorer.state.value.status).toBe('empty')
  expect(send).toHaveBeenCalledTimes(1)
  explorer.attach(new ArrayBuffer(4), 'same.ifc')
  await explorer.open('floor-b')
  expect(send).toHaveBeenCalledTimes(2)
})
it('discards pending floor and worker responses after closing, replacing or disposing', async () => {
  const { explorer, send, terminate, state, finish } = setup()
  const first = explorer.open('floor-a')
  explorer.close()
  await first
  expect(send).not.toHaveBeenCalled()
  await explorer.open('floor-b')
  state.value = { status: 'loading' }
  expect(terminate).toHaveBeenCalledOnce()
  finish()
  expect(explorer.available.value).toBe(false)
  expect(explorer.state.value.status).toBe('idle')
  state.value = { status: 'disposed' }
  await explorer.open('floor-a')
  expect(send).toHaveBeenCalledTimes(1)
})
it('keeps unknown floors and lookup failures separate from the viewer state', async () => {
  const { explorer, send, lookup, state } = setup()
  await explorer.open('unknown')
  expect(explorer.state.value.status).toBe('empty')
  lookup.mockRejectedValueOnce(new Error())
  await explorer.open('floor-a')
  expect(explorer.state.value.status).toBe('error')
  expect(state.value.status).toBe('ready')
  expect(send).not.toHaveBeenCalled()
})
