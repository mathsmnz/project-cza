import { nameKey, readArchive, type Archive, type SpaceFiles } from './archive'
import { spaceVersion, type SpaceRegion } from './contract'

type Shape = {
  x: number
  y: number
  z: number
  width: number
  depth: number
  area: number
}
export type Reference = Shape & { hash: string; name: string }
export const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')

function shape(room: SpaceRegion): Shape | undefined {
  if (!room.footprints.length || !room.area || room.area.m2 <= 0) return
  let left = Infinity,
    right = -Infinity,
    back = Infinity,
    front = -Infinity
  for (const polygon of room.footprints)
    for (const [x, z] of polygon.outer) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      back = Math.min(back, z)
      front = Math.max(front, z)
    }
  if (right <= left || front <= back) return
  return {
    x: (left + right) / 2,
    z: (back + front) / 2,
    y: room.floorY,
    width: right - left,
    depth: front - back,
    area: room.area.m2,
  }
}

// Use only authored names. An automatic suggestion must not confirm itself in another model.
export function namedReferences(archive: Archive): Reference[] {
  const refs: Reference[] = []
  for (const floor of archive.floors)
    for (const room of floor.regions) {
      const name = (
        archive.names[nameKey(room)] ||
        (room.source === 'ifc' ? room.name : '') ||
        ''
      ).trim()
      if (
        !name ||
        name.length > 80 ||
        /^(ambiente|room|space|espaco)?\s*#?\d*$/i.test(normalize(name))
      )
        continue
      const box = shape(room)
      if (box) refs.push({ ...box, name, hash: archive.hash })
    }
  return refs
}

export async function projectReferences(
  files: SpaceFiles,
  hash: string,
  matrix: number[],
  signal: AbortSignal,
) {
  const names = await files.list?.()
  if (!Array.isArray(names)) return []
  const seen = new Set([hash])
  const refs: Reference[] = []
  const candidates = []
  for (const filename of names) {
    const match = /^([^/\\]+)\.spaces-v(\d+)-([a-f0-9]{64})\.json$/.exec(
      filename,
    )
    if (!match || Number(match[2]) !== spaceVersion || seen.has(match[3]!))
      continue
    seen.add(match[3]!)
    candidates.push({ model: match[1] + '.ifc', hash: match[3]!, filename })
    if (candidates.length === 32) break
  }
  for (let i = 0; i < candidates.length; i += 4) {
    signal.throwIfAborted()
    await Promise.all(
      candidates.slice(i, i + 4).map(async (key) => {
        try {
          const archive = await readArchive(
            { ...files, model: key.model },
            key,
            matrix,
          )
          if (archive) refs.push(...namedReferences(archive))
        } catch {
          /* A missing or unreadable sibling does not block import. */
        }
      }),
    )
  }
  return refs
}

export function consensus(room: SpaceRegion, refs: Reference[]) {
  const target = shape(room)
  if (!target) return
  const near = (a: number, b: number, tolerance: number) =>
    Math.abs(a - b) <= Math.max(a, b) * tolerance
  const matches = refs.filter(
    (r) =>
      Math.abs(target.y - r.y) <= 0.2 &&
      Math.hypot(target.x - r.x, target.z - r.z) <= 0.4 &&
      near(target.area, r.area, 0.1) &&
      near(target.width, r.width, 0.15) &&
      near(target.depth, r.depth, 0.15),
  )
  const first = matches[0]
  if (
    !first ||
    matches.some((r) => normalize(r.name) !== normalize(first.name))
  )
    return
  const count = new Set(matches.map((m) => m.hash)).size
  if (
    count === 1 &&
    (Math.hypot(target.x - first.x, target.z - first.z) > 0.08 ||
      !near(target.area, first.area, 0.02) ||
      !near(target.width, first.width, 0.02) ||
      !near(target.depth, first.depth, 0.02))
  )
    return
  return { source: 'similar' as const, name: first.name, matches: count }
}
