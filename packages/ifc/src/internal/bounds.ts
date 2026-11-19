import * as THREE from 'three'
import * as OBC from '@thatopen/components'
import type { FragmentsGroup } from '@thatopen/fragments'
import type { Context } from './context'
export function setupBoundingBox(
  ctx: Context,
  modelToFit: FragmentsGroup,
  bounds: 'architectural' | 'all' = 'architectural',
) {
  const { world, components } = ctx
  if (!world) return
  const fragmentBox = components.get(OBC.BoundingBoxer)

  if (modelToFit) {
    fragmentBox.reset()

    // Force classification so we can filter by architectural categories
    const classifier = components.get(OBC.Classifier)
    classifier.byModel(modelToFit.uuid, modelToFit)
    classifier.byEntity(modelToFit)

    // Only include physical building elements in the bounding box calculation
    const coreEntities = [
      'IFCWALL',
      'IFCWALLSTANDARDCASE',
      'IFCSLAB',
      'IFCCOLUMN',
      'IFCBEAM',
      'IFCROOF',
      'IFCWINDOW',
      'IFCDOOR',
      'IFCSTAIR',
      'IFCRAILING',
      'IFCFOOTING',
      'IFCPLATE',
      'IFCMEMBER',
      'IFCCOVERING',
    ]

    const coreItems = classifier.find({ entities: coreEntities })
    let hasCoreItems = false
    for (const fragId in coreItems) {
      if ((coreItems[fragId]?.size || 0) > 0) hasCoreItems = true
    }

    if (bounds === 'architectural' && hasCoreItems) {
      // Add only the core architectural elements to the bounding box
      try {
        fragmentBox.addFragmentIdMap(coreItems)
      } catch (e) {
        console.warn('Fallback to model bounding box', e)
        fragmentBox.add(modelToFit)
      }
    } else {
      // Fallback if the model has no standard architectural elements
      fragmentBox.add(modelToFit)
    }

    // Obter o mesh da caixa delimitadora
    const bboxMesh = fragmentBox.getMesh()

    // Garantir que a bounding box seja computada corretamente
    bboxMesh.geometry.computeBoundingBox()
    const boundingBox = bboxMesh.geometry.boundingBox

    if (!boundingBox) {
      return
    }

    // Calcular o centro e o tamanho da caixa delimitadora
    const center = new THREE.Vector3()
    boundingBox.getCenter(center)

    const size = new THREE.Vector3()
    boundingBox.getSize(size)

    modelToFit.boundingBox = boundingBox.clone()

    // Calcular a distância ideal da câmera para enquadrar o modelo
    const camera = world.camera.three as any
    const fov = (camera.fov || 60) * (Math.PI / 180) // Converter FOV para radianos
    const maxDim = Math.max(size.x, size.y, size.z)
    let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2))

    cameraZ *= 1.1 // Fator de segurança

    // Definir a posição da câmera e direcioná-la ao centro do modelo
    world.camera.three.position.set(center.x, center.y, cameraZ)
    world.camera.three.lookAt(center)

    // Ajustar os controles da câmera
    if (world.camera.controls) {
      const controls = world.camera.controls as any
      if (typeof controls.setLookAt === 'function') {
        controls.setLookAt(
          center.x,
          center.y,
          cameraZ,
          center.x,
          center.y,
          center.z,
          false,
        )
      }
    }

    fragmentBox.reset() // Limpar o BoundingBoxer após o uso
  }
}
