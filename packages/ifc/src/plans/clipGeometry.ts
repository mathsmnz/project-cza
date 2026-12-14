import type { BufferGeometry } from 'three'

// That Open installs these methods on BufferGeometry at runtime. ClipEdges
// builds the index for initial meshes only, while our styles start empty.
export function prepareClipGeometry(
  geometry: BufferGeometry & {
    boundsTree?: unknown
    computeBoundsTree?: () => unknown
  },
) {
  if (!geometry.getAttribute('position')?.count) return false
  if (!geometry.boundsTree) geometry.computeBoundsTree?.()
  return !!geometry.boundsTree
}
