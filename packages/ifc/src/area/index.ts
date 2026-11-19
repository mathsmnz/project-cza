import * as WEBIFC from 'web-ifc'
import * as THREE from 'three'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { createGroundFloorAreaAccumulator } from './ground-floor.js'

export interface AreaResult {
  value: number
  method: 'ground-floor-slabs'
  visibleOnly: boolean
  elevation: number
}

export function createAreaCalculator(viewer: IfcViewer) {
  const ctx = contextOf(viewer)
  async function calculateModelArea(visibleOnly = false): Promise<AreaResult> {
    ctx.assertReady()
    const { model } = ctx
    const slabs = await model.getAllPropertiesOfType(WEBIFC.IFCSLAB)
    const floorIds = new Set(Object.entries(slabs ?? {})
      .filter(([, slab]) => slab?.PredefinedType?.value === 'FLOOR')
      .map(([id]) => Number(id)))
    const measurement = createGroundFloorAreaAccumulator()
    const p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), p3 = new THREE.Vector3()
    const matrix = new THREE.Matrix4()
    for (const frag of model.items) {
      const mesh = frag.mesh
      const pos = mesh.geometry.attributes.position?.array
      const index = mesh.geometry.index?.array
      if (!pos || !index) continue
      for (const id of frag.ids as Iterable<number>) {
        if (!floorIds.has(id)) continue
        // Hidden ground floors still establish the level; hiding them must not
        // cause the measurement to jump to an upper slab.
        const visible = !visibleOnly || !frag.hiddenItems?.has(id)
        const instances = frag.getInstancesIDs(id)
        if (!instances) continue
        for (const instance of instances) {
          mesh.getMatrixAt(instance, matrix)
          for (let i = 0; i < index.length; i += 3) {
            const a = index[i]! * 3, b = index[i + 1]! * 3, c = index[i + 2]! * 3
            p1.set(pos[a]!, pos[a+1]!, pos[a+2]!).applyMatrix4(matrix)
            p2.set(pos[b]!, pos[b+1]!, pos[b+2]!).applyMatrix4(matrix)
            p3.set(pos[c]!, pos[c+1]!, pos[c+2]!).applyMatrix4(matrix)
            measurement.addTriangle(p1, p2, p3, visible)
          }
        }
      }
    }
    return { ...measurement.result(), method: 'ground-floor-slabs', visibleOnly }
  }
  return { calculate: (visibleOnly = false) => ctx.run(() => calculateModelArea(visibleOnly)) }
}
