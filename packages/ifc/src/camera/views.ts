import { Box3, Sphere, Vector3 } from 'three'

export type XYZ = readonly [x: number, y: number, z: number]
export type XZ = readonly [x: number, z: number]
export type ProjectionMode = 'Perspective' | 'Orthographic'
export type IsometricCorner = 'se' | 'sw' | 'ne' | 'nw'

export interface CameraTarget {
  /** Orbit target point in scene coordinates (meters, Y up). */
  target?: XYZ
  /** Optional explicit eye position (e.g. interior space view). */
  eye?: XYZ
  /** Optional bounding box in scene coordinates. */
  bounds?: { min: XYZ; max: XYZ }
  /** Optional 2D horizontal footprint (XZ in meters at floorY). */
  footprint?: { outer: readonly XZ[]; floorY: number; heightM?: number }
  /** Optional unit/non-unit direction vector from target toward eye. */
  direction?: XYZ
  /** Framing padding factor around bounding sphere (default 0.15). */
  padding?: number
  /** Optional human-readable label. */
  label?: string
}

export interface CameraSnapshot {
  position: XYZ
  target: XYZ
  up: XYZ
  projection: ProjectionMode
  zoom: number
}

export interface SavedCameraView {
  id: string
  name: string
  snapshot: CameraSnapshot
}

export interface SpaceRegionLike {
  id: string
  name?: string
  floorY: number
  heightM?: number
  footprints: readonly { outer: readonly XZ[]; holes: readonly (readonly XZ[])[] }[]
  views?: readonly { kind: 'interior' | 'isometric' | 'elevation'; eye: XYZ; target: XYZ }[]
}

/**
 * Canonical 14 m² L-shaped room fixture from IFC_NAVIGATION_AND_SPACES_PLAN.md (I1).
 * Bounding-box center (2.5, 1.4, 2.0) sits on the concave edge; interior eye/target stay inside.
 */
export const SAMPLE_L_SPACE: SpaceRegionLike & {
  storeyId: string
  source: 'manual'
  area: { m2: number; source: 'estimated' }
} = {
  id: 'sample-l-room',
  storeyId: 'sample-storey',
  name: 'Ambiente em L (14 m²)',
  source: 'manual',
  floorY: 0,
  heightM: 2.8,
  footprints: [
    {
      outer: [
        [0, 0],
        [5, 0],
        [5, 2],
        [2, 2],
        [2, 4],
        [0, 4],
      ],
      holes: [],
    },
  ],
  area: { m2: 14, source: 'estimated' },
  views: [
    {
      kind: 'interior',
      eye: [1, 1.55, 3],
      target: [1, 1.55, 1],
    },
  ],
}

export const ISOMETRIC_DIRECTIONS: Record<IsometricCorner, { label: string; direction: Vector3 }> = {
  se: { label: 'Frente · Direita', direction: new Vector3(1, 0.72, 1).normalize() },
  sw: { label: 'Frente · Esquerda', direction: new Vector3(-1, 0.72, 1).normalize() },
  ne: { label: 'Trás · Direita', direction: new Vector3(1, 0.72, -1).normalize() },
  nw: { label: 'Trás · Esquerda', direction: new Vector3(-1, 0.72, -1).normalize() },
}

export function boundsFromTarget(spec: CameraTarget): Box3 | null {
  if (spec.bounds) {
    return new Box3(
      new Vector3(spec.bounds.min[0], spec.bounds.min[1], spec.bounds.min[2]),
      new Vector3(spec.bounds.max[0], spec.bounds.max[1], spec.bounds.max[2]),
    )
  }
  if (spec.footprint && spec.footprint.outer.length > 0) {
    const box = new Box3()
    const y0 = spec.footprint.floorY
    const y1 = y0 + Math.max(0.2, spec.footprint.heightM ?? 2.8)
    for (const [x, z] of spec.footprint.outer) {
      box.expandByPoint(new Vector3(x, y0, z))
      box.expandByPoint(new Vector3(x, y1, z))
    }
    return box
  }
  return null
}

/**
 * Converts a SpaceRegion (real from S2 or simulated like SAMPLE_L_SPACE) into a CameraTarget.
 * Uses the interior view when requested and available, otherwise frames the footprint cleanly.
 */
