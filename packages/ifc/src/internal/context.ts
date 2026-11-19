import type * as OBC from '@thatopen/components'
import type * as OBCF from '@thatopen/components-front'
import type { FragmentsGroup } from '@thatopen/fragments'
import type { IfcViewer } from '../core/index'
export interface Context {
  components: OBC.Components
  fragments: OBC.FragmentsManager
  classifier: OBC.Classifier
  highlighter: OBCF.Highlighter
  world: OBC.SimpleWorld<
    OBC.SimpleScene,
    OBC.OrthoPerspectiveCamera,
    OBCF.PostproductionRenderer
  >
  model: FragmentsGroup
  modelName: string
  grid: OBC.SimpleGrid | undefined
  initialized: Set<() => void>
  loaded: Set<() => Promise<void>>
  cleared: Set<() => void | Promise<void>>
  cleanup: Set<() => void>
  run<T>(work: () => Promise<T>): Promise<T>
  isCurrent(): boolean
  assertReady(): void
}
const contexts = new WeakMap<IfcViewer, Context>()
export function register(viewer: IfcViewer, context: Context) {
  contexts.set(viewer, context)
}
export function contextOf(viewer: IfcViewer): Context {
  const context = contexts.get(viewer)
  if (!context) throw new Error('Unknown IFC viewer')
  return context
}
