import { BoxGeometry, InstancedMesh, MeshLambertMaterial, MeshStandardMaterial, type Material } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createStudioMaterials } from '../src/presentation/materials'

describe('studio and X-ray materials (N3.1 / N3.2)', () => {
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

  it('switches shared materials cleanly between studio, global X-ray, and original plan without mutating sources', () => {
    const opaqueWall = new MeshLambertMaterial({ color: '#dcdcdc', transparent: false, opacity: 1 })
    const glass = new MeshLambertMaterial({ color: '#4c88b8', transparent: true, opacity: 0.45 })
    const geometry = new BoxGeometry()
    const meshA = new InstancedMesh<BoxGeometry, Material[]>(geometry, [opaqueWall, glass], 2)
    const meshB = new InstancedMesh<BoxGeometry, Material[]>(geometry, [opaqueWall], 3)
    const materials = createStudioMaterials()

    // Studio mode
    materials.apply(meshA, 'studio')
    materials.apply(meshB, 'studio')
    const studioWall = meshB.material[0] as MeshStandardMaterial
    expect(meshB.castShadow).toBe(true)
    expect(meshB.receiveShadow).toBe(true)
    expect(studioWall.opacity).toBe(1)

    // Global X-ray mode: lowers opacity, disables shadows, shares cached X-ray clones, keeps sources intact
    materials.apply(meshA, 'xray')
    materials.apply(meshB, 'xray')
    const xrayWall = meshB.material[0] as MeshStandardMaterial
    const xrayGlass = meshA.material[1] as MeshStandardMaterial
    expect(meshA.material[0]).toBe(xrayWall)
    expect(xrayWall.transparent).toBe(true)
    expect(xrayWall.opacity).toBeLessThan(0.3)
    expect(xrayWall.depthWrite).toBe(false)
    expect(xrayGlass.opacity).toBeLessThanOrEqual(0.14)
    expect(meshB.castShadow).toBe(false)
    expect(meshB.receiveShadow).toBe(false)
    // Original and studio materials were never mutated in place
    expect(opaqueWall.transparent).toBe(false)
    expect(opaqueWall.opacity).toBe(1)
    expect(studioWall.transparent).toBe(false)
    expect(studioWall.opacity).toBe(1)

    // Exit X-ray -> back to studio restores materials and shadows cleanly
    materials.apply(meshA, 'studio')
    materials.apply(meshB, 'studio')
    expect(meshB.material[0]).toBe(studioWall)
    expect(meshB.castShadow).toBe(true)
    expect(meshB.receiveShadow).toBe(true)

    // Clear restores original materials and disposes both studio and X-ray clones
    const disposeXray = vi.spyOn(xrayWall, 'dispose')
    const disposeStudio = vi.spyOn(studioWall, 'dispose')
    materials.clear()
    expect(meshB.material[0]).toBe(opaqueWall)
    expect(disposeXray).toHaveBeenCalledOnce()
    expect(disposeStudio).toHaveBeenCalledOnce()

    meshA.dispose()
    meshB.dispose()
    geometry.dispose()
    opaqueWall.dispose()
    glass.dispose()
  })
})