export function targetFromSpaceRegion(
  region: SpaceRegionLike,
  mode: 'overview' | 'interior' = 'overview',
): CameraTarget {
  const first = region.footprints[0]
  const footprint = first
    ? { outer: first.outer, floorY: region.floorY, heightM: region.heightM }
    : undefined

  if (mode === 'interior') {
    const interior = region.views?.find(v => v.kind === 'interior')
    if (interior) {
      return {
        eye: interior.eye,
        target: interior.target,
        footprint,
        label: region.name ?? region.id,
      }
    }
  }

  const iso = region.views?.find(v => v.kind === 'isometric')
  if (iso) {
    return {
      eye: iso.eye,
      target: iso.target,
      footprint,
      label: region.name ?? region.id,
    }
  }

  return {
    footprint,
    direction: [1, 0.85, 1],
    padding: 0.25,
    label: region.name ?? region.id,
  }
}

export function resolveCameraTarget(
  spec: CameraTarget,
  fallbackDirection: Vector3 = ISOMETRIC_DIRECTIONS.se.direction,
  fovDeg = 45,
): { eye: Vector3; target: Vector3; sphere: Sphere | null } {
  const box = boundsFromTarget(spec)
  const sphere = box ? box.getBoundingSphere(new Sphere()) : null

  const target = spec.target
    ? new Vector3(spec.target[0], spec.target[1], spec.target[2])
    : sphere
      ? sphere.center.clone()
      : new Vector3(0, 0, 0)

  if (spec.eye) {
    return {
      eye: new Vector3(spec.eye[0], spec.eye[1], spec.eye[2]),
      target,
      sphere,
    }
  }

  const dir = spec.direction
    ? new Vector3(spec.direction[0], spec.direction[1], spec.direction[2])
    : fallbackDirection.clone()
  if (dir.lengthSq() < 1e-8) dir.copy(ISOMETRIC_DIRECTIONS.se.direction)
  dir.normalize()

  const padding = spec.padding ?? 0.15
  const radius = Math.max(sphere?.radius ?? 2.5, 0.35)
  const halfFovRad = (Math.max(15, Math.min(110, fovDeg)) * Math.PI) / 360
  const distance = Math.max(0.6, (radius * (1 + padding)) / Math.sin(halfFovRad))
  const eye = target.clone().addScaledVector(dir, distance)
  return { eye, target, sphere }
}

/**
 * Chooses the wall normal side facing the current camera so perpendicular alignment
 * looks directly at the visible side of the wall instead of jumping behind it.
 */
export function choosePerpendicularDirection(
  wallNormal: XYZ,
  cameraPosition: Vector3,
  targetPosition: Vector3,
): Vector3 {
  const n = new Vector3(wallNormal[0], 0, wallNormal[2])
  if (n.lengthSq() < 1e-8) return new Vector3(0, 0, 1)
  n.normalize()
  const toCamera = cameraPosition.clone().sub(targetPosition)
  toCamera.y = 0
  if (toCamera.lengthSq() > 1e-8 && toCamera.dot(n) < 0) n.negate()
  return n
}

/**
 * Rotates a camera up vector by ±90° in the screen plane around the view axis (target -> eye).
 * Snaps near-cardinal components to exact {-1, 0, 1} to prevent floating-point drift across repeated rolls.
 */
export function rollUpVector(
  currentUp: Vector3,
  viewFromTargetToEye: Vector3,
  direction: 'cw' | 'ccw',
): Vector3 {
  const axis = viewFromTargetToEye.clone()
  if (axis.lengthSq() < 1e-8) return currentUp.clone().normalize()
  axis.normalize()
  const angle = direction === 'cw' ? Math.PI / 2 : -Math.PI / 2
  const next = currentUp.clone().normalize().applyAxisAngle(axis, angle).normalize()
  for (const i of [0, 1, 2] as const) {
    const val = next.getComponent(i)
    if (Math.abs(val) < 1e-4) next.setComponent(i, 0)
    else if (Math.abs(Math.abs(val) - 1) < 1e-4) next.setComponent(i, Math.sign(val))
  }
  return next.normalize()
}

export function isCardinalView(direction: Vector3, tolerance = 0.02): boolean {
  const d = direction.clone().normalize()
  return (
    Math.abs(Math.abs(d.x) - 1) < tolerance ||
    Math.abs(Math.abs(d.y) - 1) < tolerance ||
    Math.abs(Math.abs(d.z) - 1) < tolerance
  )
}
