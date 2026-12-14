import * as OBC from '@thatopen/components'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { signal, type Readable } from '../internal/signal'
export type ToggleableIfcEntity = 'IFCROOF' | 'IFCSLAB'
export interface ToggleableIfcElement {
  id: number
  entity: ToggleableIfcEntity
  isRoof: boolean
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

        const isRoof = entity === 'IFCROOF' || properties?.PredefinedType?.value === 'ROOF'
        elements.push({ id, entity, name, isRoof })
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
    applyHiddenElements: (manual: readonly number[], hideRoof: boolean) =>
      ctx.run(async () => {
        ctx.assertReady()
        const hidden = new Set(manual)
        const show: number[] = []
        const hide: number[] = []
        for (const item of toggleableElements.value) {
          if (hidden.has(item.id) || (hideRoof && item.isRoof)) hide.push(item.id)
          else show.push(item.id)
        }
        if (show.length) setElementsVisibility(show, true)
        if (hide.length) setElementsVisibility(hide, false)
      }),
    setElementsVisibility: (ids: number[], visible: boolean) =>
      ctx.run(async () => {
        ctx.assertReady()
        setElementsVisibility(ids, visible)
      }),
  }
}
