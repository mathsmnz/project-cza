import * as THREE from 'three'
import * as OBC from '@thatopen/components'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { fitModel } from '../internal/fit'
export interface CaptureScreenshotOptions {
  hiddenElementIds?: number[]
  colors?: 'structural' | 'model'
  framing?: 'tight-bounds' | 'origin-scaled' | 'current-view'
  resolution?:
    | { mode: 'viewport'; scale: number }
    | { mode: 'longest-edge'; pixels: number }
}
export function createCapture(viewer: IfcViewer) {
  const ctx = contextOf(viewer)
  const captureScreenshot = async (
    fileName: string,
    options: CaptureScreenshotOptions = {},
  ) => {
    ctx.assertReady()
    const { world, model, grid, components, classifier, fragments } = ctx

    // Store original background color and resolution settings
    const originalClearColor = world.renderer!.three.getClearColor(
      new THREE.Color(),
    )
    const originalAlpha = world.renderer!.three.getClearAlpha()
    const originalPixelRatio = world.renderer!.three.getPixelRatio()
    const originalSize = new THREE.Vector2()
    world.renderer!.three.getSize(originalSize)

    // Store the original background
    const originalSceneBackground = world.scene.three.background

    const hiddenElementIds = options.hiddenElementIds ?? []
    const hiddenItems = hiddenElementIds.length
      ? model.getFragmentMap(hiddenElementIds)
      : null
    const hider = components.get(OBC.Hider)

    const originalGridVisible = grid?.visible
    const renderer = world.renderer!.three
    const originalTarget = renderer.getRenderTarget()
    const originalViewport = renderer.getViewport(new THREE.Vector4())
    const originalScissor = renderer.getScissor(new THREE.Vector4())
    const originalScissorTest = renderer.getScissorTest()
    const originalAutoClear = renderer.autoClear
    const camera = world.camera.three as
      | THREE.PerspectiveCamera
      | THREE.OrthographicCamera
    const cameraSnapshot = camera.clone()
    const position = new THREE.Vector3()
    const target = new THREE.Vector3()
    world.camera.controls.getPosition(position)
    world.camera.controls.getTarget(target)
    const originallyHidden = new Map(
      model.items.map((fragment) => [fragment, new Set(fragment.hiddenItems)]),
    )
    let renderTarget: THREE.WebGLRenderTarget | undefined
    const temporaryMaterials: THREE.Material[] = []
    // Components.enabled=false terminates the SDK's RAF chain. Pausing this
    // world skips its camera/renderer updates without stopping that scheduler.
    const wasWorldEnabled = world.enabled
    const controlsEnabled = world.camera.controls.enabled
    world.camera.controls.enabled = false
    world.enabled = false
    if (grid) grid.visible = false

    const originalMaterials = new Map<any, any>()

    try {
      if (hiddenItems) {
        hider.set(false, hiddenItems)
      }

      // Set transparent background
      world.renderer!.three.setClearColor(0x000000, 0)
      world.scene.three.background = null

      const entityColors: Record<string, number> = {
        IFCSLAB: 0xffffff,
        IFCWALL: 0x373737,
        IFCWALLSTANDARDCASE: 0x373737,
        IFCCOLUMN: 0xeeeeee,
        IFCBEAM: 0xeeeeee,
        IFCSTAIR: 0xeeeeee,
      }

      for (const [entity, colorHex] of Object.entries(
        options.colors === 'model' ? {} : entityColors,
      )) {
        const structureItems = classifier.find({ entities: [entity] })

        for (const fragID in structureItems) {
          const foundFrag = fragments.list.get(fragID)
          if (foundFrag && 'mesh' in foundFrag) {
            const mesh = foundFrag.mesh
            if (!originalMaterials.has(mesh)) {
              originalMaterials.set(mesh, mesh.material)
            }

            if (Array.isArray(mesh.material)) {
              mesh.material = mesh.material.map((m) => {
                const newMat = m.clone()
                temporaryMaterials.push(newMat)
                if ('color' in newMat) {
                  ;(newMat as any).color.set(colorHex)
                }
                return newMat
              })
            } else if (mesh.material) {
              const newMat = (mesh.material as any).clone()
              temporaryMaterials.push(newMat)
              if ('color' in newMat) newMat.color.set(colorHex)
              mesh.material = newMat
            }
          }
        }
      }

      // Use the screen aspect ratio so the final image is landscape,
      // but perfectly centered around the building
      const aspect = originalSize.x / originalSize.y
      let trueAspect = aspect
      if (!aspect || !isFinite(aspect) || aspect === 0) trueAspect = 1

      const resolution = options.resolution ?? {
        mode: 'longest-edge',
        pixels: 4000,
      }
      const requestedSize =
        resolution.mode === 'viewport' ? resolution.scale : resolution.pixels
      if (!Number.isFinite(requestedSize) || requestedSize <= 0)
        throw new Error('Invalid capture resolution')
      const MAX_RES =
        resolution.mode === 'longest-edge'
          ? Math.floor(resolution.pixels)
          : 4000
      let width, height
      if (resolution.mode === 'viewport') {
        width = Math.max(1, Math.floor(originalSize.x * resolution.scale))
        height = Math.max(1, Math.floor(originalSize.y * resolution.scale))
      } else if (trueAspect > 1) {
        width = MAX_RES
        height = Math.max(1, Math.floor(MAX_RES / trueAspect))
      } else {
        height = MAX_RES
        width = Math.max(1, Math.floor(MAX_RES * trueAspect))
      }

      const camera = world.camera.three as any
      const isOrtho = camera.isOrthographicCamera
      if (!isOrtho) {
        camera.aspect = width / height
        camera.updateProjectionMatrix()
      }

      if (options.framing !== 'current-view') {
        await fitModel(
          ctx,
          0.2,
          options.framing === 'origin-scaled' ? 'origin-scaled' : 'bounds',
        )
      }

      // Wait exactly one animation frame to ensure the scene has settled
      await new Promise((resolve) => requestAnimationFrame(resolve))

      // Tighten the ortho frustum exactly to the model bounds so every
      // permutation of the same house gets an identical, minimal framing
      if (isOrtho && options.framing !== 'origin-scaled' && options.framing !== 'current-view') {
        _tightenOrthoFrustum(width / height)
      }

      // Use a RenderTarget to capture high-res without resizing the DOM canvas
      renderTarget = new THREE.WebGLRenderTarget(width, height, { samples: 4 })
      world.renderer!.three.setScissorTest(false)
      world.renderer!.three.autoClear = true
      world.renderer!.three.setRenderTarget(renderTarget)
      world.renderer!.three.setPixelRatio(1)
      world.renderer!.three.setViewport(0, 0, width, height)

      // Render the scene into the render target
      world.renderer!.three.render(world.scene.three, world.camera.three)

      // Read pixels back
      const buffer = new Uint8Array(width * height * 4)
      world.renderer!.three.readRenderTargetPixels(
        renderTarget,
        0,
        0,
        width,
        height,
        buffer,
      )
      world.renderer!.three.setRenderTarget(null)
      renderTarget.dispose()
      renderTarget = undefined

      // Flip pixels vertically (WebGL is bottom-to-top)
      const flippedBuffer = new Uint8ClampedArray(width * height * 4)
      for (let row = 0; row < height; row++) {
        const srcRow = row * width * 4
        const destRow = (height - 1 - row) * width * 4
        flippedBuffer.set(buffer.subarray(srcRow, srcRow + width * 4), destRow)
      }

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const canvasContext = canvas.getContext('2d')!
      const imgData = new ImageData(flippedBuffer, width, height)
      canvasContext.putImageData(imgData, 0, 0)

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (value) =>
            value ? resolve(value) : reject(new Error('PNG encoding failed')),
          'image/png',
        )
      })
      const file = new File([blob], `${fileName.replace(/\.ifc$/i, '')}.png`, {
        type: 'image/png',
      })

      return file
    } finally {
      renderTarget?.dispose()
      renderer.setRenderTarget(originalTarget)
      renderer.autoClear = originalAutoClear
      void world.camera.controls.setLookAt(
        position.x,
        position.y,
        position.z,
        target.x,
        target.y,
        target.z,
        false,
      )
      camera.copy(cameraSnapshot as any)
      // fitToSphere also updates the controls' zoom target. Without restoring
      // it the next frame overrides the orthographic camera snapshot.
      if (camera instanceof THREE.OrthographicCamera)
        void world.camera.controls.zoomTo(cameraSnapshot.zoom, false)
      camera.updateProjectionMatrix()
      for (const [fragment, ids] of originallyHidden) {
        fragment.setVisibility(true)
        if (ids.size) fragment.setVisibility(false, ids)
      }
      // Restore original structural materials
      originalMaterials.forEach((originalMat, mesh) => {
        mesh.material = originalMat
      })

      // Restore original renderer settings
      world.renderer!.three.setClearColor(originalClearColor, originalAlpha)
      world.renderer!.three.setPixelRatio(originalPixelRatio)
      world.renderer!.three.setSize(originalSize.x, originalSize.y, false)

      // Restore original background
      world.scene.three.background = originalSceneBackground

      // Restore grid visibility
      if (grid) grid.visible = originalGridVisible!
      for (const material of temporaryMaterials) material.dispose()
      renderer.setViewport(originalViewport)
      renderer.setScissor(originalScissor)
      renderer.setScissorTest(originalScissorTest)
      world.enabled = wasWorldEnabled
      world.camera.controls.enabled = controlsEnabled
    }
  }
  const _tightenOrthoFrustum = (renderAspect: number, margin = 0.03) => {
    const { world, model } = ctx
    if (!world) return
    const camera = world.camera.three as any
    if (!camera.isOrthographicCamera) return

    camera.updateMatrixWorld(true)
    const toCameraSpace = new THREE.Matrix4().copy(camera.matrixWorld).invert()
    const bbox = model.boundingBox

    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    const corner = new THREE.Vector3()
    for (let i = 0; i < 8; i++) {
      corner
        .set(
          i & 1 ? bbox.max.x : bbox.min.x,
          i & 2 ? bbox.max.y : bbox.min.y,
          i & 4 ? bbox.max.z : bbox.min.z,
        )
        .applyMatrix4(toCameraSpace)
      minX = Math.min(minX, corner.x)
      maxX = Math.max(maxX, corner.x)
      minY = Math.min(minY, corner.y)
      maxY = Math.max(maxY, corner.y)
    }

    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2
    let halfWidth = ((maxX - minX) / 2) * (1 + margin)
    let halfHeight = ((maxY - minY) / 2) * (1 + margin)

    // Expand the smaller dimension to match the output aspect ratio
    if (halfWidth / halfHeight > renderAspect) {
      halfHeight = halfWidth / renderAspect
    } else {
      halfWidth = halfHeight * renderAspect
    }

    camera.left = centerX - halfWidth
    camera.right = centerX + halfWidth
    camera.top = centerY + halfHeight
    camera.bottom = centerY - halfHeight
    camera.zoom = 1
    camera.updateProjectionMatrix()
  }
  return {
    capture: (name: string, options: CaptureScreenshotOptions = {}) =>
      ctx.run(() => captureScreenshot(name, options)),
  }
}
