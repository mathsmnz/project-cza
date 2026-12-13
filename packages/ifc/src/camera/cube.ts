import { Vector3 } from 'three'

const labels = [['Esquerda', 'Direita'], ['Baixo', 'Cima'], ['Trás', 'Frente']] as const

export type CubeRegionKind = 'face' | 'edge' | 'corner'

export interface CubeRegion {
  normal: Vector3
  name: string
  vertices: Vector3[]
  right: Vector3
  up: Vector3
  face: boolean
  kind: CubeRegionKind
}

export interface ProjectedRegion {
  index: number
  kind: CubeRegionKind
  polygon: readonly (readonly [number, number])[]
  center: readonly [number, number]
}

// Truncate each edge of a unit cube. The same polygons are used for drawing
// and hit testing, including the triangles where three bevels meet.
export function cubeRegions(): CubeRegion[] {
  const regions: CubeRegion[] = []
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    const signs = [x, y, z]
    const axes = [0, 1, 2].filter(i => signs[i])
    if (!axes.length) continue
    const name = axes.map(i => labels[i]![signs[i]! > 0 ? 1 : 0]).join(' · ')
    const normal = new Vector3(x, y, z).normalize()
    const up = Math.abs(normal.y) === 1 ? new Vector3(0, 0, -y) : new Vector3(0, 1, 0)
    const right = up.clone().cross(normal).normalize()
    up.crossVectors(normal, right)
    const vertices: Vector3[] = []
    for (const tip of axes) {
      let points = [new Vector3(x, y, z).multiplyScalar(0.66).setComponent(tip, signs[tip]!)]
      for (let i = 0; i < 3; i++) {
        if (!signs[i]) points = points.flatMap(p => [-0.66, 0.66].map(v => p.clone().setComponent(i, v)))
      }
      vertices.push(...points)
    }
    const angle = (p: Vector3) => Math.atan2(p.dot(up), p.dot(right))
    vertices.sort((a, b) => angle(a) - angle(b))
    const kind: CubeRegionKind = axes.length === 1 ? 'face' : axes.length === 2 ? 'edge' : 'corner'
    regions.push({ normal, name, vertices, right, up, face: kind === 'face', kind })
  }
  return regions
}

export function viewAngles(direction: Vector3, current: number) {
  let azimuth: number
  if (Math.abs(direction.y) >= 0.99999) {
    // At top/bottom poles, snap to the nearest 90° cardinal azimuth instead of spinning back to 0.
    const quarter = Math.PI / 2
    azimuth = Math.round(current / quarter) * quarter
  } else {
    const target = Math.atan2(direction.x, direction.z)
    const delta = target - current
    // CameraControls accumulates turns. Take the shortest path even after orbiting.
    azimuth = current + Math.atan2(Math.sin(delta), Math.cos(delta))
  }
  const clampedY = Math.max(-1, Math.min(1, direction.y))
  const polar = Math.max(0.0001, Math.min(Math.PI - 0.0001, Math.acos(clampedY)))
  return { azimuth, polar }
}

export function snapDirection(
  azimuth: number,
  polar: number,
  regions: readonly CubeRegion[],
  faceThreshold = 0.14,
  bevelThreshold = 0.1,
): CubeRegion | null {
  const dir = new Vector3().setFromSphericalCoords(1, polar, azimuth)
  let best: CubeRegion | null = null
  let bestScore = Infinity
  for (const region of regions) {
    const dot = Math.max(-1, Math.min(1, dir.dot(region.normal)))
    const angle = Math.acos(dot)
    const threshold = region.face ? faceThreshold : bevelThreshold
    if (angle <= threshold) {
      const score = angle / threshold
      if (score < bestScore) {
        bestScore = score
        best = region
      }
    }
  }
  return best
}

function pointInPolygon(px: number, py: number, polygon: readonly (readonly [number, number])[]) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!
    const [xj, yj] = polygon[j]!
    const intersects = (yi > py) !== (yj > py) &&
      px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-12) + xi
    if (intersects) inside = !inside
  }
  return inside
}

function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
) {
  const abx = bx - ax
  const aby = by - ay
  const lenSq = abx * abx + aby * aby
  if (lenSq < 1e-12) return Math.hypot(px - ax, py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq))
  return Math.hypot(px - (ax + t * abx), py - (ay + t * aby))
}

function polygonDistance(px: number, py: number, polygon: readonly (readonly [number, number])[]) {
  if (polygon.length < 3) return Infinity
  if (pointInPolygon(px, py, polygon)) return 0
  let min = Infinity
  for (let i = 0; i < polygon.length; i++) {
    const [ax, ay] = polygon[i]!
    const [bx, by] = polygon[(i + 1) % polygon.length]!
    const d = segmentDistance(px, py, ax, ay, bx, by)
    if (d < min) min = d
  }
  return min
}

const kindPriority: Record<CubeRegionKind, number> = { corner: 0, edge: 1, face: 2 }

/**
 * Resolves overlapping or small bevel hit targets by screen-space proximity.
 * Enlarges corner and edge targets slightly without capturing distant empty space.
 */
export function pickRegionByProximity(
  px: number,
  py: number,
  candidates: readonly ProjectedRegion[],
  touch = false,
): number {
  const margins: Record<CubeRegionKind, number> = touch
    ? { corner: 7.5, edge: 5.5, face: 4 }
    : { corner: 3.5, edge: 2.5, face: 2.5 }

  let directSmall = -1
  let directSmallPriority = Infinity
  let directSmallCenter = Infinity

  let bestIndex = -1
  let bestScore = Infinity
  let bestPriority = Infinity
  let bestCenter = Infinity

  for (const candidate of candidates) {
    const dist = polygonDistance(px, py, candidate.polygon)
    const centerDist = Math.hypot(px - candidate.center[0], py - candidate.center[1])
    const priority = kindPriority[candidate.kind]

    if (dist === 0 && candidate.kind !== 'face') {
      if (priority < directSmallPriority || (priority === directSmallPriority && centerDist < directSmallCenter)) {
        directSmall = candidate.index
        directSmallPriority = priority
        directSmallCenter = centerDist
      }
      continue
    }

    const margin = margins[candidate.kind]
    if (dist > margin) continue

    // Normalize by margin so corners/edges right on the border win over the adjacent face rim,
    // while keeping the interior of a face firmly assigned to that face.
    const score = candidate.kind === 'face'
      ? (dist === 0 ? 0.55 : 0.75 + dist / margin)
      : dist / margin

    if (
      score < bestScore - 1e-6 ||
      (Math.abs(score - bestScore) <= 1e-6 &&
        (priority < bestPriority || (priority === bestPriority && centerDist < bestCenter)))
    ) {
      bestIndex = candidate.index
      bestScore = score
      bestPriority = priority
      bestCenter = centerDist
    }
  }

  return directSmall !== -1 ? directSmall : bestIndex
}
