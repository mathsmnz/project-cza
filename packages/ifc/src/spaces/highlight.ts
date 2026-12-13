import {
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Path,
  Shape,
  ShapeGeometry,
  Vector2,
} from 'three'
import type { Footprint, XZ } from './contract'

const ring = (points: XZ[]) => points.map(([x, z]) => new Vector2(x, -z))

export function floorHighlight(footprints: Footprint[], floorY: number) {
  const shapes = footprints.map(({ outer, holes }) => {
    const shape = new Shape(ring(outer))
    shape.holes = holes.map((points) => new Path(ring(points)))
    return shape
  })
  const mesh = new Mesh(
    new ShapeGeometry(shapes),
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
  mesh.position.y = floorY + 0.012
  mesh.raycast = () => {}
  return mesh
}
