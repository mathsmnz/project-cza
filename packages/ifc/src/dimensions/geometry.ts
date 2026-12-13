import { Vector3 } from 'three'

export type DimensionAxis = 'x' | 'y' | 'z'
export const dimensionAxes = ['x', 'y', 'z'] as const
export type ScreenPoint = { x: number; y: number }
export type DimensionValue = { axis: DimensionAxis; name: string; value: number; approximate: boolean }

function horizontalHull(vertices: Vector3[]) {
  const points = [...vertices].sort((a, b) => a.x - b.x || a.z - b.z)
  const turn = (a: Vector3, b: Vector3, c: Vector3) =>
    (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)
  function half(ordered: Vector3[]) {
    const edge: Vector3[] = []
    for (const point of ordered) {
      while (edge.length > 1 && turn(edge[edge.length - 2]!, edge[edge.length - 1]!, point) <= 1e-9) edge.pop()
      edge.push(point)
    }
    return edge.slice(0, -1)
  }
  return half(points).concat(half(points.reverse()))
}

function range(vertices: Vector3[], axis: Vector3) {
  let min = Infinity
  let max = -Infinity
  for (const vertex of vertices) {
    const projection = vertex.dot(axis)
    min = Math.min(min, projection)
    max = Math.max(max, projection)
  }
  return { min, max, length: max - min }
}

export function orientedBounds(vertices: Vector3[]) {
  const hull = horizontalHull(vertices)
  const normal = (axis: Vector3) => new Vector3(-axis.z, 0, axis.x)
  let lengthAxis = new Vector3(1, 0, 0)
  let area = Infinity
  for (const [index, vertex] of hull.entries()) {
    const axis = hull[(index + 1) % hull.length]!.clone().sub(vertex).setY(0)
    if (axis.lengthSq() < 1e-10) continue
    axis.normalize()
    const across = normal(axis)
    const alongSize = range(hull, axis).length
    const acrossSize = range(hull, across).length
    if (alongSize * acrossSize >= area - 1e-8) continue
    area = alongSize * acrossSize
    lengthAxis = alongSize >= acrossSize ? axis : across
  }
  const axes = [lengthAxis, new Vector3(0, 1, 0), normal(lengthAxis)]
  return { axes, ranges: axes.map(axis => range(vertices, axis)) }
}

export function horizontalHullArea(vertices: Vector3[]): number {
  const hull = horizontalHull(vertices)
  if (hull.length < 3) return 0
  let sum = 0
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i]!
    const b = hull[(i + 1) % hull.length]!
    sum += a.x * b.z - b.x * a.z
  }
  return Math.abs(sum) * 0.5
}

/**
 * Assesses whether a horizontal element (e.g. slab) is close enough to a clean rectangle
 * for bounding-box Length and Width to be unambiguous. Irregular shapes (L-shapes, notches,
 * polygons) return `regular: false` so ambiguous Length/Width dimensions can be omitted.
 */
export function assessHorizontalRegularity(
  vertices: Vector3[],
  bounds: ReturnType<typeof orientedBounds>,
  upwardSurfaceArea?: number,
): { regular: boolean; fillRatio: number } {
  const length = bounds.ranges[0]?.length ?? 0
  const width = bounds.ranges[2]?.length ?? 0
  const obbArea = length * width
  if (obbArea <= 1e-6) return { regular: false, fillRatio: 0 }
  const hullArea = horizontalHullArea(vertices)
  const hullRatio = hullArea / obbArea
  const fillRatio = upwardSurfaceArea !== undefined && upwardSurfaceArea > 1e-4
    ? upwardSurfaceArea / obbArea
    : hullRatio
  const regular = hullRatio >= 0.92 && fillRatio >= 0.88 && fillRatio <= 1.12
  return { regular, fillRatio }
}

export interface DimensionLine extends DimensionValue {
  first: ScreenPoint
  second: ScreenPoint
  start: ScreenPoint
  end: ScreenPoint
  label: ScreenPoint
  nx: number
  ny: number
}

export function layoutDimensions(
  bounds: ReturnType<typeof orientedBounds>,
  values: DimensionValue[],
  project: (point: Vector3) => ScreenPoint | undefined,
  width: number,
  height: number,
  planHeight?: number,
) {
  const ranges = bounds.ranges.map(({ min, max }, index) =>
    [min, index === 1 && planHeight !== undefined ? Math.max(min, Math.min(max, planHeight)) : max],
  )
  const corner = (coordinates: number[]) => bounds.axes.reduce(
    (point, axis, index) => point.addScaledVector(axis, coordinates[index]!), new Vector3(),
  )
  const center = project(corner(ranges.map(([min, max]) => (min! + max!) / 2)))
  const lines: DimensionLine[] = []
  if (!center) return lines
  for (const value of values) {
    if (planHeight !== undefined && value.axis === 'y') continue
    const index = dimensionAxes.indexOf(value.axis)
    const [u, v] = [0, 1, 2].filter(axis => axis !== index) as [number, number]
    let best: DimensionLine | undefined
    let bestScore = -Infinity
    for (const uSide of [0, 1]) for (const vSide of [0, 1]) {
      const coordinates = [0, 0, 0]
      coordinates[u] = ranges[u]![uSide]!
      coordinates[v] = ranges[v]![vSide]!
      coordinates[index] = ranges[index]![0]!
      const first = project(corner(coordinates))
      coordinates[index] = ranges[index]![1]!
      const second = project(corner(coordinates))
      if (!first || !second) continue
      const dx = second.x - first.x
      const dy = second.y - first.y
      const length = Math.hypot(dx, dy)
      if (length < 0.45) continue
      const mid = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
      let nx = -dy / length
      let ny = dx / length
      const outward = (mid.x - center.x) * nx + (mid.y - center.y) * ny
      if (outward < 0) { nx = -nx; ny = -ny }
      const offset = (point: ScreenPoint, amount: number) => ({ x: point.x + nx * amount, y: point.y + ny * amount })
      for (const gap of [14, 25, 38]) {
        const label = offset(mid, gap + 12)
        const margin = Math.min(label.x - 42, width - label.x - 42, label.y - 14, height - label.y - 14)
        const collision = lines.some(line => Math.abs(label.x - line.label.x) < 75 && Math.abs(label.y - line.label.y) < 17)
        const score = Math.abs(outward) * 0.5 + length * 0.08 - gap * 0.22 - (collision ? 250 : 0) + Math.min(margin, 0) * 3
        if (score <= bestScore) continue
        bestScore = score
        best = { ...value, first, second, start: offset(first, gap), end: offset(second, gap), label, nx, ny }
      }
    }
    if (best) lines.push(best)
  }
  return lines
}
