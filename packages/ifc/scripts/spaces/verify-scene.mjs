import { Matrix4, Vector3, Raycaster } from 'three'
import { section } from '../../src/spaces/section.ts'
import { inside } from '../../src/spaces/interior.ts'
import { area } from '../../src/spaces/planar.ts'
import { IFCRELFILLSELEMENT, IFCRELVOIDSELEMENT } from 'web-ifc'

function check(value, detail) {
  if (!value) throw Error(detail)
}
function snapshot(camera) {
  const position = camera.controls.getPosition(new Vector3())
  const target = camera.controls.getTarget(new Vector3())
  return {
    position,
    target,
    projection: camera.projection.current,
    zoom: camera.three.zoom,
  }
}

// Independent reference from the actual instances, after all scene transforms.
function sceneParts(model, ids) {
  const parts = []
  for (const f of model.items) {
    const mesh = f.mesh
    const {
      index,
      attributes: { position },
    } = mesh.geometry
    if (!index || !position) continue
    for (const id of f.ids) {
      if (!ids.has(id)) continue
      for (const instance of f.getInstancesIDs(id) ?? []) {
        const matrix = new Matrix4()
        mesh.getMatrixAt(instance, matrix)
        matrix.premultiply(mesh.matrixWorld)
        const points = []
        for (let i = 0; i < position.count; i++)
          points.push(
            new Vector3()
              .fromBufferAttribute(position, i)
              .applyMatrix4(matrix)
              .toArray(),
          )
        parts.push({ id, geometryId: instance, points, indices: index.array })
      }
    }
  }
  return parts
}
function distance([x, z], { a, b }) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const t = Math.max(
    0,
    Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)),
  )
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
}
async function verifyDoors(model, rooms) {
  const fills = Object.values(
    (await model.getAllPropertiesOfType(IFCRELFILLSELEMENT)) ?? {},
  )
  const voids = Object.values(
    (await model.getAllPropertiesOfType(IFCRELVOIDSELEMENT)) ?? {},
  )
  const pairs = []
  const seen = new Set()
  for (const r of rooms)
    for (const l of r.links) {
      if (seen.has(l.doorId)) continue
      seen.add(l.doorId)
      const fill = fills.find(
        (f) => f.RelatedBuildingElement.value === l.doorId,
      )
      const wall = voids.find(
        (v) =>
          v.RelatedOpeningElement.value === fill?.RelatingOpeningElement.value,
      )?.RelatingBuildingElement.value
      check(
        wall && r.elements.walls.includes(wall),
        'Parede da porta #' + l.doorId,
      )
      const adjacent = rooms.filter((item) =>
        item.elements.doors.includes(l.doorId),
      )
      if (l.kind === 'internal') {
        const other = adjacent.find((item) => item.id === l.to)
        check(
          adjacent.length === 2 &&
            other?.elements.walls.includes(wall) &&
            other.links.some(
              (back) => back.to === r.id && back.doorId === l.doorId,
            ),
          'Adjacência #' + l.doorId,
        )
      } else
        check(
          l.kind === 'external' && adjacent.length === 1,
          'Saída #' + l.doorId,
        )
      pairs.push([l.doorId, wall, l.to ?? 'exterior'])
    }
  check(pairs.length === 5, 'Contagem de portas')
  return pairs
}
export async function verifyScene(ctx, rooms, fixture, select, navigate) {
  const { world, model } = ctx
  model.updateMatrixWorld(true)
  check(rooms.length === fixture.regions.length, 'Número de ambientes')
  const walls = sceneParts(
    model,
    new Set(rooms.flatMap((r) => r.elements.walls)),
  )
  check(walls.length > 0, 'Paredes ausentes')
  const wallCut = section(walls, rooms[0].floorY + 1.2)
  // In the base model the lintels bridge the door and window openings at
  // 2.20 m. Validate virtual edges there instead of treating the gap as a wall.
  const lintels = section(walls, rooms[0].floorY + 2.2)
  const meshes = model.items.map((f) => f.mesh)
  let maxVertexError = 0,
    maxFloorError = 0,
    maxCameraError = 0,
    vertices = 0,
    lintelChecks = 0
  for (const r of rooms) {
    const ref = fixture.regions.find((item) => item.id === r.id)
    const f = r.footprints[0]
    const m2 =
      Math.abs(area(f.outer)) -
      f.holes.reduce((s, h) => s + Math.abs(area(h)), 0)
    check(Math.abs(m2 - ref.area.m2) < 1e-5, r.id + ' área ' + m2)
    check(f.outer.length === ref.footprints[0].outer.length, r.id + ' vértices')
    for (const [i, p] of f.outer.entries()) {
      const q = ref.footprints[0].outer[i]
      let d = Math.min(...wallCut.map((line) => distance(p, line)))
      if (d >= 0.001) {
        d = Math.min(...lintels.map((line) => distance(p, line)))
        lintelChecks++
      }
      maxVertexError = Math.max(maxVertexError, d)
      check(
        d < 0.001 && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.001,
        r.id + ' contorno ' + JSON.stringify({ p, q, d }),
      )
      vertices++
    }
    const view = r.views.find((v) => v.kind === 'interior')
    check(view, r.id + ' sem vista')
    const eye = new Vector3(...view.eye),
      target = new Vector3(...view.target)
    const ray = new Raycaster(eye, new Vector3(0, -1, 0))
    const floor = ray
      .intersectObjects(meshes, false)
      .find((hit) => Math.abs(hit.point.y - r.floorY) < 0.001)
    check(floor, r.id + ' sem piso sob a câmera')
    maxFloorError = Math.max(maxFloorError, Math.abs(floor.point.y - r.floorY))
    check(
      inside(f, [target.x, target.z]) && inside(f, [eye.x, eye.z]),
      r.id + ' vista fora do ambiente',
    )
    select(r)
    const initial = snapshot(world.camera)
    await navigate('frame')
    const framed = snapshot(world.camera)
    await navigate('enter')
    const current = snapshot(world.camera)
    const delta = Math.max(
      current.position.distanceTo(eye),
      current.target.distanceTo(target),
    )
    maxCameraError = Math.max(maxCameraError, delta)
    check(delta < 0.001, r.id + ' vista desviada ' + delta)
    await navigate('back')
    const back = snapshot(world.camera)
    check(
      back.position.distanceTo(framed.position) < 0.001 &&
        back.target.distanceTo(framed.target) < 0.001,
      r.id + ' retorno ao enquadramento',
    )
    await navigate('back')
    const end = snapshot(world.camera)
    check(
      end.position.distanceTo(initial.position) < 0.001 &&
        end.target.distanceTo(initial.target) < 0.001 &&
        end.projection === initial.projection &&
        Math.abs(end.zoom - initial.zoom) < 0.001,
      r.id + ' retorno ao modelo',
    )
  }
  select(rooms[0])
  return {
    areas: rooms.map((r) => r.area.m2),
    vertices,
    lintelChecks,
    maxVertexError,
    maxFloorError,
    maxCameraError,
    doors: await verifyDoors(model, rooms),
  }
}
