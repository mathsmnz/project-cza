import { spaceVersion, type SpaceResult, type SpaceRegion } from './contract'

export interface SpaceFiles {
  model: string
  read: (filename: string) => Promise<Blob>
  list?: () => Promise<string[]>
  write?: (file: File) => Promise<unknown>
}

export interface Archive {
  version: number
  hash: string
  model: string
  coordination: number[]
  floors: SpaceResult[]
  names: Record<string, string>
}

export const nameKey = (room: SpaceRegion) =>
  JSON.stringify([room.storeyId, room.id])

export async function archiveKey(model: string, bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const hash = Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
  return {
    hash,
    filename:
      model.replace(/\.ifc$/i, '') +
      '.spaces-v' +
      spaceVersion +
      '-' +
      hash +
      '.json',
  }
}

const vector = (p: number[], length: number) =>
  Array.isArray(p) && p.length === length && p.every(Number.isFinite)
const ring = (p: number[][]) =>
  Array.isArray(p) && p.length >= 3 && p.every((v) => vector(v, 2))
const strings = (list: string[]) =>
  Array.isArray(list) && list.every((s) => typeof s === 'string')
const validRoom = (r: SpaceRegion, storeyId: string) =>
  r.storeyId === storeyId &&
  typeof r.id === 'string' &&
  !!r.id &&
  (r.name === undefined || typeof r.name === 'string') &&
  (r.suggestion === undefined ||
    (typeof r.suggestion.name === 'string' &&
      r.suggestion.name.length <= 80 &&
      ['objects', 'similar'].includes(r.suggestion.source) &&
      (r.suggestion.matches === undefined ||
        Number.isInteger(r.suggestion.matches)))) &&
  ['ifc', 'manual', 'inferred'].includes(r.source) &&
  Number.isFinite(r.floorY) &&
  [r.heightM, r.volumeM3].every((n) => n === undefined || Number.isFinite(n)) &&
  (r.area === undefined ||
    (Number.isFinite(r.area.m2) &&
      ['estimated', 'ifc'].includes(r.area.source))) &&
  strings(r.warnings) &&
  Array.isArray(r.footprints) &&
  r.footprints.every(
    (f) => ring(f.outer) && Array.isArray(f.holes) && f.holes.every(ring),
  ) &&
  [r.elements.walls, r.elements.doors, r.elements.windows].every(
    (ids) => Array.isArray(ids) && ids.every(Number.isInteger),
  ) &&
  Array.isArray(r.views) &&
  r.views.every((v) => vector(v.eye, 3) && vector(v.target, 3)) &&
  Array.isArray(r.links) &&
  r.links.every(
    (l) =>
      Number.isInteger(l.doorId) &&
      ['internal', 'external', 'unknown'].includes(l.kind),
  )

// Both viewers use the same axes, but filtering entities may change which
// vertex web-ifc chooses as origin. Rebase translations only, never guess axes.
export function parseArchive(
  text: string,
  hash: string,
  model: string,
  coordination: number[],
) {
  try {
    const data: Archive = JSON.parse(text)
    if (
      data.version !== spaceVersion ||
      data.hash !== hash ||
      data.model !== model ||
      !vector(data.coordination, 16) ||
      !vector(coordination, 16) ||
      coordination.some(
        (n, i) => (i < 12 || i === 15) && n !== data.coordination[i],
      ) ||
      !Array.isArray(data.floors) ||
      !data.floors.length ||
      !data.names ||
      Array.isArray(data.names) ||
      typeof data.names !== 'object' ||
      Object.values(data.names).some(
        (n) => typeof n !== 'string' || n.length > 80,
      )
    )
      return
    const seen = new Set<string>()
    const dx = coordination[12]! - data.coordination[12]!
    const dy = coordination[13]! - data.coordination[13]!
    const dz = coordination[14]! - data.coordination[14]!
    for (const floor of data.floors) {
      if (
        floor.version !== spaceVersion ||
        floor.model !== model ||
        typeof floor.storeyId !== 'string' ||
        seen.has(floor.storeyId) ||
        !['empty', 'partial', 'success'].includes(floor.status) ||
        !strings(floor.warnings) ||
        !Array.isArray(floor.regions) ||
        (floor.status === 'empty' && floor.regions.length) ||
        (floor.status === 'success' && !floor.regions.length)
      )
        return
      seen.add(floor.storeyId)
      const ids = new Set<string>()
      for (const room of floor.regions) {
        if (!validRoom(room, floor.storeyId) || ids.has(room.id)) return
        ids.add(room.id)
        room.floorY += dy
        for (const f of room.footprints)
          for (const points of [f.outer, ...f.holes])
            for (const p of points) {
              p[0] += dx
              p[1] += dz
            }
        for (const view of room.views)
          for (const p of [view.eye, view.target]) {
            p[0] += dx
            p[1] += dy
            p[2] += dz
          }
      }
    }
    return { ...data, coordination }
  } catch {
    return
  }
}

export async function readArchive(
  files: SpaceFiles,
  key: Awaited<ReturnType<typeof archiveKey>>,
  coordination: number[],
) {
  let blob: Blob
  try {
    blob = await files.read(key.filename)
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404)
      return
    throw error
  }
  return parseArchive(await blob.text(), key.hash, files.model, coordination)
}
