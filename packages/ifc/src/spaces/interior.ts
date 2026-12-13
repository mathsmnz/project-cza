import { contains, type Polygon } from './planar'
import { section, type Part, type XZ } from './section'
import type { SpaceRegion } from './contract'

export function inside(p: Polygon, q: XZ) {
  return contains(p.outer, q) && !p.holes.some((h) => contains(h, q))
}

export function edges(p: Polygon) {
  return [p.outer, ...p.holes].flatMap((r) =>
    r.map((a, i) => ({ a, b: r[(i + 1) % r.length] })),
  )
}

type Line = { a: XZ; b: XZ }
const subtract = (a: XZ, b: XZ): XZ => [a[0] - b[0], a[1] - b[1]]
const cross = (a: XZ, b: XZ) => a[0] * b[1] - a[1] * b[0]
const move = (p: XZ, d: XZ, t: number): XZ => [p[0] + t * d[0], p[1] + t * d[1]]
function distance(p: XZ, { a, b }: Line) {
  const [x, z] = subtract(b, a)
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1)),
  )
  return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - z * t)
}
function ray(p: XZ, d: XZ, lines: Line[]) {
  let nearest = Infinity
  for (const { a, b } of lines) {
    const v = subtract(b, a),
      den = cross(d, v)
    if (Math.abs(den) < 1e-12) continue
    const u = subtract(a, p),
      s = cross(u, d) / den,
      t = cross(u, v) / den
    if (s >= -1e-9 && s <= 1 + 1e-9 && t > 0) nearest = Math.min(nearest, t)
  }
  return nearest
}

export function surfaces(parts: Part[]) {
  const faces: { ring: XZ[]; ys: number[]; det: number; kind: string }[] = []
  for (const { kind, points, indices } of parts) {
    if (kind !== 'slab' && kind !== 'roof') continue
    for (let i = 0; i < indices.length; i += 3) {
      const tri = indices.slice(i, i + 3).map((j) => points[j])
      const ring = tri.map(([x, , z]): XZ => [x, z])
      const det = cross(subtract(ring[1], ring[0]), subtract(ring[2], ring[0]))
      if (Math.abs(det) > 1e-10)
        faces.push({ kind, ring, ys: tri.map((q) => q[1]), det })
    }
  }
  return faces
}
type Faces = ReturnType<typeof surfaces>

// Vertical line through the actual projected triangles, including sloped roofs.
export function headroom(p: XZ, y: number, faces: Faces) {
  let floor = false,
    ceiling = Infinity
  for (const {
    ring: [a, b, c],
    ys,
    det,
    kind,
  } of faces) {
    const u = cross(subtract(p, a), subtract(c, a)) / det
    const v = cross(subtract(b, a), subtract(p, a)) / det
    if (u < -1e-8 || v < -1e-8 || u + v > 1 + 1e-8) continue
    const hit = ys[0] + u * (ys[1] - ys[0]) + v * (ys[2] - ys[0]) - y
    if (kind === 'slab' && Math.abs(hit) <= 0.001) floor = true
    if (hit > 0.001) ceiling = Math.min(ceiling, hit)
  }
  return floor && Number.isFinite(ceiling) ? ceiling : undefined
}

const directions = Array.from(
  { length: 24 },
  (_, i): XZ => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)],
)
const eyeHeight = 1.55
const clearance = 0.3
export function interiorView(
  region: SpaceRegion,
  parts: Part[],
  faces: Faces,
  entries: XZ[],
) {
  const floor = region.floorY,
    eyeY = floor + eyeHeight
  const obstacles = parts.filter((p) =>
    ['wall', 'column', 'door', 'window', 'slab', 'roof'].includes(p.kind),
  )
  const cuts = section(obstacles, eyeY)
  // Reject candidates inside solid sections even if the footprint is declared.
  const solids = new Map<number, Line[]>()
  for (const line of cuts) {
    const group = solids.get(line.id) ?? []
    group.push(line)
    solids.set(line.id, group)
  }
  const occupied = ([x, z]: XZ) => {
    for (const lines of solids.values()) {
      let odd = false
      for (const { a, b } of lines)
        if (
          a[1] > z !== b[1] > z &&
          x < a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1])
        )
          odd = !odd
      if (odd) return true
    }
    return false
  }
  let best: SpaceRegion['views'][number] | undefined,
    score = -Infinity
  for (const shape of region.footprints) {
    const lines = [...edges(shape), ...cuts]
    const xs = shape.outer.map((p) => p[0]),
      zs = shape.outer.map((p) => p[1])
    const x = Math.min(...xs),
      z = Math.min(...zs),
      w = Math.max(...xs) - x,
      h = Math.max(...zs) - z
    const nx = Math.min(18, Math.ceil(w / 0.25)),
      nz = Math.min(18, Math.ceil(h / 0.25))
    const candidates = [...entries]
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++)
        candidates.push([x + (w * (i + 0.5)) / nx, z + (h * (j + 0.5)) / nz])
    for (const p of candidates) {
      if (!inside(shape, p) || occupied(p)) continue
      let gap = Infinity
      for (const line of lines) {
        gap = Math.min(gap, distance(p, line))
        if (gap < clearance) break
      }
      if (gap < clearance) continue
      if ((headroom(p, floor, faces) ?? 0) < eyeHeight + 0.2) continue
      const ranges = directions.map((d) => ray(p, d, lines))
      for (let i = 0; i < ranges.length; i++) {
        const length = ranges[i]
        if (!Number.isFinite(length) || length < 0.95) continue
        const j = (i + 1) % 24,
          k = (i + 23) % 24
        const value =
          Math.min(gap, 1.2) +
          0.35 * length +
          0.4 * Math.min(ranges[j], ranges[k], length) +
          (entries.includes(p) ? 0.3 : 0)
        if (value <= score) continue
        const q = move(p, directions[i], Math.min(3, length - 0.2))
        if (!inside(shape, q) || occupied(q)) continue
        score = value
        best = {
          kind: 'interior',
          eye: [p[0], eyeY, p[1]],
          target: [q[0], eyeY, q[1]],
        }
      }
    }
  }
  return best
}
