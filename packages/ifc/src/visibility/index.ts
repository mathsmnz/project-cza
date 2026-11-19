import * as OBC from '@thatopen/components'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { signal, type Readable } from '../internal/signal'
export type ToggleableIfcEntity = 'IFCROOF' | 'IFCSLAB'
export interface ToggleableIfcElement {
  id: number
  entity: ToggleableIfcEntity
  name: string
}
export function createVisibilityControls(viewer: IfcViewer) {
  const ctx = contextOf(viewer)
  const toggleableElements = signal<ToggleableIfcElement[]>([])
  function setElementsVisibility(ids: number[], visible: boolean) {
    const { model, components, classifier } = ctx
    if (!model) return
    const hider = components.get(OBC.Hider)
    const items = model.getFragmentMap(ids)
    if (items) {
      hider.set(visible, items)
    }
  }

  async function refreshToggleableElements() {
    const { model, components, classifier } = ctx
    if (!model) {
      toggleableElements.value = []
      return
    }

    const elements: ToggleableIfcElement[] = []

    for (const entity of ['IFCROOF', 'IFCSLAB'] as ToggleableIfcEntity[]) {
      const entityMap = classifier.find({ entities: [entity] })
      const ids = new Set<number>()

      for (const fragID in entityMap) {
        const expressIDs = entityMap[fragID]
        if (!expressIDs) continue

        for (const expressID of expressIDs) {
          ids.add(expressID)
        }
      }

      for (const id of ids) {
        const properties = await model.getProperties(id)
        const rawName = properties?.Name?.value ?? properties?.Name
        const rawGlobalId = properties?.GlobalId?.value ?? properties?.GlobalId
        const name = String(rawName || rawGlobalId || `${entity} #${id}`)

        elements.push({ id, entity, name })
      }
    }

    if (!ctx.isCurrent()) return
    toggleableElements.value = elements.sort((a, b) => {
      if (a.entity !== b.entity) return a.entity.localeCompare(b.entity)
      return a.name.localeCompare(b.name, undefined, { numeric: true })
    })
  }
  ctx.loaded.add(refreshToggleableElements)
  ctx.cleared.add(() => {
    toggleableElements.value = []
  })
  return {
    elements: toggleableElements as Readable<ToggleableIfcElement[]>,
    setElementsVisibility: (ids: number[], visible: boolean) =>
      ctx.run(async () => {
        ctx.assertReady()
        setElementsVisibility(ids, visible)
      }),
  }
}
