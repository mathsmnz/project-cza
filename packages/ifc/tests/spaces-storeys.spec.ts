import { expect, it, vi } from 'vitest'
import { getSpaceStoreys } from '../src/spaces/storeys'
import { register, type Context } from '../src/internal/context'
import type { IfcViewer } from '../src/core'

function setup() {
  const viewer = { state: { value: { status: 'ready' } } } as IfcViewer
  const model = {
    getAllPropertiesOfType: vi.fn(async () => ({
      36: {
        Name: { value: 'Nível 2' },
        GlobalId: { value: '3itRTQG8nF$P5dkfWsB6ls' },
      },
      41: { Name: { value: 'Nível 2' }, GlobalId: { value: 'another-id' } },
      45: { Name: { value: 'Sem planta' } },
    })),
  }
  const current = vi.fn(() => true)
  register(viewer, {
    assertReady: vi.fn(),
    model,
    isCurrent: current,
  } as unknown as Context)
  return { viewer, current }
}
it('matches plan GlobalIds to local storeys even for repeated names', async () => {
  const { viewer } = setup()
  expect(await getSpaceStoreys(viewer)).toEqual([
    { storeyId: '36', planId: '3itRTQG8nF$P5dkfWsB6ls', name: 'Nível 2' },
    { storeyId: '41', planId: 'another-id', name: 'Nível 2' },
  ])
})
it('discards a storey lookup made stale during an asynchronous read', async () => {
  const { viewer, current } = setup()
  const result = getSpaceStoreys(viewer)
  current.mockReturnValue(false)
  expect(await result).toEqual([])
})
