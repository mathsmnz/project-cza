import type { SpaceRegion, SpaceResult, XYZ } from './contract'
import { inside } from './interior'
import { normalize, consensus, type Reference } from './references'
import {
  fixtureDictionary,
  type FixtureKind,
  type RoomUse,
} from './fixtureDictionary'
export { fixtureKind } from './fixtureDictionary'

export type Fixture = { kind: FixtureKind; center: XYZ }
type Suggestion = NonNullable<SpaceRegion['suggestion']>
type Scores = Record<RoomUse, number>

function score(kinds: Set<FixtureKind>): Scores {
  const scores: Scores = {
    bedroom: 0,
    bathroom: 0,
    garage: 0,
    living: 0,
    kitchen: 0,
    laundry: 0,
    office: 0,
  }
  for (const kind of kinds) {
    const { use, weight } = fixtureDictionary[kind]
    // Cap support from related objects. A TV and several sofas should never
    // turn a furnished bedroom into a living room.
    const cap = use === 'living' ? 6 : use === 'kitchen' ? 8 : 10
    scores[use] = Math.min(cap, scores[use] + weight)
  }
  return scores
}

const threshold = 4
const margin = 2

// Return undefined for conflicting primary uses, null for insufficient evidence.
function fromObjects(
  kinds: Set<FixtureKind>,
  s: Scores,
  room: SpaceRegion,
): string | null | undefined {
  const { bedroom, bathroom, garage, kitchen, living, laundry, office } = s
  const social = Math.max(kitchen, living)
  const contenders = [bedroom, bathroom, garage, social, office]
  // A laundry area can share the kitchen or garage.
  if (kitchen < threshold && garage < threshold) contenders.push(laundry)
  const [first, second] = contenders.sort((a, b) => b - a)
  if (first < threshold) return null
  if (second >= threshold && first - second < margin) return
  if (first === bedroom) {
    if (kinds.has('double') === kinds.has('single')) return 'Quarto'
    return kinds.has('double') ? 'Quarto de casal' : 'Quarto de solteiro'
  }
  if (first === bathroom) return 'Banheiro'
  if (first === garage)
    return laundry >= threshold ? 'Garagem e lavanderia' : 'Garagem'
  if (first === office) return 'Escritório'
  if (first === laundry) {
    if (living >= threshold) return
    // A washer in a large, otherwise unknown annex doesn't explain the entire room.
    return room.area && room.area.m2 < 9 ? 'Lavanderia' : null
  }
  if (kitchen >= threshold && living >= threshold)
    return laundry >= threshold
      ? 'Sala, cozinha e lavanderia'
      : 'Sala e cozinha'
  if (kitchen >= threshold)
    return laundry >= threshold ? 'Cozinha e lavanderia' : 'Cozinha'
  return kinds.has('sofa') ? 'Sala de estar' : 'Sala de jantar'
}

function choose(
  room: SpaceRegion,
  kinds: Set<FixtureKind>,
  refs: Reference[],
): Suggestion | undefined {
  const s = score(kinds)
  const name = fromObjects(kinds, s, room)
  if (name === undefined) return
  const match = consensus(room, refs)
  const objects: Suggestion | undefined = name
    ? { name, source: 'objects' }
    : undefined
  if (!match || match.name === name) return objects
  const label = normalize(match.name)
  // Never infer vehicle access from a similarly sized annex alone.
  if (/\b(garagem|garage)\b/.test(label) && !s.garage) return objects
  const service = /\b(lavanderia|servico|laundry)\b/.test(label)
  if (s.laundry && !service) return objects
  if (!name) return match
  const cachedKitchen = /\b(cozinha|kitchen)\b/.test(label)
  const cachedLiving = /\b(sala|estar|jantar|living|dining)\b/.test(label)
  const integrated =
    cachedKitchen &&
    cachedLiving &&
    [
      'Cozinha',
      'Cozinha e lavanderia',
      'Sala de estar',
      'Sala de jantar',
    ].includes(name)
  const specificBedroom =
    name === 'Quarto' &&
    /\b(quarto|dormitorio|bedroom|suite)\b/.test(label) &&
    !(kinds.has('double') && kinds.has('single'))
  // The reference can complete a compatible generic use, never replace a
  // more specific observation or add an unobserved laundry to a social room.
  if ((integrated && (!service || s.laundry)) || specificBedroom)
    return { name: match.name, source: 'objects', matches: match.matches }
  return objects
}

function distinguishRooms(rooms: SpaceRegion[]) {
  const groups = new Map<string, SpaceRegion[]>()
  const fixed = new Set<string>()
  for (const room of rooms) {
    if (!room.suggestion) {
      if (room.name) fixed.add(normalize(room.name))
      continue
    }
    const key = normalize(room.suggestion.name)
    const group = groups.get(key) ?? []
    group.push(room)
    groups.set(key, group)
  }
  const reserved = new Set([...fixed, ...groups.keys()])
  for (const [key, group] of groups) {
    if (group.length === 1 && !fixed.has(key)) continue
    let number = 1
    for (const room of group) {
      const hint = room.suggestion!
      const stem = hint.name.slice(0, 75).trimEnd()
      let label
      do {
        label = stem + ' ' + String(number++).padStart(2, '0')
      } while (reserved.has(normalize(label)))
      reserved.add(normalize(label))
      hint.name = label
    }
  }
}

export function suggestNames(
  floor: SpaceResult,
  { fixtures, garageDoors }: { fixtures: Fixture[]; garageDoors: Set<number> },
  refs: Reference[],
) {
  for (const room of floor.regions) {
    if (
      room.source === 'manual' ||
      (room.source === 'ifc' && room.name?.trim()) ||
      !room.footprints.length
    )
      continue
    const kinds = new Set<FixtureKind>()
    for (const {
      kind,
      center: [x, y, z],
    } of fixtures) {
      if (
        y >= room.floorY - 0.05 &&
        y < room.floorY + Math.min(room.heightM ?? 2.5, 2.5) &&
        room.footprints.some((p) => inside(p, [x, z]))
      )
        kinds.add(kind)
    }
    if (room.elements.doors.some((id) => garageDoors.has(id))) kinds.add('car')
    room.suggestion = choose(room, kinds, refs)
  }
  distinguishRooms(floor.regions)
  return floor
}
