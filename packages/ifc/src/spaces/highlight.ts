import {
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Path,
  Shape,
  ShapeGeometry,
  Vector2,
} from 'three'
import type { Footprint, SpaceRegion, XZ } from './contract'
import { roomCutHeight } from './context'

const floorOffset = 0.012
const ring = (points: XZ[]) => points.map(([x, z]) => new Vector2(x, -z))

function roomShapes(footprints: Footprint[]) {
  return footprints.map(({ outer, holes }) => {
    const shape = new Shape(ring(outer))
    shape.holes = holes.map((points) => new Path(ring(points)))
    return shape
  })
}

export function floorHighlight(footprints: Footprint[], floorY: number) {
  const mesh = new Mesh(
    new ShapeGeometry(roomShapes(footprints)),
    new MeshBasicMaterial({
      color: 0x0aa38c,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = floorY + floorOffset
  mesh.raycast = () => {}
  return mesh
}

/** The selection is a scene overlay, independent of IFC visibility and picking. */
export function roomHighlight(room: SpaceRegion, xray: boolean) {
  const floor = floorHighlight(room.footprints, room.floorY)
  floor.name = 'ifc-room-highlight'
  floor.userData.roomId = room.id
  const layers: (
    | typeof floor
    | Mesh<ExtrudeGeometry, MeshBasicMaterial>
    | LineSegments<EdgesGeometry, LineBasicMaterial>
  )[] = [floor]
  if (xray) {
    const geometry = new ExtrudeGeometry(floor.geometry.parameters.shapes, {
      depth: Math.max(0.01, roomCutHeight(room) - floorOffset),
      bevelEnabled: false,
    })
    const volume = new Mesh(
      geometry,
      new MeshBasicMaterial({
        color: 0x00d4b3,
        side: DoubleSide,
        transparent: true,
        opacity: 0.13,
        toneMapped: false,
      }),
    )
    const edges = new LineSegments(
      new EdgesGeometry(geometry),
      new LineBasicMaterial({
        color: 0x008577,
        transparent: true,
        toneMapped: false,
      }),
    )
    floor.add(volume, edges)
    layers.push(volume, edges)
    layers.forEach((layer, i) => {
      layer.material.depthTest = false
      layer.material.depthWrite = false
      layer.renderOrder = 100 + i
      layer.raycast = () => {}
    })
  }
  return {
    floor,
    dispose() {
      floor.removeFromParent()
      for (const layer of layers) {
        layer.geometry.dispose()
        layer.material.dispose()
      }
    },
  }
}
