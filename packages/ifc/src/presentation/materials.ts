import * as THREE from 'three'

export type StudioMaterialMode = 'original' | 'studio' | 'xray'

type StudioMesh = Pick<THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material[]>, 'material' | 'castShadow' | 'receiveShadow'>

export function createStudioMaterials() {
  const studioReplacements = new Map<THREE.MeshLambertMaterial, THREE.MeshStandardMaterial>()
  const xrayReplacements = new Map<THREE.Material, THREE.MeshStandardMaterial>()
  const meshes = new Map<StudioMesh, {
    material: THREE.Material[]
    studio: THREE.Material[]
    xray: THREE.Material[]
    castShadow: boolean
    receiveShadow: boolean
  }>()

  function studioMaterial(source: THREE.Material) {
    if (!(source instanceof THREE.MeshLambertMaterial)) return source
    const cached = studioReplacements.get(source)
    if (cached) return cached
    const studio = new THREE.MeshStandardMaterial()
    // Copy renderer state independently of the concrete shader. IFC instance
    // colors and highlight colors belong to the mesh and keep their values.
    THREE.Material.prototype.copy.call(studio, source)
    studio.color.copy(source.color)
    studio.map = source.map
    studio.alphaMap = source.alphaMap
    studio.aoMap = source.aoMap
    studio.aoMapIntensity = source.aoMapIntensity
    studio.lightMap = source.lightMap
    studio.lightMapIntensity = source.lightMapIntensity
    studio.emissive.copy(source.emissive)
    studio.emissiveMap = source.emissiveMap
    studio.emissiveIntensity = source.emissiveIntensity
    studio.normalMap = source.normalMap
    studio.normalScale.copy(source.normalScale)
    studio.bumpMap = source.bumpMap
    studio.bumpScale = source.bumpScale
    studio.flatShading = source.flatShading
    studio.roughness = 0.86
    studio.metalness = 0
    if (studio.transparent && studio.opacity < 1) studio.depthWrite = false
    studioReplacements.set(source, studio)
    return studio
  }

  function xrayMaterial(source: THREE.Material) {
    const cached = xrayReplacements.get(source)
    if (cached) return cached
    const base = studioMaterial(source)
    const xray = new THREE.MeshStandardMaterial()
    THREE.Material.prototype.copy.call(xray, base)
    if ('color' in base && base.color instanceof THREE.Color) {
      xray.color.copy(base.color)
    }
    xray.transparent = true
    const baseOpacity = typeof base.opacity === 'number' && Number.isFinite(base.opacity) ? base.opacity : 1
    xray.opacity = base.transparent && baseOpacity < 0.8 ? Math.min(baseOpacity, 0.14) : 0.22
    xray.depthWrite = false
    xray.roughness = 0.9
    xray.metalness = 0
    xrayReplacements.set(source, xray)
    return xray
  }

  function apply(mesh: StudioMesh, activeOrMode: boolean | StudioMaterialMode) {
    const mode: StudioMaterialMode = typeof activeOrMode === 'boolean'
      ? (activeOrMode ? 'studio' : 'original')
      : activeOrMode
    let entry = meshes.get(mesh)
    if (!entry) {
      if (mode === 'original') return
      const material = mesh.material
      const studio = material.map(studioMaterial)
      const xray = material.map(xrayMaterial)
      entry = { material, studio, xray, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow }
      meshes.set(mesh, entry)
    }
    if (mode === 'xray') {
      mesh.material = entry.xray
      mesh.castShadow = false
      mesh.receiveShadow = false
    } else if (mode === 'studio') {
      mesh.material = entry.studio
      mesh.castShadow = entry.studio.every(material => !material.transparent)
      mesh.receiveShadow = true
    } else {
      mesh.material = entry.material
      mesh.castShadow = entry.castShadow
      mesh.receiveShadow = entry.receiveShadow
    }
  }

  function clear() {
    for (const mesh of meshes.keys()) apply(mesh, 'original')
    meshes.clear()
    for (const material of studioReplacements.values()) material.dispose()
    studioReplacements.clear()
    for (const material of xrayReplacements.values()) material.dispose()
    xrayReplacements.clear()
  }

  return { apply, clear }
}
