import * as IFC from 'web-ifc'
import { Matrix4, Box3, Vector3 } from 'three'
import type { Fixture } from './naming'
import { fixtureKind } from './fixtureDictionary'

// Filter by the object's description before asking web-ifc for any mesh.
export function readFixtures(
  api: IFC.IfcAPI,
  model: number,
  coordination: number[],
) {
  const fixtures: Fixture[] = []
  const garageDoors = new Set<number>()
  const doors = api.GetLineIDsWithType(model, IFC.IFCDOOR, true)
  for (let i = 0; i < doors.size(); i++) {
    const id = doors.get(i)
    const door = api.GetLine(model, id)
    if (
      /garagem|garage/i.test(
        [door?.Name?.value, door?.ObjectType?.value].join(' '),
      )
    )
      garageDoors.add(id)
  }
  const rebase = new Matrix4()
    .fromArray(coordination)
    .multiply(
      new Matrix4()
        .fromArray(Array.from(api.GetCoordinationMatrix(model)))
        .invert(),
    )
  const ids = new Set<number>()
  for (const type of [
    IFC.IFCFURNISHINGELEMENT,
    IFC.IFCFLOWTERMINAL,
    IFC.IFCBUILDINGELEMENTPROXY,
    IFC.IFCTRANSPORTELEMENT,
  ]) {
    const rows = api.GetLineIDsWithType(model, type, true)
    for (let i = 0; i < rows.size(); i++) ids.add(rows.get(i))
  }
  const point = new Vector3()
  for (const id of ids) {
    try {
      const row = api.GetLine(model, id)
      if (!row.Representation) continue
      const kind = fixtureKind(
        [row.Name?.value, row.ObjectType?.value].join(' '),
      )
      if (!kind) continue
      const box = new Box3()
      const mesh = api.GetFlatMesh(model, id)
      try {
        for (let i = 0; i < mesh.geometries.size(); i++) {
          const part = mesh.geometries.get(i)
          const transform = new Matrix4()
            .fromArray(part.flatTransformation)
            .premultiply(rebase)
          const geometry = api.GetGeometry(model, part.geometryExpressID)
          try {
            const vertices = api.GetVertexArray(
              geometry.GetVertexData(),
              geometry.GetVertexDataSize(),
            )
            for (let j = 0; j < vertices.length; j += 6)
              box.expandByPoint(
                point.fromArray(vertices, j).applyMatrix4(transform),
              )
          } finally {
            geometry.delete()
          }
        }
      } finally {
        ;(mesh.geometries as { delete?: () => void }).delete?.()
      }
      if (!box.isEmpty())
        fixtures.push({ kind, center: box.getCenter(point).toArray() })
    } catch {
      /* Invalid optional furniture must not discard a floor. */
    }
  }
  return { fixtures, garageDoors }
}
