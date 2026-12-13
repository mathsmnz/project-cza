import { inside } from './interior'
import type { Closure, Polygon } from './planar'
import type { SpaceRegion } from './contract'
import { section, type Part, type XZ } from './section'

export function doorGraph(
  rooms: SpaceRegion[],
  outside: Polygon[],
  closures: Closure[],
  parts: Part[],
  floorY: number,
) {
  const entries = new Map<string, XZ[]>()
  const rejected: string[] = []
  const structure = parts.filter(
    (p) => p.kind === 'wall' || p.kind === 'column',
  )
  const barriers = [0.15, 1.55].flatMap((h) => section(structure, floorY + h))
  const done = new Set<number>()
  for (const {
    kind,
    element: doorId,
    ring: [a, b, c],
    id,
  } of closures) {
    if (kind !== 'door' || !doorId || done.has(doorId)) continue
    done.add(doorId)
    const center: XZ = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]
    const width = Math.hypot(b[0] - a[0], b[1] - a[1]),
      depth = Math.hypot(c[0] - b[0], c[1] - b[1])
    const normal: XZ = [(c[0] - b[0]) / depth, (c[1] - b[1]) / depth]
    const along = ([x, z]: XZ) =>
      normal[1] * (x - center[0]) - normal[0] * (z - center[1])
    const across = ([x, z]: XZ) =>
      normal[0] * (x - center[0]) + normal[1] * (z - center[1])
    const point = (offset: number, lateral = 0): XZ => [
      center[0] + offset * normal[0] + lateral * normal[1],
      center[1] + offset * normal[1] - lateral * normal[0],
    ]
    const side = (sign: number) => {
      const samples = [-0.22, 0, 0.22].map((t) =>
        point(sign * (depth / 2 + 0.06), t * width),
      )
      const matches = rooms.filter(
        (r) =>
          Math.abs(r.floorY - floorY) < 0.1 &&
          samples.some((p) => r.footprints.some((f) => inside(f, p))),
      )
      const room =
        matches.length === 1 &&
        samples.every((p) => matches[0].footprints.some((f) => inside(f, p)))
          ? matches[0]
          : undefined
      const external =
        !matches.length &&
        samples.every((p) => outside.some((f) => inside(f, p)))
      return {
        matches,
        room,
        external,
        entry: point(sign * (depth / 2 + 0.65)),
      }
    }
    const sides = [side(-1), side(1)]
    const opening = parts.filter((p) => p.id === id && p.kind === 'opening')
    const through = [0.15, 1.55].every(
      (h) => section(opening, floorY + h).length > 0,
    )
    const blocked = barriers.some((line) => {
      const l = along(line.a),
        r = along(line.b)
      if (l * r > 0) return false
      if (l === r)
        return (
          Math.min(across(line.a), across(line.b)) <= depth / 2 + 0.06 &&
          Math.max(across(line.a), across(line.b)) >= -depth / 2 - 0.06
        )
      return (
        Math.abs((r * across(line.a) - l * across(line.b)) / (r - l)) <=
        depth / 2 + 0.06
      )
    })
    const [first, second] = sides
    const internal = first.room && second.room && first.room !== second.room
    const external =
      (first.room && second.external) || (second.room && first.external)
    if (!through || blocked || (!internal && !external)) {
      const reason = !through
        ? 'altura do vão insuficiente'
        : blocked
          ? 'passagem obstruída'
          : 'lados ambíguos ou sem piso'
      rejected.push('Porta #' + doorId + ' · ' + reason)
      for (const room of new Set([
        ...first.matches,
        ...second.matches,
        ...rooms.filter((r) => r.elements.doors.includes(doorId)),
      ]))
        room.links.push({ doorId, kind: 'unknown' })
      continue
    }
    for (const [i, { room, entry }] of sides.entries()) {
      if (!room) continue
      const other = sides[1 - i].room
      if (!room.elements.doors.includes(doorId))
        room.elements.doors.push(doorId)
      room.links.push(
        other
          ? { doorId, to: other.id, kind: 'internal' }
          : { doorId, kind: 'external' },
      )
      const pts = entries.get(room.id) ?? []
      pts.push(entry)
      entries.set(room.id, pts)
    }
  }
  for (const r of rooms)
    for (const doorId of r.elements.doors) {
      if (r.links.some((l) => l.doorId === doorId)) continue
      r.links.push({ doorId, kind: 'unknown' })
      rejected.push(
        'Porta #' + doorId + ' · sem passagem confirmada em ' + r.id,
      )
    }
  return { entries, rejected }
}
