import { area, difference, type Polygon } from './planar'
import type { SpaceRegion } from './contract'
import type { surfaces } from './interior'

type Faces = ReturnType<typeof surfaces>
const tolerance = 0.001
const measure = ({ outer, holes }: Polygon) =>
  Math.abs(area(outer)) - holes.reduce((sum, h) => sum + Math.abs(area(h)), 0)

// Return uncovered area only when the planar subdivision is complete.
// Holes (e.g. a column) are excluded from every coverage comparison.
function remaining(shape: Polygon, faces: Faces) {
  const result = difference(
    [shape.outer],
    [...shape.holes.map((h) => [h]), ...faces.map((f) => [f.ring])],
    1e-6,
  )
  if (result.errors) return undefined
  return result.polygons.reduce((m, p) => m + measure(p), 0)
}

export function flatVolume(room: SpaceRegion, faces: Faces) {
  if (!room.footprints.length) return
  const y = room.floorY
  const flatAt = (face: Faces[number], level: number) =>
    face.ys.every((h) => Math.abs(h - level) <= tolerance)
  const floor = faces.filter((f) => f.kind === 'slab' && flatAt(f, y))
  if (!floor.length) return
  const levels = [
    ...new Set(
      faces
        .filter((f) => f.ys[0] > y + tolerance && flatAt(f, f.ys[0]))
        .map((f) => f.ys[0]),
    ),
  ].sort((a, b) => a - b)
  const shapes = room.footprints
  const covers = (group: Faces) =>
    group.length &&
    shapes.every((s) => (remaining(s, group) ?? Infinity) < 1e-6)
  if (!covers(floor)) return
  for (const top of levels) {
    const ceiling = faces.filter((f) => flatAt(f, top))
    if (!covers(ceiling)) continue
    // Reject steps or slopes intruding between the verified planes.
    const obstacles = faces.filter(
      (f) =>
        Math.max(...f.ys) > y + tolerance &&
        Math.min(...f.ys) < top - tolerance,
    )
    if (
      obstacles.length &&
      shapes.some((s) => {
        const left = remaining(s, obstacles)
        return left === undefined || Math.abs(left - measure(s)) > 1e-6
      })
    )
      return
    const heightM = top - y
    return {
      heightM,
      volumeM3: heightM * shapes.reduce((total, s) => total + measure(s), 0),
    }
  }
}
