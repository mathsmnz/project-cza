import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
export function createFragmentExporter(viewer: IfcViewer) {
  const ctx = contextOf(viewer)
  return {
    export() {
      ctx.assertReady()
      const bytes = ctx.fragments.export(ctx.model)
      return {
        bytes,
        properties: ctx.model.getLocalProperties(),
        name: ctx.modelName,
      }
    },
  }
}
