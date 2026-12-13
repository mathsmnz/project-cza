import * as THREE from 'three'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { fitModel } from '../internal/fit'
import { signal, type Readable } from '../internal/signal'
import { viewAngles } from './cube'
import { setupGizmo } from './gizmo'
import {
  ISOMETRIC_DIRECTIONS,
  SAMPLE_L_SPACE,
  choosePerpendicularDirection,
  resolveCameraTarget,
  rollUpVector,
  targetFromSpaceRegion,
  type CameraSnapshot,
  type CameraTarget,
  type IsometricCorner,
  type ProjectionMode,
  type SavedCameraView,
  type SpaceRegionLike,
  type XYZ,
  type XZ,
} from './views'

export {
  ISOMETRIC_DIRECTIONS,
  SAMPLE_L_SPACE,
  choosePerpendicularDirection,
  resolveCameraTarget,
  rollUpVector,
  targetFromSpaceRegion,
}
export type {
  CameraSnapshot,
  CameraTarget,
  IsometricCorner,
  ProjectionMode,
  SavedCameraView,
  SpaceRegionLike,
  XYZ,
  XZ,
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const DEFAULT_UP = new THREE.Vector3(0, 1, 0)
const MAX_HISTORY = 16

export interface CameraControlsOptions {
  /** Expose custom Home & saved views inside the gizmo popover (architect editor). */
  architectViews?: boolean
}

export function createCameraControls(viewer: IfcViewer, options: CameraControlsOptions = {}) {
  const ctx = contextOf(viewer)
  const gizmoSnap = signal(false)
  const projection = signal<ProjectionMode>('Perspective')
  const autoOrtho = signal(false)
  const canGoBack = signal(false)
  const isRolled = signal(false)
  const hasCustomHome = signal(false)
  const savedViews = signal<SavedCameraView[]>([])

  const history: CameraSnapshot[] = []
  let customHome: CameraSnapshot | null = null
  let autoSwitchedToOrtho = false
  let viewCounter = 0

  function currentProjection(): ProjectionMode {
    const mode = ctx.world?.camera?.projection?.current
    return mode === 'Orthographic' ? 'Orthographic' : 'Perspective'
  }

  function syncProjectionSignal() {
    projection.value = currentProjection()
  }

  function syncRolledSignal() {
    const up = ctx.world?.camera?.three?.up
    if (!up) {
      isRolled.value = false
      return
    }
    isRolled.value = up.distanceTo(DEFAULT_UP) > 0.01
  }

  function captureSnapshot(): CameraSnapshot | null {
    const { world } = ctx
    if (!world?.camera?.controls) return null
    const pos = new THREE.Vector3()
    const target = new THREE.Vector3()
    world.camera.controls.getPosition(pos)
    world.camera.controls.getTarget(target)
    const up = world.camera.three.up
    const cam = world.camera.three as THREE.PerspectiveCamera | THREE.OrthographicCamera
    return {
      position: [pos.x, pos.y, pos.z],
      target: [target.x, target.y, target.z],
      up: [up.x, up.y, up.z],
      projection: currentProjection(),
      zoom: typeof cam.zoom === 'number' && Number.isFinite(cam.zoom) ? cam.zoom : 1,
    }
  }

  function pushHistory() {
    const snap = captureSnapshot()
    if (!snap) return
    history.push(snap)
    if (history.length > MAX_HISTORY) history.shift()
    canGoBack.value = history.length > 0
  }

  function setCameraUp(up: THREE.Vector3) {
    const { world } = ctx
    if (!world?.camera) return
    world.camera.three.up.copy(up).normalize()
    if (typeof world.camera.controls.updateCameraUp === 'function') {
      world.camera.controls.updateCameraUp()
    }
    syncRolledSignal()
  }

  async function applySnapshot(snapshot: CameraSnapshot, smooth = !prefersReducedMotion()) {
    const { world } = ctx
    if (!world?.camera) return
    if (currentProjection() !== snapshot.projection) {
      await world.camera.projection.set(snapshot.projection)
      syncProjectionSignal()
    }
    setCameraUp(new THREE.Vector3(snapshot.up[0], snapshot.up[1], snapshot.up[2]))
    await world.camera.controls.setLookAt(
      snapshot.position[0],
      snapshot.position[1],
      snapshot.position[2],
      snapshot.target[0],
      snapshot.target[1],
      snapshot.target[2],
      smooth,
    )
    const cam = world.camera.three as THREE.PerspectiveCamera | THREE.OrthographicCamera
    if (snapshot.projection === 'Orthographic' && typeof cam.zoom === 'number') {
      cam.zoom = snapshot.zoom
      cam.updateProjectionMatrix()
    }
  }

  async function setProjectionMode(
    mode: ProjectionMode,
    options: { alignTop?: boolean; fromAutoOrtho?: boolean } = {},
  ) {
    const { world, model } = ctx
    if (!world?.camera) return
    if (!options.fromAutoOrtho) autoSwitchedToOrtho = false

    const pos = new THREE.Vector3()
    const target = new THREE.Vector3()
    world.camera.controls.getPosition(pos)
    world.camera.controls.getTarget(target)

    if (currentProjection() !== mode) {
      await world.camera.projection.set(mode)
    }
    syncProjectionSignal()

    if (options.alignTop && mode === 'Orthographic' && model?.boundingBox) {
      const center = new THREE.Vector3()
      model.boundingBox.getCenter(center)
      const size = new THREE.Vector3()
      model.boundingBox.getSize(size)
      const maxDim = Math.max(size.x, size.y, size.z, 1)
      setCameraUp(DEFAULT_UP)
      await world.camera.controls.setLookAt(
        center.x,
        center.y + maxDim,
        center.z,
        center.x,
        center.y,
        center.z,
        !prefersReducedMotion(),
      )
      await fitModel(ctx)
    } else {
      // Preserve exact camera eye and target when switching projection.
      await world.camera.controls.setLookAt(
        pos.x,
        pos.y,
        pos.z,
        target.x,
        target.y,
        target.z,
        false,
      )
    }
  }

  async function goHome() {
    const { world } = ctx
    if (!world?.camera) return
    autoSwitchedToOrtho = false
    if (customHome) {
      await applySnapshot(customHome, !prefersReducedMotion())
      return
    }
    setCameraUp(DEFAULT_UP)
    const smooth = !prefersReducedMotion()
    if (ctx.model) await fitModel(ctx, 0.05)
    world.camera.controls.normalizeRotations()
    await world.camera.controls.rotateTo(Math.PI / 4, Math.atan2(Math.SQRT2, 0.65), smooth)
  }

  async function focusTarget(spec: CameraTarget) {
    const { world } = ctx
    if (!world?.camera) return
    pushHistory()
    // An eye-level view must use perspective. History retains the previous projection.
    if (spec.eye && currentProjection() !== 'Perspective') await setProjectionMode('Perspective')
    setCameraUp(DEFAULT_UP)
    const pos = new THREE.Vector3()
    const curTarget = new THREE.Vector3()
    world.camera.controls.getPosition(pos)
    world.camera.controls.getTarget(curTarget)
    const currentDir = pos.clone().sub(curTarget)
    const fov = 'fov' in world.camera.three ? world.camera.three.fov : 45
    const resolved = resolveCameraTarget(spec, currentDir.lengthSq() > 1e-6 ? currentDir : undefined, fov)
    await world.camera.controls.setLookAt(
      resolved.eye.x,
      resolved.eye.y,
      resolved.eye.z,
      resolved.target.x,
      resolved.target.y,
      resolved.target.z,
      !prefersReducedMotion(),
    )
  }

  async function goBack() {
    const previous = history.pop()
    canGoBack.value = history.length > 0
    if (!previous) return
    autoSwitchedToOrtho = false
    await applySnapshot(previous, !prefersReducedMotion())
  }

  async function rollView(direction: 'cw' | 'ccw') {
    const { world } = ctx
    if (!world?.camera) return
    const pos = new THREE.Vector3()
    const target = new THREE.Vector3()
    world.camera.controls.getPosition(pos)
    world.camera.controls.getTarget(target)
    const viewVec = pos.clone().sub(target)
    if (viewVec.lengthSq() < 1e-8) return
    const viewDir = viewVec.clone().normalize()
    const smooth = !prefersReducedMotion()

    // On top/bottom pole views, roll by rotating azimuth ±90° so world Y stays up for natural orbiting.
    if (Math.abs(viewDir.y) > 0.98) {
      const sign = (direction === 'cw' ? 1 : -1) * (viewDir.y > 0 ? 1 : -1)
      await world.camera.controls.rotateTo(
        world.camera.controls.azimuthAngle + sign * (Math.PI / 2),
        world.camera.controls.polarAngle,
        smooth,
      )
      return
    }

    const nextUp = rollUpVector(world.camera.three.up, viewDir, direction)
    setCameraUp(nextUp)
    await world.camera.controls.setLookAt(
      pos.x,
      pos.y,
      pos.z,
      target.x,
      target.y,
      target.z,
      false,
    )
  }

  async function resetUp() {
    const { world } = ctx
    if (!world?.camera) return
    const pos = new THREE.Vector3()
    const target = new THREE.Vector3()
    world.camera.controls.getPosition(pos)
    world.camera.controls.getTarget(target)
    setCameraUp(DEFAULT_UP)
    await world.camera.controls.setLookAt(
      pos.x,
      pos.y,
      pos.z,
      target.x,
      target.y,
      target.z,
      false,
    )
  }

  async function setIsometric(corner: IsometricCorner) {
    const { world } = ctx
    if (!world?.camera) return
    if (isRolled.value) await resetUp()
    if (autoSwitchedToOrtho) {
      await setProjectionMode('Perspective', { fromAutoOrtho: true })
      autoSwitchedToOrtho = false
    }
    const { direction } = ISOMETRIC_DIRECTIONS[corner]
    const { azimuth, polar } = viewAngles(direction, world.camera.controls.azimuthAngle)
    await world.camera.controls.rotateTo(azimuth, polar, !prefersReducedMotion())
  }

  async function alignPerpendicular(wallNormal: XYZ, targetSpec?: CameraTarget) {
    const { world } = ctx
    if (!world?.camera) return
    pushHistory()
    setCameraUp(DEFAULT_UP)

    const pos = new THREE.Vector3()
    const curTarget = new THREE.Vector3()
    world.camera.controls.getPosition(pos)
    world.camera.controls.getTarget(curTarget)

    const focusCenter = targetSpec?.target
      ? new THREE.Vector3(targetSpec.target[0], targetSpec.target[1], targetSpec.target[2])
      : curTarget
    const dir = choosePerpendicularDirection(wallNormal, pos, focusCenter)

    if (targetSpec) {
      const fov = 'fov' in world.camera.three ? world.camera.three.fov : 45
      const resolved = resolveCameraTarget(
        { ...targetSpec, direction: [dir.x, dir.y, dir.z] },
        dir,
        fov,
      )
      await world.camera.controls.setLookAt(
        resolved.eye.x,
        resolved.eye.y,
        resolved.eye.z,
        resolved.target.x,
        resolved.target.y,
        resolved.target.z,
        !prefersReducedMotion(),
      )
    } else {
      const { azimuth, polar } = viewAngles(dir, world.camera.controls.azimuthAngle)
      await world.camera.controls.rotateTo(azimuth, polar, !prefersReducedMotion())
    }

    if (autoOrtho.value && currentProjection() !== 'Orthographic') {
      autoSwitchedToOrtho = true
      await setProjectionMode('Orthographic', { fromAutoOrtho: true })
    }
  }

  function handleGizmoAlign(isCardinalFace: boolean) {
    if (!autoOrtho.value) return
    if (isCardinalFace) {
      if (currentProjection() !== 'Orthographic') {
        autoSwitchedToOrtho = true
        void ctx.run(() => setProjectionMode('Orthographic', { fromAutoOrtho: true }))
      }
    } else if (autoSwitchedToOrtho) {
      autoSwitchedToOrtho = false
      void ctx.run(() => setProjectionMode('Perspective', { fromAutoOrtho: true }))
    }
  }

  function handleGizmoOrbit() {
    if (autoSwitchedToOrtho && autoOrtho.value) {
      autoSwitchedToOrtho = false
      void ctx.run(() => setProjectionMode('Perspective', { fromAutoOrtho: true }))
    }
  }

  ctx.initialized.add(() => {
    syncProjectionSignal()
    const onProjectionChanged = () => syncProjectionSignal()
    ctx.world.camera.projection.onChanged?.add(onProjectionChanged)

    const cleanupGizmo = setupGizmo(ctx.world, {
      home: () => ctx.run(goHome),
      frame: () => ctx.run(async () => {
        if (!ctx.model) return
        await fitModel(ctx, 0.05)
      }),
      snap: () => gizmoSnap.value,
      roll: (dir) => ctx.run(() => rollView(dir)),
      onAlign: handleGizmoAlign,
      onOrbit: handleGizmoOrbit,
      hud: {
        getProjection: () => projection.value,
        setProjection: (mode) => ctx.run(() => setProjectionMode(mode)),
        getAutoOrtho: () => autoOrtho.value,
        setAutoOrtho: (enabled) => {
          autoOrtho.value = enabled
          if (!enabled) autoSwitchedToOrtho = false
        },
        getSnap: () => gizmoSnap.value,
        setSnap: (enabled) => { gizmoSnap.value = enabled },
        getCanGoBack: () => canGoBack.value,
        goBack: () => ctx.run(goBack),
        getIsRolled: () => isRolled.value,
        resetUp: () => ctx.run(resetUp),
        setIsometric: (corner) => ctx.run(() => setIsometric(corner)),
        architect: options.architectViews ? {
          getHasCustomHome: () => hasCustomHome.value,
          setCustomHome: () => {
            const snap = captureSnapshot()
            if (!snap) return false
            customHome = snap
            hasCustomHome.value = true
            return true
          },
          clearCustomHome: () => {
            customHome = null
            hasCustomHome.value = false
          },
          getSavedViews: () => savedViews.value,
          saveView: () => {
            const snap = captureSnapshot()
            if (!snap) return null
            const id = `view-${++viewCounter}`
            const entry: SavedCameraView = { id, name: `Vista ${viewCounter}`, snapshot: snap }
            savedViews.value = [...savedViews.value, entry]
            return entry
          },
          applySavedView: (id) => ctx.run(async () => {
            const entry = savedViews.value.find(v => v.id === id)
            if (!entry) return
            pushHistory()
            autoSwitchedToOrtho = false
            await applySnapshot(entry.snapshot, !prefersReducedMotion())
          }),
          deleteSavedView: (id) => {
            savedViews.value = savedViews.value.filter(v => v.id !== id)
          },
        } : undefined,
        subscribe(listener) {
          const offs = [
            projection.subscribe(listener),
            autoOrtho.subscribe(listener),
            gizmoSnap.subscribe(listener),
            canGoBack.subscribe(listener),
            isRolled.subscribe(listener),
            hasCustomHome.subscribe(listener),
            savedViews.subscribe(listener),
          ]
          return () => { for (const off of offs) off() }
        },
      },
    })

    ctx.cleanup.add(() => {
      ctx.world.camera.projection.onChanged?.remove(onProjectionChanged)
      cleanupGizmo()
    })
  })

  ctx.cleared.add(() => {
    history.length = 0
    canGoBack.value = false
    customHome = null
    hasCustomHome.value = false
    savedViews.value = []
    autoSwitchedToOrtho = false
    setCameraUp(DEFAULT_UP)
  })

  async function fitToScreen() {
    await fitModel(ctx)
  }

  async function resetCamera() {
    const { world } = ctx
    if (!world) return
    setCameraUp(DEFAULT_UP)
    await world.camera.controls.setLookAt(12, 6, 8, 0, 0, -10, true)
  }

  return {
    gizmoSnap: gizmoSnap as Readable<boolean>,
    projection: projection as Readable<ProjectionMode>,
    autoOrtho: autoOrtho as Readable<boolean>,
    canGoBack: canGoBack as Readable<boolean>,
    isRolled: isRolled as Readable<boolean>,
    hasCustomHome: hasCustomHome as Readable<boolean>,
    savedViews: savedViews as Readable<SavedCameraView[]>,
    setGizmoSnap(enabled: boolean) {
      gizmoSnap.value = enabled
    },
    setAutoOrtho(enabled: boolean) {
      autoOrtho.value = enabled
      if (!enabled) autoSwitchedToOrtho = false
    },
    setProjection: (mode: ProjectionMode, options?: { alignTop?: boolean }) =>
      ctx.run(() => setProjectionMode(mode, options)),
    toggleProjection: (isOrtho: boolean, options?: { alignTop?: boolean }) =>
      ctx.run(() => setProjectionMode(isOrtho ? 'Orthographic' : 'Perspective', options)),
    focusTarget: (spec: CameraTarget) => ctx.run(() => focusTarget(spec)),
    goBack: () => ctx.run(goBack),
    goHome: () => ctx.run(goHome),
    rollView: (direction: 'cw' | 'ccw') => ctx.run(() => rollView(direction)),
    resetUp: () => ctx.run(resetUp),
    setIsometric: (corner: IsometricCorner) => ctx.run(() => setIsometric(corner)),
    alignPerpendicular: (wallNormal: XYZ, targetSpec?: CameraTarget) =>
      ctx.run(() => alignPerpendicular(wallNormal, targetSpec)),
    setCustomHome() {
      const snap = captureSnapshot()
      if (!snap) return false
      customHome = snap
      hasCustomHome.value = true
      return true
    },
    clearCustomHome() {
      customHome = null
      hasCustomHome.value = false
    },
    saveView(name?: string) {
      const snap = captureSnapshot()
      if (!snap) return null
      const id = `view-${++viewCounter}`
      const entry: SavedCameraView = {
        id,
        name: name?.trim() || `Vista ${viewCounter}`,
        snapshot: snap,
      }
      savedViews.value = [...savedViews.value, entry]
      return entry
    },
    applySavedView: (id: string) => ctx.run(async () => {
      const entry = savedViews.value.find(v => v.id === id)
      if (!entry) return
      pushHistory()
      autoSwitchedToOrtho = false
      await applySnapshot(entry.snapshot, !prefersReducedMotion())
    }),
    deleteSavedView(id: string) {
      savedViews.value = savedViews.value.filter(v => v.id !== id)
    },
    fitToScreen: () => ctx.run(fitToScreen),
    resetCamera: () => ctx.run(resetCamera),
  }
}
