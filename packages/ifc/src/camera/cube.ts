import { Vector3 } from 'three'

const labels = [['Esquerda', 'Direita'], ['Baixo', 'Cima'], ['Trás', 'Frente']]

// Truncate each edge of a unit cube. The same polygons are used for drawing
// and hit testing, including the triangles where three bevels meet.
export function cubeRegions() {
  const regions = []
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    const signs = [x, y, z]
    const axes = [0, 1, 2].filter(i => signs[i])
    if (!axes.length) continue
    const name = axes.map(i => labels[i][signs[i] > 0 ? 1 : 0]).join(' · ')
    const normal = new Vector3(x, y, z).normalize()
    const up = Math.abs(normal.y) === 1 ? new Vector3(0, 0, -y) : new Vector3(0, 1, 0)
    const right = up.clone().cross(normal).normalize()
    up.crossVectors(normal, right)
    const vertices: Vector3[] = []
    for (const tip of axes) {
      let points = [new Vector3(x, y, z).multiplyScalar(0.66).setComponent(tip, signs[tip])]
      for (let i = 0; i < 3; i++) {
        if (!signs[i]) points = points.flatMap(p => [-0.66, 0.66].map(v => p.clone().setComponent(i, v)))
      }
      vertices.push(...points)
    }
    const angle = (p: Vector3) => Math.atan2(p.dot(up), p.dot(right))
    vertices.sort((a, b) => angle(a) - angle(b))
    regions.push({ normal, name, vertices, right, up, face: axes.length === 1 })
  }
  return regions
}

export function viewAngles(direction: Vector3, current: number) {
  const target = Math.abs(direction.y) === 1 ? 0 : Math.atan2(direction.x, direction.z)
  const delta = target - current
  // CameraControls accumulates turns. Take the shortest path even after orbiting.
  const azimuth = current + Math.atan2(Math.sin(delta), Math.cos(delta))
  const polar = Math.max(0.0001, Math.min(Math.PI - 0.0001, Math.acos(direction.y)))
  return { azimuth, polar }
}
