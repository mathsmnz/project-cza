import * as THREE from 'three'
import type { Context } from './context'
export const fitModel = async (
  ctx: Context,
  offset = 0.2,
  framing: 'bounds' | 'origin-scaled' = 'bounds',
) => {
  const { world, model } = ctx
  if (!world || !model) return
  const boundingBox = model.boundingBox
  const sceneCenter = new THREE.Vector3()
  boundingBox.getCenter(sceneCenter)

  const size = new THREE.Vector3()
  boundingBox.getSize(size)

  // Sphere that encloses the model's actual bounding box, centered on the model
  const radius =
    framing === 'origin-scaled'
      ? Math.max(size.x, size.y, size.z) * 2 * offset
      : (size.length() / 2) * (1 + offset)
  if (framing === 'origin-scaled') sceneCenter.set(0, 0, 0)
  const sphere = new THREE.Sphere(sceneCenter, radius)

  const controls = world.camera.controls as any

  if (typeof controls?.fitToSphere !== 'function') {
    console.warn('Camera controls do not support fitToSphere')
    return
  }

  await controls.fitToSphere(sphere, false)
  if (framing === 'origin-scaled') world.camera.three.lookAt(sceneCenter)
}
