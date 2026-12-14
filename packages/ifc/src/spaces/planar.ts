import type { XZ } from './section'

type Edge = { a: XZ; b: XZ }
type Segment = Edge & { id: number }
type Ring = XZ[]

const delta = (a: XZ, b: XZ): XZ => [a[0] - b[0], a[1] - b[1]]
const cross = (a: XZ, b: XZ) => a[0] * b[1] - a[1] * b[0]
const distance = (a: XZ, b: XZ) => Math.hypot(...delta(a, b))
const edgesOf = (ring: Ring) =>
  ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length] }))

export function area(ring: Ring) {
  return edgesOf(ring).reduce((sum, { a, b }) => sum + cross(a, b), 0) / 2
}

export function contains(ring: Ring, [x, z]: XZ) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [u, v] = ring[i],
      [s, t] = ring[j]
    if (v > z !== t > z && x < u + ((s - u) * (z - v)) / (t - v))
      inside = !inside
  }
  return inside
}

// Small diagnostic sections only: split at intersections and endpoints of
// collinear overlaps before discarding duplicate undirected edges.
function split(input: Edge[], eps: number) {
  const points: XZ[] = []
  function node(p: XZ) {
    const existing = points.find((q) => distance(p, q) <= eps)
    if (existing) return existing
    points.push(p)
    return p
  }
  const lines = input
    .map(({ a, b }) => [node(a), node(b)])
    .filter(([a, b]) => a !== b)
  for (let i = 0; i < lines.length; i++) {
    const [a, b] = lines[i],
      r = delta(b, a)
    for (let j = i + 1; j < lines.length; j++) {
      const [c, d] = lines[j],
        s = delta(d, c),
        den = cross(r, s)
      if (!den) continue
      const t = cross(delta(c, a), s) / den,
        u = cross(delta(c, a), r) / den
      if (t > 0 && t < 1 && u > 0 && u < 1)
        node([a[0] + r[0] * t, a[1] + r[1] * t])
    }
  }
  const unique = new Map<string, Edge>()
  for (const [a, b] of lines) {
    const r = delta(b, a),
      len = distance(a, b)
    const chain = points
      .filter((p) => {
        if (p === a || p === b) return true
        const v = delta(p, a),
          dot = v[0] * r[0] + v[1] * r[1]
        return dot > 0 && dot < len * len && Math.abs(cross(v, r)) <= eps * len
      })
      .sort((p, q) => distance(p, a) - distance(q, a))
    for (let i = 1; i < chain.length; i++) {
      const p = chain[i - 1],
        q = chain[i]
      unique.set([points.indexOf(p), points.indexOf(q)].sort().join(':'), {
        a: p,
        b: q,
      })
    }
  }
  return [...unique.values()]
}

// Follow each directed boundary with its enclosed face on the left.
function trace(edges: Edge[]) {
  const outgoing = new Map<XZ, Edge[]>()
  for (const edge of edges) {
    const list = outgoing.get(edge.a) ?? []
    list.push(edge)
    outgoing.set(edge.a, list)
  }
  const used = new Set<Edge>(),
    rings: Ring[] = []
  let broken = 0
  for (const start of edges) {
    if (used.has(start)) continue
    const ring: Ring = []
    let current: Edge | undefined = start
    while (current && !used.has(current)) {
      used.add(current)
      const { a, b }: Edge = current
      ring.push(a)
      const reverse = Math.atan2(a[1] - b[1], a[0] - b[0])
      let best = Infinity
      current = undefined
      for (const next of outgoing.get(b) ?? []) {
        if (next.b === a) continue
        const angle = Math.atan2(next.b[1] - b[1], next.b[0] - b[0])
        const turn = (reverse - angle + Math.PI * 2) % (Math.PI * 2)
        if (turn < best) {
          best = turn
          current = next
        }
      }
    }
    if (current === start && ring.length >= 3) rings.push(ring)
    else broken++
  }
  return { rings, broken }
}

