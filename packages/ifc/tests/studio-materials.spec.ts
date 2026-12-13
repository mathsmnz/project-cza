import { BoxGeometry, InstancedMesh, MeshLambertMaterial, MeshStandardMaterial, type Material } from 'three'
import { expect, it, vi } from 'vitest'
import { createStudioMaterials } from '../src/presentation/materials'

it('uses the studio shader without losing IFC transparency or the original plan material', () => {
  const source = new MeshLambertMaterial({ color: '#3e6488', transparent: true, opacity: 0.42 })
  const geometry = new BoxGeometry()
  const first = new InstancedMesh<BoxGeometry, Material[]>(geometry, [source], 1)
  const second = new InstancedMesh<BoxGeometry, Material[]>(geometry, [source], 1)
  const materials = createStudioMaterials()
  const original = first.material
  materials.apply(first, true)
  materials.apply(second, true)
  const studio = first.material[0] as MeshStandardMaterial
  expect(studio).toBeInstanceOf(MeshStandardMaterial)
  expect(studio.color.equals(source.color)).toBe(true)
  expect(studio.opacity).toBe(0.42)
  expect(studio.depthWrite).toBe(false)
  expect(first.castShadow).toBe(false)
  expect(second.material[0]).toBe(studio)
  materials.apply(first, false)
  expect(first.material).toBe(original)
  const dispose = vi.spyOn(studio, 'dispose')
  materials.clear()
  expect(second.material[0]).toBe(source)
  expect(dispose).toHaveBeenCalledOnce()
  first.dispose()
  second.dispose()
  geometry.dispose()
  source.dispose()
})
