import * as THREE from 'three'

type StudioMesh = Pick<THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material[]>, 'material' | 'castShadow' | 'receiveShadow'>

export function createStudioMaterials() {
  const replacements = new Map<THREE.MeshLambertMaterial, THREE.MeshStandardMaterial>()
  const meshes = new Map<StudioMesh, {
    material: THREE.Material[]
    studio: THREE.Material[]
    castShadow: boolean
    receiveShadow: boolean
  }>()

  function studioMaterial(source: THREE.Material) {
    if (!(source instanceof THREE.MeshLambertMaterial)) return source
    const cached = replacements.get(source)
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
    replacements.set(source, studio)
    return studio
  }

  function apply(mesh: StudioMesh, active: boolean) {
    let entry = meshes.get(mesh)
    if (!entry) {
      if (!active) return
      const material = mesh.material
      const studio = material.map(studioMaterial)
      entry = { material, studio, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow }
      meshes.set(mesh, entry)
    }
    mesh.material = active ? entry.studio : entry.material
    mesh.castShadow = active ? mesh.material.every(material => !material.transparent) : entry.castShadow
    mesh.receiveShadow = active || entry.receiveShadow
  }

  function clear() {
    for (const mesh of meshes.keys()) apply(mesh, false)
    meshes.clear()
    for (const material of replacements.values()) material.dispose()
    replacements.clear()
  }

  return { apply, clear }
}
