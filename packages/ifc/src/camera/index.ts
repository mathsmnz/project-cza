import * as THREE from 'three'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { fitModel } from '../internal/fit'
import { setupGizmo } from './gizmo'
export function createCameraControls(viewer: IfcViewer) {
  const ctx = contextOf(viewer)
  ctx.initialized.add(() => {
    ctx.cleanup.add(setupGizmo(ctx.world, () => ctx.run(async () => {
      if (!ctx.model) return
      await fitModel(ctx, 0.05)
      ctx.world.camera.controls.normalizeRotations()
      await ctx.world.camera.controls.rotateTo(Math.PI / 4, Math.atan2(Math.SQRT2, 0.65), true)
    })))
  })
  async function toggleProjection(isOrtho: boolean) {
    const { world, model } = ctx
    if (!world) return
    if (world.camera) {
      const projection = isOrtho ? 'Orthographic' : 'Perspective'
      await world.camera.projection.set(projection)

      if (isOrtho && model && model.boundingBox) {
        // Move camera to top-down view
        const center = new THREE.Vector3()
        model.boundingBox.getCenter(center)

        const size = new THREE.Vector3()
        model.boundingBox.getSize(size)
        const maxDim = Math.max(size.x, size.y, size.z)

        world.camera.three.position.set(center.x, center.y + maxDim, center.z)
        await world.camera.controls.setLookAt(
          center.x,
          center.y + maxDim,
          center.z, // position
          center.x,
          center.y,
          center.z, // target
          true, // smooth
        )
        await fitModel(ctx)
      } else if (!isOrtho) {
        await resetCamera()
      }
    }
  }

  async function fitToScreen() {
    await fitModel(ctx)
  }

  async function resetCamera() {
    const { world, model } = ctx
    if (!world) return
    await world.camera.controls.setLookAt(12, 6, 8, 0, 0, -10, true)
  }
  return {
    toggleProjection: (isOrtho: boolean) =>
      ctx.run(() => toggleProjection(isOrtho)),
    fitToScreen: () => ctx.run(fitToScreen),
    resetCamera: () => ctx.run(resetCamera),
  }
}
