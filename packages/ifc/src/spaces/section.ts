import type { XYZ as Point, XZ } from './contract'
export type { Point, XZ }
export interface Part {
  id: number
  kind: string
  geometryId: number
  points: Point[]
  indices: number[]
}

export function section(parts: Part[], y: number, epsilon = 1e-6) {
  if (!Number.isFinite(y) || !Number.isFinite(epsilon) || epsilon < 0)
    throw new RangeError('Plano ou tolerância inválida')
  const segments: {
    id: number
    geometryId: number
    triangle: number
    a: XZ
    b: XZ
  }[] = []
  for (const { id, geometryId, points, indices } of parts) {
    for (let i = 0; i < indices.length; i += 3) {
      const hits: XZ[] = []
      for (let j = 0; j < 3; j++) {
        const p = points[indices[i + j]]
        const q = points[indices[i + ((j + 1) % 3)]]
        // Half-open rule: sample just above coplanar faces.
        const u = Math.abs(p[1] - y) <= epsilon ? 0 : p[1] - y
        const v = Math.abs(q[1] - y) <= epsilon ? 0 : q[1] - y
        if (u > 0 === v > 0) continue
        const t = u / (u - v)
        hits.push([p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t])
      }
      const [a, b] = hits
      if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) > epsilon)
        segments.push({ id, geometryId, triangle: i / 3, a, b })
    }
  }
  return segments
}
