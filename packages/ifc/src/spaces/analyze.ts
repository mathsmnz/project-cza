import { section, type Part, type XZ } from './section'
import {
  area,
  contains,
  difference,
  reconstruct,
  wallSections,
  regions,
  resolveOpenings,
  type Polygon,
  type Opening,
} from './planar'
import { spaceVersion, type SpaceRegion, type SpaceResult } from './contract'
import type { DeclaredSpace } from './declared'
import type { Level } from './read'
import { interiorView, surfaces } from './interior'
import { doorGraph } from './doors'
import { flatVolume } from './volume'

export interface FloorInput {
  model: string
  storeyId: string
  level: Level
  parts: Part[]
  openings: Opening[]
  declared: DeclaredSpace[]
  height?: number
  epsilon?: number
  repair?: number
}
function measure(p: Polygon) {
  return (
    Math.abs(area(p.outer)) - p.holes.reduce((s, h) => s + Math.abs(area(h)), 0)
  )
}

// Section rings have positive winding. Nest by parity, not by winding.
function footprints(rings: XZ[][]) {
  const ordered = [...rings].sort((a, b) => area(b) - area(a))
  const result: Polygon[] = []
  for (const ring of ordered) {
    const parents = ordered.filter(
      (r) => area(r) > area(ring) && contains(r, ring[0]),
    )
    if (parents.length % 2 === 0) result.push({ outer: ring, holes: [] })
    else result.find((p) => p.outer === parents.at(-1))?.holes.push(ring)
  }
  return result
}

function readDeclared(input: FloorInput, eps: number) {
  const { parts, declared, level, storeyId } = input
  const found: SpaceRegion[] = []
  for (const s of declared) {
    if (s.external || (s.storey !== undefined && String(s.storey) !== storeyId))
      continue
    const geometry = parts.filter((p) => p.kind === 'space' && p.id === s.id)
    let min = Infinity,
      max = -Infinity
    for (const p of geometry)
      for (const [, y] of p.points) {
        min = Math.min(min, y)
        max = Math.max(max, y)
      }
    if (
      s.storey === undefined &&
      (!Number.isFinite(min) || Math.abs(min - level.y) > 0.1)
    )
      continue
    const warnings = [...s.warnings]
    const cut = Number.isFinite(min)
      ? section(
          geometry,
          min + Math.min(input.height ?? 1.2, (max - min) / 2),
          eps,
        )
      : []
    const { contours, gaps } = reconstruct(cut, eps, 0)
    const shapes = gaps.length
      ? []
      : footprints(contours.flatMap((c) => c.rings))
    if (!shapes.length) warnings.push('IfcSpace sem contorno utilizável')
    const ids = (prefix: string) => [
      ...new Set(
        s.boundaries.flatMap((b) =>
          b.element && b.kind?.toUpperCase().startsWith(prefix)
            ? [b.element]
            : [],
        ),
      ),
    ]
    const m2 = shapes.reduce((sum, p) => sum + measure(p), 0)
    found.push({
      id: 'ifc:' + s.id,
      storeyId,
      name: s.name,
      source: 'ifc',
      floorY: Number.isFinite(min) ? min : level.y,
      footprints: shapes,
      area:
        s.netArea !== undefined
          ? { m2: s.netArea, source: 'ifc' }
          : m2 > 0
            ? { m2, source: 'estimated' }
            : undefined,
      elements: {
        walls: ids('IFCWALL'),
        doors: ids('IFCDOOR'),
        windows: ids('IFCWINDOW'),
      },
      links: [],
      views: [],
      warnings,
    })
  }
  return found
}

function floorTriangles(parts: Part[], level: Level) {
  const triangles: XZ[][] = []
  for (const { id, indices, points } of parts) {
    if (!level.slabs.includes(id)) continue
    for (let i = 0; i < indices.length; i += 3) {
      const tri = indices.slice(i, i + 3).map((j) => points[j])
      if (tri.every((p) => Math.abs(p[1] - level.y) < 0.001))
        triangles.push(tri.map(([x, , z]) => [x, z]))
    }
  }
  return triangles
}

// Only shared edge length counts. A corner touching the adjacent room does
// not make a window or door part of that room.
function borders(p: Polygon, ring: XZ[], eps: number) {
  const tolerance = Math.max(eps, 1e-7)
  for (const edge of [p.outer, ...p.holes])
    for (let i = 0; i < edge.length; i++) {
      const [x, z] = edge[i],
        b = edge[(i + 1) % edge.length]
      const dx = b[0] - x,
        dz = b[1] - z,
        len = Math.hypot(dx, dz)
      if (len <= tolerance) continue
      const onLine = ([u, v]: XZ) =>
        Math.abs((u - x) * dz - (v - z) * dx) <= tolerance * len
      const axis = ([u, v]: XZ) => ((u - x) * dx + (v - z) * dz) / len
      for (let j = 0; j < ring.length; j++) {
        const a = ring[j],
          b = ring[(j + 1) % ring.length]
        if (!onLine(a) || !onLine(b)) continue
        const left = Math.max(0, Math.min(axis(a), axis(b)))
        const right = Math.min(len, Math.max(axis(a), axis(b)))
        if (right - left > tolerance) return true
      }
    }
  return false
}

