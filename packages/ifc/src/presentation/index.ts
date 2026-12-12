import * as THREE from 'three'
import * as OBC from '@thatopen/components'
import * as IFC from 'web-ifc'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { fitModel } from '../internal/fit'
import { signal } from '../internal/signal'

export type StudioTheme = 'light' | 'dark'

export function createPresentationControls(viewer: IfcViewer) {
  const ctx = contextOf(viewer)
  const theme = signal<StudioTheme>('light')
  const hasRoof = signal(false)
  const roofHidden = signal(false)
  const roofIds = new Set<number>()
  const ambient = new THREE.HemisphereLight(0xf5faff, 0x9c9a8c, 1.45)
  const key = new THREE.DirectionalLight(0xfff3df, 2)
  const fill = new THREE.DirectionalLight(0xc5d9ef, 0.65)
  const originalLights = new Map<THREE.Light, boolean>()
  let shadowMapEnabled = false
  let toneMapping: THREE.ToneMapping = THREE.NoToneMapping
  let exposure = 1
  let gridHeight = 0
  let gridColor: THREE.Color | undefined
  let inPlan = false

  function apply() {
    const { world, grid } = ctx
    const renderer = world?.renderer?.three
    if (!renderer) return
    const dark = theme.value === 'dark'
    world.scene.three.background = new THREE.Color(inPlan ? 0xffffff : dark ? 0x151e29 : 0xe9eeeb)
    renderer.toneMapping = inPlan ? toneMapping : THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = inPlan ? exposure : 1.08
    renderer.shadowMap.enabled = inPlan ? shadowMapEnabled : true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    for (const [light, visible] of originalLights) light.visible = inPlan && visible
    ambient.visible = key.visible = fill.visible = !inPlan
    if (grid) {
      grid.three.position.y = inPlan || !ctx.model ? gridHeight : ctx.model.boundingBox.min.y - 0.02
      grid.config.color.set(inPlan && gridColor ? gridColor : dark ? 0x486071 : 0xaab9b0)
    }
    for (const fragment of ctx.model?.items ?? []) {
      const materials = Array.isArray(fragment.mesh.material) ? fragment.mesh.material : [fragment.mesh.material]
      fragment.mesh.castShadow = !inPlan && materials.every(material => !material.transparent)
      fragment.mesh.receiveShadow = !inPlan
      for (const material of materials) material.needsUpdate = true
    }
  }

  async function fitStudio() {
    const { model } = ctx
    const bounds = model.boundingBox
    const center = bounds.getCenter(new THREE.Vector3())
    const size = bounds.getSize(new THREE.Vector3())
    const span = Math.max(size.x, size.y, size.z, 1)
    key.target.position.copy(center)
    key.position.copy(center).add(new THREE.Vector3(-span, 1.5 * span, span))
    fill.target.position.copy(center)
    fill.position.copy(center).add(new THREE.Vector3(span, 0.65 * span, -span))
    Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.01, far: 4 * span })
    key.shadow.camera.updateProjectionMatrix()
    const roof = await model.getAllPropertiesOfType(IFC.IFCROOF)
    const slabs = await model.getAllPropertiesOfType(IFC.IFCSLAB)
    if (!ctx.isCurrent()) return
    const candidates = new Set(Object.keys(roof ?? {}).map(Number))
    for (const [id, slab] of Object.entries(slabs ?? {})) {
      if (slab.PredefinedType?.value === 'ROOF') candidates.add(Number(id))
    }
    for (const id of candidates) {
      if (Object.keys(model.getFragmentMap([id])).length) roofIds.add(id)
    }
    hasRoof.value = roofIds.size > 0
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
    toneMapping = renderer.toneMapping
    exposure = renderer.toneMappingExposure
    shadowMapEnabled = renderer.shadowMap.enabled
    gridHeight = grid?.three.position.y ?? 0
    gridColor = grid?.config.color.clone()
    world.scene.three.traverse(object => {
      if (object instanceof THREE.Light) originalLights.set(object, object.visible)
    })
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.bias = -0.00012
    key.shadow.normalBias = 0.018
    world.scene.three.add(ambient, key, key.target, fill, fill.target)
    ctx.cleanup.add(() => key.shadow.dispose())
    apply()
  })
  ctx.cleared.add(() => {
    roofIds.clear()
    hasRoof.value = false
    roofHidden.value = false
    inPlan = false
  })
  ctx.loaded.add(fitStudio)

  return {
    theme,
    hasRoof,
    roofHidden,
    setTheme(value: StudioTheme) { theme.value = value; apply() },
    setPlan(active: boolean) { inPlan = active; apply() },
    toggleRoof: () => ctx.run(async () => {
      ctx.assertReady()
      if (!roofIds.size) return
      ctx.components.get(OBC.Hider).set(roofHidden.value, ctx.model.getFragmentMap([...roofIds]))
      roofHidden.value = !roofHidden.value
    }),
  }
}
