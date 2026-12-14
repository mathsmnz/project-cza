// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Matrix4 } from 'three'
import { register } from '../src/internal/context'
import { signal } from '../src/internal/signal'
import { createSpaceExplorer } from '../src/spaces/explorer'
import { nameKey } from '../src/spaces/archive'

it('opens all Farroupilha floors with their named spaces and no analysis worker', async () => {
  const root = new URL('../../api/src/demo/', import.meta.url)
  const seed = JSON.parse(readFileSync(new URL('seed.json', root), 'utf8'))
  const asset = (path) =>
    readFileSync(new URL('assets/farroupilha/' + path, root))
  const files = new Map()
  const read = async (key) => files.get(key)
  const viewer = { state: signal({ status: 'ready' }) }
  const levels = { 36: { GlobalId: { value: 'ground' } } }
  register(viewer, {
    assertReady() {},
    isCurrent: () => true,
    model: {
      coordinationMatrix: new Matrix4(),
      getAllPropertiesOfType: async () => levels,
    },
  })
  // There is no Worker in Node. A cache miss leaves the panel empty.
  const explorer = createSpaceExplorer(viewer)
  const models = new Set()
  let rooms = 0
  for (const entry of seed.files) {
    if (!entry.asset.startsWith('spaces/')) continue
    const file = new File([new Uint8Array(asset(entry.asset))], entry.fileName)
    const archive = JSON.parse(await file.text())
    models.add(archive.model)
    files.set(file.name, file)
    if (entry.asset === 'spaces/ALC01.json')
      levels[40] = { GlobalId: { value: 'occupied' } }
    else delete levels[40]
    explorer.attach(
      new Uint8Array(asset(archive.model)).buffer,
      archive.model,
      {
        model: archive.model,
        read,
      },
    )
    await explorer.open('ground')
    if (entry.asset === 'spaces/ALC01.json') {
      expect(explorer.state.value.status).toBe('empty')
      await explorer.open('occupied')
    }
    expect(explorer.metadata.value.stored).toBe(true)
    const regions = explorer.state.value.regions
    rooms += regions.length
    const names = regions.map((r) => explorer.metadata.value.names[nameKey(r)])
    expect(names).toEqual(
      expect.arrayContaining([
        'Quarto de casal',
        'Quarto de solteiro',
        'Banheiro',
      ]),
    )
    expect(names.every(Boolean)).toBe(true)
    expect(new Set(names).size).toBe(regions.length)
    expect(regions.every((r) => r.area && r.area.m2 > 0)).toBe(true)
  }
  expect(models.size).toBe(17)
  expect(rooms).toBe(86)
  explorer.dispose()
}, 15000)