export function analyzeFloor(input: FloorInput): SpaceResult {
  const {
    model,
    storeyId,
    level,
    parts,
    height = 1.2,
    epsilon = 1e-6,
    repair = 0,
  } = input
  if (!(height > 0 && Number.isFinite(height) && Number.isFinite(level.y)))
    throw new RangeError('Altura inválida')
  const warnings: string[] = []
  const declared = readDeclared(input, epsilon)
  const result = [...declared]
  const outside: Polygon[] = []
  const triangles = floorTriangles(parts, level)
  const cut = (kinds: string[]) =>
    section(
      parts.filter((p) => kinds.includes(p.kind)),
      level.y + height,
      epsilon,
    )
  const walls = wallSections(cut(['wall', 'column']), epsilon, repair)
  const voids = reconstruct(cut(['opening']), epsilon, 0)
  const mapping = resolveOpenings(
    input.openings,
    walls.contours,
    voids.contours,
    epsilon,
  )
  if (walls.gaps.length || voids.gaps.length)
    warnings.push('Seção com extremos abertos')
  if (walls.repairs.length) warnings.push('Contornos com reparo virtual')
  if (mapping.uncertain.length)
    warnings.push('Vãos incertos #' + mapping.uncertain.join(', #'))
  const known = declared.flatMap((r) =>
    r.footprints.map((f) => [f.outer, ...f.holes]),
  )
  const wallIds = new Set(
    parts.filter((p) => p.kind === 'wall').map((p) => p.id),
  )
  if (triangles.length && walls.contours.length) {
    const free = regions(triangles, walls.contours, mapping.closures, epsilon)
    if (free.exterior) outside.push(free.exterior)
    if (free.errors) warnings.push('Falha na reconstrução do domínio livre')
    for (const region of free.regions) {
      if (region.external !== false) continue
      // Subtract declarations, including virtual subdivisions of open rooms.
      const rest = known.length
        ? difference(
            [region.outer],
            [...region.holes.map((r) => [r]), ...known],
            epsilon,
          )
        : { errors: 0, polygons: [region] }
      if (rest.errors) {
        warnings.push('Sobreposição ambígua com IfcSpace')
        continue
      }
      for (const { outer, holes } of rest.polygons) {
        const m2 = measure({ outer, holes })
        if (m2 <= epsilon * epsilon) continue
        const adjacent = mapping.closures.filter((c) =>
          borders({ outer, holes }, c.ring, epsilon),
        )
        const wallRefs = walls.contours.filter(
          (c) =>
            wallIds.has(c.id) &&
            c.rings.some((r) => borders({ outer, holes }, r, epsilon)),
        )
        const refs = (kind: string) =>
          adjacent.flatMap((c) =>
            c.kind === kind && c.element ? [c.element] : [],
          )
        const elements = {
          walls: [
            ...new Set([
              ...wallRefs.map((c) => c.id),
              ...adjacent.map((c) => c.host),
            ]),
          ],
          doors: refs('door'),
          windows: refs('window'),
        }
        // With no footprint, exclude possible matches unless the declared
        // wall references distinguish this room from the missing one.
        if (
          declared.some(
            (s) =>
              !s.footprints.length &&
              (!s.elements.walls.length ||
                !elements.walls.length ||
                s.elements.walls.every((id) => elements.walls.includes(id))),
          )
        ) {
          warnings.push(
            'Região pendente de identificação por falta de contorno IFC',
          )
          continue
        }
        const n = result.length - declared.length + 1
        result.push({
          id: 'inferred:' + storeyId + ':' + n,
          storeyId,
          name: 'Ambiente ' + String(n).padStart(2, '0'),
          source: 'inferred',
          floorY: level.y,
          footprints: [{ outer, holes }],
          area: { m2, source: 'estimated' },
          elements,
          links: [],
          views: [],
          warnings: m2 < 0.25 ? ['Área pequena · revisar'] : [],
        })
      }
    }
  }
  const { entries, rejected } = doorGraph(
    result,
    outside,
    mapping.closures,
    parts,
    level.y,
  )
  warnings.push(...rejected)
  const faces = surfaces(parts)
  for (const room of result) {
    const view = interiorView(room, parts, faces, entries.get(room.id) ?? [])
    if (view) room.views.push(view)
    const dimensions = flatVolume(room, faces)
    if (dimensions) Object.assign(room, dimensions)
  }
  const partial =
    warnings.length > 0 || result.some((r) => r.warnings.length > 0)
  return {
    model,
    storeyId,
    version: spaceVersion,
    regions: result,
    status: partial ? 'partial' : result.length ? 'success' : 'empty',
    warnings: [...new Set(warnings)],
  }
}