export function reconstruct(segments: Segment[], eps: number, repair: number) {
  if (
    !Number.isFinite(repair) ||
    repair < 0 ||
    !Number.isFinite(eps) ||
    eps < 0
  )
    throw new RangeError('Tolerância inválida')
  const contours: { id: number; rings: Ring[] }[] = []
  const repairs: Segment[] = [],
    gaps: { id: number; point: XZ }[] = []
  for (const id of new Set(segments.map((s) => s.id))) {
    let edges = split(
      segments.filter((s) => s.id === id),
      eps,
    )
    const degrees = new Map<XZ, number>()
    for (const { a, b } of edges)
      for (const p of [a, b]) degrees.set(p, (degrees.get(p) ?? 0) + 1)
    const ends = [...degrees.keys()].filter((p) => degrees.get(p) === 1)
    const candidates = (p: XZ) =>
      ends.filter((q) => q !== p && distance(p, q) <= repair)
    const bridges: Segment[] = []
    for (const a of ends) {
      const options = candidates(a),
        b = options[0]
      if (options.length !== 1 || candidates(b).length !== 1)
        gaps.push({ id, point: a })
      else if (ends.indexOf(a) < ends.indexOf(b)) bridges.push({ id, a, b })
    }
    if (bridges.length) {
      repairs.push(...bridges)
      edges = split([...edges, ...bridges], eps)
    }
    const { rings } = trace(
      edges.flatMap(({ a, b }) => [
        { a, b },
        { a: b, b: a },
      ]),
    )
    contours.push({ id, rings: rings.filter((r) => area(r) > eps * eps) })
  }
  return { contours, repairs, gaps }
}

export type Opening = {
  id: number
  host: number
  element?: number
  kind: string
}
type Contour = { id: number; rings: Ring[] }
export type Closure = Opening & { ring: Ring; duplicates: number[] }

function project(ring: Ring, axis: XZ) {
  const values = ring.map(([x, z]) => x * axis[0] + z * axis[1])
  return [Math.min(...values), Math.max(...values)]
}

// A wall can lack an end face where its two sides meet a second wall.
// Reuse the existing boundary only if it covers the entire missing segment.
export function wallSections(segments: Segment[], eps: number, repair: number) {
  const section = reconstruct(segments, eps, repair)
  if (!section.gaps.length) return section
  const caps: Segment[] = []
  for (const id of new Set(section.gaps.map((g) => g.id))) {
    const ends = section.gaps.filter((g) => g.id === id)
    if (ends.length !== 2) continue
    const [{ point: a }, { point: b }] = ends
    const len = distance(a, b)
    if (len <= eps) continue
    const axis = delta(b, a)
    const onLine = (p: XZ) => Math.abs(cross(delta(p, a), axis)) <= eps * len
    const along = (p: XZ) =>
      ((p[0] - a[0]) * axis[0] + (p[1] - a[1]) * axis[1]) / len
    const covers = (ring: Ring) => {
      const spans = edgesOf(ring)
        .filter((edge) => onLine(edge.a) && onLine(edge.b))
        .map((edge) => [along(edge.a), along(edge.b)].sort((x, y) => x - y))
        .sort((x, y) => x[0] - y[0])
      let end = 0
      for (const [left, right] of spans) {
        if (left > end + eps) break
        end = Math.max(end, right)
      }
      return end >= len - eps
    }
    if (section.contours.some((c) => c.id !== id && c.rings.some(covers)))
      caps.push({ id, a, b })
  }
  return caps.length
    ? reconstruct([...segments, ...caps], eps, repair)
    : section
}

// Farroupilha has straight walls. Restrict the virtual strip to the host
// thickness, since a void solid can extend metres beyond the actual wall.
export function resolveOpenings(
  openings: Opening[],
  walls: Contour[],
  voids: Contour[],
  eps: number,
) {
  const closures: Closure[] = [],
    uncertain: number[] = [],
    inactive: number[] = []
  // Prefer openings with an explicit fill, regardless of the IFC line order.
  const ordered = [...openings].sort(
    (a, b) => Number(!!b.element) - Number(!!a.element),
  )
  for (const opening of ordered) {
    const { id, host, kind } = opening
    const cut = voids.find((v) => v.id === id)?.rings
    if (!cut) {
      inactive.push(id)
      continue
    }
    const wall = walls.find((w) => w.id === host)?.rings ?? []
    const longest = wall
      .flatMap(edgesOf)
      .sort((p, q) => distance(q.a, q.b) - distance(p.a, p.b))[0]
    if (!longest || !cut.length) {
      uncertain.push(id)
      continue
    }
    const d = delta(longest.b, longest.a),
      len = Math.hypot(...d)
    const u: XZ = [d[0] / len, d[1] / len],
      v: XZ = [-u[1], u[0]]
    const [lo, hi] = project(wall.flat(), v),
      [start, end] = project(wall.flat(), u)
    const [left, right] = project(cut.flat(), u),
      [bottom, top] = project(cut.flat(), v)
    const tolerance = Math.max(eps, 1e-6)
    // Some exporters split a single rectangular void along the wall axis.
    // Accept only a complete tiling of its bounding rectangle.
    const voidArea = cut.reduce((sum, r) => sum + Math.abs(area(r)), 0)
    if (
      Math.abs(voidArea - (right - left) * (top - bottom)) >
        tolerance * (right - left + top - bottom) ||
      bottom > lo + tolerance ||
      top < hi - tolerance ||
      left < start - tolerance ||
      right > end + tolerance ||
      // Mitred wall ends away from the jambs need not be square.
      ![left, right].every((side) =>
        wall
          .flat()
          .some((p) => Math.abs(project([p], u)[0] - side) <= tolerance),
      ) ||
      cut.flatMap(edgesOf).some(({ a, b }) => {
        const edge = delta(a, b)
        return (
          Math.min(Math.abs(cross(edge, v)), Math.abs(cross(edge, u))) >
          tolerance
        )
      })
    ) {
      uncertain.push(id)
      continue
    }
    const point = (a: number, b: number): XZ => [
      u[0] * a + v[0] * b,
      u[1] * a + v[1] * b,
    ]
    const ring = [
      point(left, lo),
      point(right, lo),
      point(right, hi),
      point(left, hi),
    ]
    const same = closures.find(
      (c) =>
        c.host === host &&
        ring.every((p, i) => distance(p, c.ring[i]) <= tolerance),
    )
    if (same) same.duplicates.push(id)
    else if (kind === 'door' || kind === 'window')
      closures.push({ ...opening, ring, duplicates: [] })
    else uncertain.push(id)
  }
  return { closures, uncertain, inactive }
}

