import * as THREE from 'three'
import * as OBCF from '@thatopen/components-front'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { signal, type Readable } from '../internal/signal'
import { prepareClipGeometry } from './clipGeometry'
export interface Plan {
  id: string
  name: string
}
export function createPlanControls(viewer: IfcViewer) {
  const ctx = contextOf(viewer)
  const plans = ctx.components.get(OBCF.Plans)
  const reactivePlansList = signal<Plan[]>([])
  let firstPlan = true
  async function _planManager() {
    const { world, model, components, fragments, classifier, highlighter } = ctx
    if (!world) return
    plans.world = world
    await plans.generate(model)
    firstPlan = true

    if (ctx.isCurrent())
      reactivePlansList.value = plans.list.map(({ id, name }) => ({ id, name }))

    // const cullers = components.get(OBC.Cullers)
    // culler = cullers.create(world)
    // for (const fragment of model.items) {
    //   culler.add(fragment.mesh)
    // }

    // culler.needsUpdate = true

    // world.camera.controls.addEventListener('sleep', () => {
    //   culler.needsUpdate = true
    // })
  }

  const activatePlan = async (plan: { id: string }) => {
    const { world, model, components, fragments, classifier, highlighter } = ctx
    if (!world || !world.renderer || !model) {
      return
    }

    world.renderer.postproduction.customEffects.minGloss = 0.1
    highlighter.backupColor = new THREE.Color('white')
    world.scene.three.background = new THREE.Color('white')
    const plansComponent = world.components.get(OBCF.Plans)
    await plansComponent.goTo(plan.id)
    if (firstPlan) {
      // Origin normalization follows the first IFC mesh, not the floor centre.
      const center = model.boundingBox.getCenter(new THREE.Vector3())
      const size = model.boundingBox.getSize(new THREE.Vector3())
      const ortho = world.camera.threeOrtho
      const controls = world.camera.controls
      const eye = controls.getPosition(new THREE.Vector3())
      const target = controls.getTarget(new THREE.Vector3())
      const zoom = Math.min(
        (ortho.right - ortho.left) / size.x,
        (ortho.top - ortho.bottom) / size.z,
      )
      if (Number.isFinite(zoom) && zoom > 0) {
        await controls.setLookAt(center.x, eye.y, center.z, center.x, target.y, center.z, false)
        await controls.zoomTo(zoom * 0.9, false)
      }
      firstPlan = false
    }
    // Sections.exit disables the edges. Rebuild them on return, including
    // sections whose height was corrected while the plan was inactive.
    const edges = plansComponent.currentPlan?.plane.edges
    if (edges) {
      edges.enabled = true
      edges.fillNeedsUpdate = true
      edges.update()
      edges.visible = true
    }

    //culler.needsUpdate = true
  }

  const exitPlanView = async () => {
    const { world, model, components, fragments, classifier, highlighter } = ctx
    if (!world || !world.renderer || !model) {
      return
    }
    world.renderer.postproduction.customEffects.minGloss = 0.0
    highlighter.backupColor = null
    highlighter.clear()
    classifier.resetColor(classifier.find({ models: [model.uuid] }))
    world.scene.three.background = new THREE.Color('white')
    const plansComponent = world.components.get(OBCF.Plans)
    await plansComponent.exitPlanView()

    //culler.needsUpdate = true
  }

  async function _setupStyling() {
    const { world, model, components, fragments, classifier, highlighter } = ctx
    if (!world) return
    const edges = components.get(OBCF.ClipEdges)

    classifier.byModel(model.uuid, model)
    classifier.byEntity(model)

    const modelItems = classifier.find({ models: [model.uuid] })
    const thickItems = classifier.find({
      entities: ['IFCWALLSTANDARDCASE', 'IFCWALL'],
    })

    const thinItems = classifier.find({
      entities: [
        'IFCDOOR',
        'IFCWINDOW',
        'IFCPLATE',
        'IFCMEMBER',
        'IFCFURNISHINGELEMENT',
      ],
    })

    // Define material style for the base model
    const baseFill = new THREE.MeshBasicMaterial({ color: 'black', side: 2 })
    const baseLine = new THREE.LineBasicMaterial({ color: 'black' })
    const baseOutline = new THREE.MeshBasicMaterial({
      color: 'black',
      opacity: 0.2,
      side: 2,
      transparent: true,
    })

    // Create the base edge style
    if (!edges.styles.list.base) {
      edges.styles.create(
        'base',
        new Set(),
        world,
        baseLine,
        baseFill,
        baseOutline,
      )
    } else {
      baseFill.dispose()
      baseLine.dispose()
      baseOutline.dispose()
      edges.styles.list.base.meshes.clear()
      edges.styles.list.base.fragments = {}
    }

    for (const fragID in modelItems) {
      const foundFrag = fragments.list.get(fragID)
      if (!foundFrag || !('mesh' in foundFrag)) continue
      const { mesh } = foundFrag
      if (!prepareClipGeometry(mesh.geometry)) continue
      if (edges.styles.list.base) {
        edges.styles.list.base.fragments[fragID] = new Set(modelItems[fragID])
        edges.styles.list.base.meshes.add(mesh)
      }
    }

    const grayFill = new THREE.MeshBasicMaterial({ color: 'gray', side: 2 })
    const blackLine = new THREE.LineBasicMaterial({ color: 'black' })
    const blackOutline = new THREE.MeshBasicMaterial({
      color: 'black',
      opacity: 0.5,
      side: 2,
      transparent: true,
    })

    if (!edges.styles.list.thick) {
      edges.styles.create(
        'thick',
        new Set(),
        world,
        blackLine,
        grayFill,
        blackOutline,
      )
    } else {
      grayFill.dispose()
      blackLine.dispose()
      blackOutline.dispose()
      edges.styles.list.thick.meshes.clear()
      edges.styles.list.thick.fragments = {}
    }

    for (const fragID in thickItems) {
      const foundFrag = fragments.list.get(fragID)
      if (!foundFrag || !prepareClipGeometry(foundFrag.mesh.geometry)) continue
      const { mesh } = foundFrag
      if (edges.styles.list.thick) {
        edges.styles.list.thick.fragments[fragID] = new Set(thickItems[fragID])
        edges.styles.list.thick.meshes.add(mesh)
      }
    }

    if (!edges.styles.list.thin) {
      edges.styles.create('thin', new Set(), world)
    } else {
      edges.styles.list.thin.meshes.clear()
      edges.styles.list.thin.fragments = {}
    }

    for (const fragID in thinItems) {
      const foundFrag = fragments.list.get(fragID)
      if (!foundFrag || !prepareClipGeometry(foundFrag.mesh.geometry)) continue
      const { mesh } = foundFrag
      if (edges.styles.list.thin) {
        edges.styles.list.thin.fragments[fragID] = new Set(thinItems[fragID])
        edges.styles.list.thin.meshes.add(mesh)
      }
    }

    await edges.update(true)
  }
  ctx.loaded.add(async () => {
    await _planManager()
    await _setupStyling()
  })
  ctx.cleared.add(async () => {
    if (plans.currentPlan) await plans.exitPlanView()
    plans.dispose()
    reactivePlansList.value = []
  })
  return {
    plans: reactivePlansList as Readable<Plan[]>,
    // The IFC storey placement can describe a reference level above the actual
    // slab. Use the measured local elevation when the analysis identifies it.
    setCutHeight(id: string, y: number) {
      const plan = plans.list.find((entry) => entry.id === id)
      if (!plan || !Number.isFinite(y)) return
      const { plane } = plan
      plane.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(0, -1, 0),
        new THREE.Vector3(0, y, 0),
      )
      // SimplePlane.update skips disabled plans until they become active.
      plane.three.setFromNormalAndCoplanarPoint(plane.normal, plane.origin)
      plane.edges.fillNeedsUpdate = true
      if (plans.currentPlan?.id === id) plane.edges.update()
    },
    selectPlan: (id: string) =>
      ctx.run(async () => {
        ctx.assertReady()
        await activatePlan({ id })
      }),
    resetPlanView: () => ctx.run(exitPlanView),
  }
}
