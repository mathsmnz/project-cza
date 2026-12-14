// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { register, type Context } from '../src/internal/context'
import { signal } from '../src/internal/signal'
import type { IfcViewer, ViewerState } from '../src/core'
import { createSpaceExplorer } from '../src/spaces/explorer'
import {
  archiveKey,
  nameKey,
  parseArchive,
  type Archive,
} from '../src/spaces/archive'
import { concave, empty } from '../src/spaces/examples'
import { spaceVersion } from '../src/spaces/contract'

const model = 'base.ifc'
const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const bytes = new Uint8Array([1, 2, 3]).buffer
const example = (storeyId: string) => ({
  ...concave,
  model,
  storeyId,
  regions: concave.regions.map((r) => ({ ...r, storeyId })),
})
const missing = { response: { status: 404 } }
afterEach(() => vi.unstubAllGlobals())
function setup() {
  const state = signal<ViewerState>({ status: 'ready' })
  const viewer = { state } as IfcViewer
  register(viewer, {
    assertReady: vi.fn(),
    isCurrent: () => true,
    model: {
      coordinationMatrix: { toArray: () => matrix },
      getAllPropertiesOfType: async () => ({
        1: { GlobalId: { value: 'a' } },
        2: { GlobalId: { value: 'b' } },
      }),
    },
  } as unknown as Context)
  const calls = vi.fn()
  vi.stubGlobal(
    'Worker',
    class {
      terminate = vi.fn()
      onmessage?: (event: MessageEvent) => void
      postMessage(request: { storeyId: string; storeyIds?: string[] }) {
        calls(request)
        const data = request.storeyIds
          ? { results: request.storeyIds.map(example) }
          : { result: example(request.storeyId) }
        // Mimic a worker reply, never return shared test data.
        queueMicrotask(() =>
          this.onmessage?.(
            new MessageEvent('message', { data: structuredClone(data) }),
          ),
        )
      }
    },
  )
  const files = new Map<string, File>()
  const read = vi.fn(async (key: string) => {
    const file = files.get(key)
    if (!file) throw missing
    return file
  })
  const write = vi.fn(async (file: File) => {
    files.set(file.name, file)
  })
  const explorer = createSpaceExplorer(viewer)
  explorer.attach(bytes, model, { model, read, write })
  return { viewer, explorer, calls, files, read, write }
}

it('publishes all floors and reuses names and measurements without starting a consumer worker', async () => {
  const { viewer, explorer, calls, read, write } = setup()
  await explorer.open('a')
  explorer.rename('L', '  Cozinha  ')
  explorer.close()
  await explorer.open('a')
  expect(explorer.metadata.value.dirty).toBe(true)
  expect(await explorer.save()).toBe(2)
  expect(calls).toHaveBeenCalledTimes(2)
  expect(calls.mock.calls[1][0].storeyIds).toEqual(['2'])
  expect(write).toHaveBeenCalledOnce()
  const [file] = write.mock.calls[0]
  expect(file.name).toMatch(/^base\.spaces-v1-[a-f0-9]{64}\.json$/)
  expect(file.type).toBe('application/json')
  expect(explorer.metadata.value.dirty).toBe(false)
  await explorer.open('b')
  explorer.rename('L', 'Suíte')
  await explorer.save()
  const customer = createSpaceExplorer(viewer)
  customer.attach(bytes, model, { model, read })
  for (const [planId, label] of [
    ['a', 'Cozinha'],
    ['b', 'Suíte'],
  ]) {
    await customer.open(planId)
    const room = customer.state.value.regions[0]!
    expect(room.area?.m2).toBe(14)
    expect(customer.metadata.value.names[nameKey(room)]).toBe(label)
  }
  expect(calls).toHaveBeenCalledTimes(2)
  expect(read).toHaveBeenCalledTimes(2)
  await expect(customer.save()).rejects.toThrow()
  customer.attach(new Uint8Array([3, 2, 1]).buffer, model, { model, read })
  await customer.open('a')
  expect(calls).toHaveBeenCalledTimes(3)
  expect(customer.metadata.value.names).toEqual({})
  expect(read.mock.calls[2][0]).not.toBe(file.name)
})

