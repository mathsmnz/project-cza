import { IFCBUILDINGSTOREY } from 'web-ifc'
import type { IfcViewer } from '../core'
import { contextOf } from '../internal/context'

export interface SpaceStorey {
  storeyId: string
  planId: string
  name: string
}

/** Plans use GlobalId, the worker and the geometry use model-local express IDs. */
export async function getSpaceStoreys(
  viewer: IfcViewer,
): Promise<SpaceStorey[]> {
  const ctx = contextOf(viewer)
  ctx.assertReady()
  const model = ctx.model
  const rows = await model.getAllPropertiesOfType(IFCBUILDINGSTOREY)
  if (
    model !== ctx.model ||
    viewer.state.value.status !== 'ready' ||
    !ctx.isCurrent()
  )
    return []
  return Object.entries(rows ?? {}).flatMap(([storeyId, row]) => {
    const planId = row.GlobalId?.value
    if (typeof planId !== 'string' || !planId) return []
    return [{ storeyId, planId, name: String(row.Name?.value ?? storeyId) }]
  })
}