export type Polygon = import('./contract').Footprint

function beside({ a, b }: Edge, offset: number): XZ {
  const scale = offset / distance(a, b)
  return [
    (a[0] + b[0]) / 2 - (b[1] - a[1]) * scale,
    (a[1] + b[1]) / 2 + (b[0] - a[0]) * scale,
  ]
}

function sample(ring: Ring, offset: number) {
  const edge = edgesOf(ring).sort(
    (p, q) => distance(q.a, q.b) - distance(p.a, p.b),
  )[0]
  return beside(edge, offset)
}

// Classify both sides of each atomic edge. Interior triangle seams and
// shared wall edges disappear when the states on both sides are equal.
export function difference(domain: Ring[], solids: Ring[][], eps: number) {
  const edges = split([...domain, ...solids.flat()].flatMap(edgesOf), eps)
  const free = (p: XZ) =>
    domain.some((r) => contains(r, p)) &&
    !solids.some((group) =>
      group.reduce((inside, r) => inside !== contains(r, p), false),
    )
  const boundary: Edge[] = []
  const offset = Math.max(2 * eps, 1e-8)
  for (const edge of edges) {
    const left = free(beside(edge, offset)),
      right = free(beside(edge, -offset))
    if (left !== right) boundary.push(left ? edge : { a: edge.b, b: edge.a })
  }
  const { rings, broken } = trace(boundary)
  const polygons: Polygon[] = rings
    .filter((r) => area(r) > 0)
    .map((outer) => ({ outer, holes: [] }))
  polygons.sort((a, b) => area(a.outer) - area(b.outer))
  let errors = broken
  for (const hole of rings.filter((r) => area(r) < 0)) {
    const p = sample(hole, offset)
    const parent = polygons.find((poly) => contains(poly.outer, p))
    if (parent) parent.holes.push(hole)
    else errors++
  }
  return { polygons, errors }
}

export function regions(
  floor: Ring[],
  walls: Contour[],
  closures: Closure[],
  eps: number,
) {
  const solids = [
    ...walls.map((w) => w.rings),
    ...closures.map((c) => [c.ring]),
  ]
  const points = [...floor, ...solids.flat()].flat()
  if (!points.length) return { regions: [], errors: 1 }
  const [x, X] = project(points, [1, 0]),
    [z, Z] = project(points, [0, 1])
  const frame: Ring = [
    [x - 1, z - 1],
    [X + 1, z - 1],
    [X + 1, Z + 1],
    [x - 1, Z + 1],
  ]
  const outside = difference([frame], solids, eps)
  const exterior = outside.polygons.find((p) => p.outer.includes(frame[0]))
  const result = difference(floor, solids, eps)
  const errors = result.errors + outside.errors + Number(!exterior)
  const regions = result.polygons
    .map(({ outer, holes }) => {
      const p = sample(outer, Math.max(eps * 2, 1e-8))
      const external =
        exterior && !outside.errors
          ? !exterior.holes.some((h) => contains(h, p))
          : null
      const m2 = area(outer) + holes.reduce((s, h) => s + area(h), 0)
      return { outer, holes, m2, external }
    })
    .sort((a, b) => b.m2 - a.m2)
  return { regions, errors, exterior: outside.errors ? undefined : exterior }
}