it('repairs a missing floor, keeps existing labels and allows removing an override', async () => {
  const { explorer, read, write, files, calls } = setup()
  await explorer.save()
  expect(calls.mock.calls[0][0].storeyIds).toEqual(['1', '2'])
  const [file] = write.mock.calls[0]
  const archive: Archive = JSON.parse(await file.text())
  const key = nameKey(archive.floors[0].regions[0])
  archive.names[key] = 'Escritório'
  archive.floors.pop()
  files.set(file.name, new File([JSON.stringify(archive)], file.name))
  explorer.attach(bytes, model, { model, read, write })
  await explorer.open('a')
  expect(explorer.metadata.value.stored).toBe(false)
  await explorer.save()
  expect(calls.mock.calls[1][0].storeyIds).toEqual(['2'])
  const repaired = JSON.parse(await files.get(file.name)!.text())
  expect(repaired.floors).toHaveLength(2)
  expect(repaired.names[key]).toBe('Escritório')
  explorer.rename('L', '  ')
  await explorer.save()
  expect(JSON.parse(await files.get(file.name)!.text()).names).toEqual({})
  expect(calls).toHaveBeenCalledTimes(2)
})

it('ignores a delayed project cache after a different model has been attached', async () => {
  const { explorer, read, write, calls } = setup()
  let finish!: (file: File) => void
  read.mockReturnValueOnce(
    new Promise<File>((resolve) => {
      finish = resolve
    }),
  )
  const opening = explorer.open('a')
  await vi.waitFor(() => expect(read).toHaveBeenCalledOnce())
  explorer.attach(bytes, 'local.ifc')
  finish(new File(['invalid'], 'pending.json'))
  await opening
  expect(calls).not.toHaveBeenCalled()
  expect(explorer.state.value.status).toBe('idle')
  expect(explorer.metadata.value.stored).toBe(false)
  expect(write).not.toHaveBeenCalled()
})

it('retains drafts after failure and never uploads after a failed cache lookup', async () => {
  const { explorer, read, write } = setup()
  read
    .mockRejectedValueOnce(Error('offline'))
    .mockRejectedValueOnce(Error('offline'))
  await explorer.open('a')
  explorer.rename('L', 'Quarto')
  await expect(explorer.save()).rejects.toThrow('offline')
  expect(write).not.toHaveBeenCalled()
  write.mockRejectedValueOnce(Error('upload'))
  await expect(explorer.save()).rejects.toThrow('upload')
  expect(explorer.metadata.value.dirty).toBe(true)
  await explorer.save()
  expect(Object.values(explorer.metadata.value.names)).toEqual(['Quarto'])
})

it('rejects corrupt, incompatible or misplaced data and translates view and polygon coordinates', async () => {
  const { hash } = await archiveKey(model, bytes)
  const archive: Archive = {
    version: spaceVersion,
    hash,
    model,
    names: {},
    floors: [example('1'), { ...empty, model, storeyId: '2' }],
    coordination: matrix,
  }
  const load = (data: unknown) =>
    parseArchive(JSON.stringify(data), hash, model, matrix)
  expect(load({ ...archive, hash: 'other' })).toBeUndefined()
  expect(load({ ...archive, version: 0 })).toBeUndefined()
  expect(load({ ...archive, model: 'other.ifc' })).toBeUndefined()
  expect(
    load({ ...archive, floors: [{ ...example('1'), regions: [{}] }] }),
  ).toBeUndefined()
  expect(
    load({
      ...archive,
      coordination: matrix.map((v, i) => (i === 0 ? -1 : v)),
    }),
  ).toBeUndefined()
  const moved = parseArchive(JSON.stringify(archive), hash, model, [
    ...matrix.slice(0, 12),
    10,
    1,
    -2,
    1,
  ])!
  const room = moved.floors[0].regions[0]
  expect(room.footprints[0].outer[0]).toEqual([10, -2])
  expect(room.floorY).toBe(1)
  expect(room.views[0].eye).toEqual([11, 2.55, 1])
})
