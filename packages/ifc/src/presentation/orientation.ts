import * as THREE from 'three'
import * as IFC from 'web-ifc'

export interface ModelOrientation {
  /** 'true' only when a valid IFC TrueNorth direction was found and verified; otherwise 'project'. */
  kind: 'true' | 'project'
  /** Unit vector in Three.js XZ plan pointing toward the active north reference. */
  northXZ: readonly [x: number, z: number]
  /** Project north vector in Three.js XZ plan (always identified separately). */
  projectNorthXZ: readonly [x: number, z: number]
  /** Clockwise angle in degrees from Three.js -Z (default project north) to active north. */
  angleDeg: number
  /** True when a valid IFC TrueNorth direction was present in the model. */
  hasTrueNorth: boolean
  /** Human-readable Portuguese label distinguishing true vs project north. */
  label: string
}

export const DEFAULT_PROJECT_ORIENTATION: ModelOrientation = {
  kind: 'project',
  northXZ: [0, -1],
  projectNorthXZ: [0, -1],
  angleDeg: 0,
  hasTrueNorth: false,
  label: 'Norte de projeto',
}

function readDirectionRatios(direction: Record<string, any> | undefined | null): [number, number] | null {
  const ratios = direction?.DirectionRatios
  if (!Array.isArray(ratios) || ratios.length < 2) return null
  const dx = Number(ratios[0]?.value ?? ratios[0])
  const dy = Number(ratios[1]?.value ?? ratios[1])
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null
  const len = Math.hypot(dx, dy)
  if (len < 1e-6) return null
  return [dx / len, dy / len]
}

/**
 * Converts an IFC 2D direction (dx, dy) in IFC XY plan coordinates into Three.js XZ plan coordinates,
 * applying optional horizontal rotation from WorldCoordinateSystem RefDirection and model matrix.
 */
export function resolveIfcOrientation(options: {
  trueNorthRatios?: readonly [number, number] | null
  worldRefDirection?: readonly [number, number] | null
  modelMatrix?: THREE.Matrix4 | null
}): ModelOrientation {
  // In web-ifc / Three.js Y-up mapping: IFC (X, Y, Z) -> Three (X, Z, -Y).
  // Therefore IFC Project North (0, 1) -> Three (0, 0, -1).
  let worldYaw = 0
  if (options.worldRefDirection) {
    const [rx, ry] = options.worldRefDirection
    if (Number.isFinite(rx) && Number.isFinite(ry) && Math.hypot(rx, ry) > 1e-6) {
      worldYaw = Math.atan2(ry, rx)
    }
  }

  const toThreeXZ = (dx: number, dy: number): [number, number] => {
    const cos = Math.cos(worldYaw)
    const sin = Math.sin(worldYaw)
    const wx = dx * cos - dy * sin
    const wy = dx * sin + dy * cos
    const vec = new THREE.Vector3(wx, 0, -wy)
    if (options.modelMatrix) {
      const rot = new THREE.Matrix4().extractRotation(options.modelMatrix)
      vec.applyMatrix4(rot)
      vec.y = 0
    }
    if (vec.lengthSq() < 1e-8) return [0, -1]
    vec.normalize()
    return [vec.x, vec.z]
  }

  const projectNorthXZ = toThreeXZ(0, 1)

  if (options.trueNorthRatios) {
    const [tx, ty] = options.trueNorthRatios
    if (Number.isFinite(tx) && Number.isFinite(ty) && Math.hypot(tx, ty) > 1e-6) {
      const len = Math.hypot(tx, ty)
      const northXZ = toThreeXZ(tx / len, ty / len)
      const angleRad = Math.atan2(northXZ[0], -northXZ[1])
      const angleDeg = ((angleRad * 180) / Math.PI + 360) % 360
      return {
        kind: 'true',
        northXZ,
        projectNorthXZ,
        angleDeg: Math.abs(angleDeg - 360) < 1e-4 ? 0 : Number(angleDeg.toFixed(2)),
        hasTrueNorth: true,
        label: 'Norte verdadeiro (IFC)',
      }
    }
  }

  const projAngleRad = Math.atan2(projectNorthXZ[0], -projectNorthXZ[1])
  const projAngleDeg = ((projAngleRad * 180) / Math.PI + 360) % 360
  return {
    kind: 'project',
    northXZ: projectNorthXZ,
    projectNorthXZ,
    angleDeg: Math.abs(projAngleDeg - 360) < 1e-4 ? 0 : Number(projAngleDeg.toFixed(2)),
    hasTrueNorth: false,
    label: 'Norte de projeto',
  }
}

type PropertiesModel = {
  matrixWorld?: THREE.Matrix4
  getAllPropertiesOfType(type: number): Promise<Record<string, any> | null | undefined>
  getProperties(id: number): Promise<Record<string, any> | null | undefined>
}

export async function extractModelOrientation(model: PropertiesModel): Promise<ModelOrientation> {
  const contexts = await model.getAllPropertiesOfType(IFC.IFCGEOMETRICREPRESENTATIONCONTEXT)
  if (!contexts) return DEFAULT_PROJECT_ORIENTATION
  const list = Object.values(contexts)
  const targetContext =
    list.find(c => String(c?.ContextType?.value ?? '').toLowerCase() === 'model' && c?.TrueNorth?.value) ??
    list.find(c => c?.TrueNorth?.value) ??
    list.find(c => String(c?.ContextType?.value ?? '').toLowerCase() === 'model') ??
    list[0]
  if (!targetContext) return DEFAULT_PROJECT_ORIENTATION

  let trueNorthRatios: [number, number] | null = null
  const tnId = targetContext?.TrueNorth?.value
  if (typeof tnId === 'number') {
    const dir = await model.getProperties(tnId)
    trueNorthRatios = readDirectionRatios(dir)
  }

  let worldRefDirection: [number, number] | null = null
  const wcsId = targetContext?.WorldCoordinateSystem?.value
  if (typeof wcsId === 'number') {
    const wcs = await model.getProperties(wcsId)
    const refId = wcs?.RefDirection?.value
    if (typeof refId === 'number') {
      const refDir = await model.getProperties(refId)
      worldRefDirection = readDirectionRatios(refDir)
    }
  }

  return resolveIfcOrientation({
    trueNorthRatios,
    worldRefDirection,
    modelMatrix: model.matrixWorld ?? null,
  })
}
