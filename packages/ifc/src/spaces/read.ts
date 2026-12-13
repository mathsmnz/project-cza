import * as IFC from 'web-ifc'
import { Matrix4, Vector3 } from 'three'
import type { Part, Point } from './section'
import type { Opening } from './planar'

export interface Level {
  y: number
  slabs: number[]
  doors: number[]
  doorStoreys?: number[]
}
export function levelForStorey(
  levels: Level[],
  storeyId: string,
  multiple: boolean,
) {
  if (!multiple) return levels[0]
  const matches = levels.filter((l) =>
    l.doorStoreys?.some((id) => String(id) === storeyId),
  )
  if (matches.length > 1 || !levels.some((l) => l.doorStoreys?.length))
    throw Error('Informe a elevação local do piso')
  return matches[0]
}
const categories = {
  wall: [IFC.IFCWALL, IFC.IFCWALLSTANDARDCASE],
  column: [IFC.IFCCOLUMN],
  slab: [IFC.IFCSLAB],
  door: [IFC.IFCDOOR],
  window: [IFC.IFCWINDOW],
  opening: [IFC.IFCOPENINGELEMENT],
  roof: [IFC.IFCROOF],
}

export function readGeometry(
  api: IFC.IfcAPI,
  model: number,
  viewerMatrix?: number[],
) {
  const ids = (type: number) => {
    const list = api.GetLineIDsWithType(model, type)
    return Array.from({ length: list.size() }, (_, i) => list.get(i))
  }
  const line = (id: number) => api.GetLine(model, id)
  const unit = ids(IFC.IFCSIUNIT)
    .map(line)
    .find((u) => u.UnitType.value === 'LENGTHUNIT')
  if (unit?.Name.value !== 'METRE' || unit.Prefix)
    throw Error('Este laboratório requer IFC em metros')
  const storeys = ids(IFC.IFCBUILDINGSTOREY)
    .map(line)
    .map((s) => ({
      id: s.expressID,
      name: s.Name?.value,
      elevation: s.Elevation?.value,
    }))
  const parts: Part[] = []
  const counts: Record<string, number> = {}
  for (const [category, types] of Object.entries({
    ...categories,
    space: [IFC.IFCSPACE],
  })) {
    // Aggregate roofs without their own body are already covered by their slabs.
    const elements = types
      .flatMap(ids)
      .filter((id) => category !== 'roof' || line(id).Representation)
    if (!['space', 'roof'].includes(category) || elements.length)
      counts[category] = elements.length
    for (const id of elements) {
      const kind =
        category === 'slab' && line(id).PredefinedType?.value === 'ROOF'
          ? 'roof'
          : category
      if (kind === 'space' && !line(id).Representation) continue
      const mesh = api.GetFlatMesh(model, id)
      try {
        for (let i = 0; i < mesh.geometries.size(); i++) {
          const placed = mesh.geometries.get(i)
          const matrix = new Matrix4().fromArray(placed.flatTransformation)
          const geometryId = placed.geometryExpressID
          const g = api.GetGeometry(model, geometryId)
          try {
            const raw = api.GetVertexArray(
              g.GetVertexData(),
              g.GetVertexDataSize(),
            )
            const points: Point[] = []
            // web-ifc interleaves xyz and normals. The placement already includes coordination.
            for (let k = 0; k < raw.length; k += 6)
              points.push(
                new Vector3()
                  .fromArray(raw, k)
                  .applyMatrix4(matrix)
                  .toArray() as Point,
              )
            const indices = Array.from(
              api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize()),
            )
            parts.push({ id, kind, geometryId, points, indices })
          } finally {
            g.delete()
          }
        }
      } finally {
        ;(mesh.geometries as { delete?: () => void }).delete?.()
      }
    }
  }
  const fills = ids(IFC.IFCRELFILLSELEMENT).map(line)
  const openings: Opening[] = ids(IFC.IFCRELVOIDSELEMENT)
    .map(line)
    .map((rel) => {
      const id = rel.RelatedOpeningElement.value
      const fill = fills.find((f) => f.RelatingOpeningElement.value === id)
      const element = fill?.RelatedBuildingElement.value
      return {
        id,
        host: rel.RelatingBuildingElement.value,
        element,
        kind: parts.find((p) => p.id === element)?.kind ?? 'unknown',
      }
    })
  // The first mesh can differ between the scene and the independent parser.
  const coordination = Array.from(api.GetCoordinationMatrix(model))
  if (viewerMatrix) {
    if (viewerMatrix.length !== 16 || !viewerMatrix.every(Number.isFinite))
      throw Error('Matriz de coordenação inválida')
    const transform = new Matrix4()
      .fromArray(viewerMatrix)
      .multiply(new Matrix4().fromArray(coordination).invert())
    const point = new Vector3()
    for (const part of parts)
      for (const p of part.points)
        point.fromArray(p).applyMatrix4(transform).toArray(p)
  }
  const levels: Level[] = []
  const doors = parts.filter((p) => p.kind === 'door')
  const doorIds = new Set(doors.map((d) => d.id))
  const parents = new Map<number, number>()
  for (const id of ids(IFC.IFCRELCONTAINEDINSPATIALSTRUCTURE)) {
    const rel = line(id)
    const parent = rel.RelatingStructure?.value
    if (!storeys.some((s) => s.id === parent)) continue
    for (const ref of rel.RelatedElements ?? [])
      if (doorIds.has(ref.value)) parents.set(ref.value, parent)
  }
  const near = (a: number, b: number) => Math.abs(a - b) < 0.001
  for (const slab of parts.filter((p) => p.kind === 'slab')) {
    const y = Math.max(...slab.points.map((p) => p[1]))
    let level = levels.find((l) => near(l.y, y))
    if (!level) {
      const matching = doors.filter((d) =>
        near(Math.min(...d.points.map((p) => p[1])), y),
      )
      level = {
        y: Math.round(y * 1e6) / 1e6,
        slabs: [],
        doors: [...new Set(matching.map((d) => d.id))],
        doorStoreys: [
          ...new Set(
            matching.flatMap((d) =>
              parents.has(d.id) ? [parents.get(d.id)!] : [],
            ),
          ),
        ],
      }
      levels.push(level)
    }
    if (!level.slabs.includes(slab.id)) level.slabs.push(slab.id)
  }
  levels.sort((a, b) => b.doors.length - a.doors.length || a.y - b.y)
  return {
    storeys,
    openings,
    levels,
    counts,
    roofs: parts.filter((p) => p.kind === 'roof').map((p) => p.id),
    coordination: viewerMatrix ?? coordination,
    parts,
  }
}
