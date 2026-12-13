import * as THREE from 'three'
import * as OBC from '@thatopen/components'
import * as IFC from 'web-ifc'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { fitModel } from '../internal/fit'
import { signal, type Readable } from '../internal/signal'
import { createStudioMaterials, type StudioMaterialMode } from './materials'
import {
  DEFAULT_PROJECT_ORIENTATION,
  extractModelOrientation,
  resolveIfcOrientation,
  type ModelOrientation,
} from './orientation'

export type StudioTheme = 'light' | 'dark'
export type { ModelOrientation, StudioMaterialMode }
export { DEFAULT_PROJECT_ORIENTATION, extractModelOrientation, resolveIfcOrientation }

export function createPresentationControls(viewer: IfcViewer) {
  const ctx = contextOf(viewer)
  const theme = signal<StudioTheme>('light')
  const hasRoof = signal(false)
  const roofHidden = signal(false)
  const xray = signal(false)
  const orientation = signal<ModelOrientation>(DEFAULT_PROJECT_ORIENTATION)
  const roofIds = new Set<number>()
  const ambient = new THREE.HemisphereLight(0xf2f8ff, 0x898775, 1.7)
  const key = new THREE.DirectionalLight(0xfff3df, 2)
  const fill = new THREE.DirectionalLight(0xc5d9ef, 0.65)
  const originalLights = new Map<THREE.Light, boolean>()
  const materials = createStudioMaterials()
  let shadowMapEnabled = false
  let shadowMapType: THREE.ShadowMapType = THREE.PCFShadowMap
  let toneMapping: THREE.ToneMapping = THREE.NoToneMapping
  let postproduction = true
  let exposure = 1
  let gridHeight = 0
  let gridDistance = 500
  let studioGridDistance = 40
  let gridColor: THREE.Color | undefined
  let inPlan = false

  function publishOrientation(next: ModelOrientation) {
    orientation.value = next
    if (ctx.world?.scene?.three) {
      ctx.world.scene.three.userData.czaOrientation = next
    }
  }

  function apply() {
    const { world, grid } = ctx
    const worldRenderer = world?.renderer
    if (!worldRenderer) return
    const renderer = worldRenderer.three
    const dark = theme.value === 'dark'
    world.scene.three.background = new THREE.Color(inPlan ? 0xffffff : dark ? 0x151e29 : 0xe9eeeb)
    renderer.toneMapping = inPlan ? toneMapping : THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = inPlan ? exposure : 1.08
    // The studio uses the same direct render path as the approved HTML.
    // Keep the SDK's contours and ambient occlusion available for the plans.
    worldRenderer.postproduction.enabled = inPlan && postproduction
    renderer.shadowMap.enabled = inPlan ? shadowMapEnabled : !xray.value
    renderer.shadowMap.type = inPlan ? shadowMapType : THREE.PCFSoftShadowMap
    for (const [light, visible] of originalLights) light.visible = inPlan && visible
    ambient.visible = key.visible = fill.visible = !inPlan
    ambient.intensity = dark ? 1.6 : 1.7
    fill.intensity = dark ? 0.8 : 0.65
    if (grid) {
      grid.three.position.y = inPlan || !ctx.model ? gridHeight : ctx.model.boundingBox.min.y - 0.02
      grid.config.distance = inPlan ? gridDistance : studioGridDistance
      grid.config.color.set(inPlan && gridColor ? gridColor : dark ? 0x5a7588 : 0xd2ddd5)
    }
    const mode: StudioMaterialMode = inPlan ? 'original' : xray.value ? 'xray' : 'studio'
    for (const fragment of ctx.model?.items ?? []) {
      materials.apply(fragment.mesh, mode)
    }
  }

  async function fitStudio() {
    const { model } = ctx
    const bounds = model.boundingBox
    const center = bounds.getCenter(new THREE.Vector3())
    const size = bounds.getSize(new THREE.Vector3())
    const span = Math.max(size.x, size.y, size.z, 1)
    studioGridDistance = Math.max(8, span * 3.5)
    key.target.position.copy(center)
    key.position.copy(center).add(new THREE.Vector3(-span, 1.5 * span, span))
    fill.target.position.copy(center)
    fill.position.copy(center).add(new THREE.Vector3(span, 0.65 * span, -span))
    Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.01, far: 4 * span })
    key.shadow.camera.updateProjectionMatrix()
    const [roof, slabs, detectedOrientation] = await Promise.all([
      model.getAllPropertiesOfType(IFC.IFCROOF),
      model.getAllPropertiesOfType(IFC.IFCSLAB),
      extractModelOrientation(model).catch(() => DEFAULT_PROJECT_ORIENTATION),
    ])
    if (!ctx.isCurrent()) return
    const candidates = new Set(Object.keys(roof ?? {}).map(Number))
    for (const [id, slab] of Object.entries(slabs ?? {})) {
      if (slab.PredefinedType?.value === 'ROOF') candidates.add(Number(id))
    }
    for (const id of candidates) {
      if (Object.keys(model.getFragmentMap([id])).length) roofIds.add(id)
    }
    hasRoof.value = roofIds.size > 0
    publishOrientation(detectedOrientation)
    apply()
    await ctx.world.camera.controls.setLookAt(
      center.x + span, center.y + span * 0.65, center.z + span,
      center.x, center.y, center.z, false,
    )
    await fitModel(ctx, 0.05)
  }

  ctx.initialized.add(() => {
    const { world, grid } = ctx
    if (!world.renderer) return
    const renderer = world.renderer.three
    postproduction = world.renderer.postproduction.enabled
    toneMapping = renderer.toneMapping
    exposure = renderer.toneMappingExposure
    shadowMapEnabled = renderer.shadowMap.enabled
    shadowMapType = renderer.shadowMap.type
    gridHeight = grid?.three.position.y ?? 0
    gridDistance = grid?.config.distance ?? 500
    gridColor = grid?.config.color.clone()
    world.scene.three.traverse(object => {
      if (object instanceof THREE.Light) originalLights.set(object, object.visible)
    })
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.bias = -0.00012
    key.shadow.normalBias = 0.018
    world.scene.three.add(ambient, key, key.target, fill, fill.target)
    ctx.cleanup.add(() => {
      materials.clear()
      key.shadow.dispose()
      if (world.scene?.three?.userData) delete world.scene.three.userData.czaOrientation
    })
    apply()
  })
  ctx.cleared.add(() => {
    materials.clear()
    roofIds.clear()
    hasRoof.value = false
    roofHidden.value = false
    xray.value = false
    inPlan = false
    publishOrientation(DEFAULT_PROJECT_ORIENTATION)
  })
  ctx.loaded.add(fitStudio)

  return {
    theme: theme as Readable<StudioTheme>,
    hasRoof: hasRoof as Readable<boolean>,
    roofHidden: roofHidden as Readable<boolean>,
    xray: xray as Readable<boolean>,
    orientation: orientation as Readable<ModelOrientation>,
    setTheme(value: StudioTheme) { theme.value = value; apply() },
    setPlan(active: boolean) { inPlan = active; apply() },
    setXray(active: boolean) { xray.value = active; apply() },
    toggleXray() { xray.value = !xray.value; apply() },
    toggleRoof: () => ctx.run(async () => {
      ctx.assertReady()
      if (!roofIds.size) return
      ctx.components.get(OBC.Hider).set(roofHidden.value, ctx.model.getFragmentMap([...roofIds]))
      roofHidden.value = !roofHidden.value
    }),
  }
}
