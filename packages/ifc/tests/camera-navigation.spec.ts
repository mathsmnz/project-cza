// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { Box3, Color, PerspectiveCamera, Vector3 } from 'three'
import { register, type Context } from '../src/internal/context'
import type { IfcViewer } from '../src/core/index'
import {
  SAMPLE_L_SPACE,
  choosePerpendicularDirection,
  createCameraControls,
  resolveCameraTarget,
  rollUpVector,
  targetFromSpaceRegion,
} from '../src/camera/index'
import { layoutDimensions, orientedBounds } from '../src/dimensions/geometry'

function createTestViewer(options: { architectViews?: boolean } = {}) {
  const parent = document.createElement('div')
  const domElement = document.createElement('canvas')
  parent.append(domElement)

  const camera = new PerspectiveCamera(45, 16 / 9, 0.1, 1000)
  camera.position.set(10, 8, 10)
  camera.up.set(0, 1, 0)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()

  let position = new Vector3(10, 8, 10)
  let target = new Vector3(0, 0, 0)
  let projectionMode: 'Perspective' | 'Orthographic' = 'Perspective'
  const projectionChanged = new Set<() => void>()
  const afterUpdate = new Set<() => void>()

  const controls = {
    azimuthAngle: Math.PI / 4,
    polarAngle: Math.atan2(Math.SQRT2, 0.8),
    getPosition: vi.fn((out: Vector3) => out.copy(position)),
    getTarget: vi.fn((out: Vector3) => out.copy(target)),
    setLookAt: vi.fn(async (px: number, py: number, pz: number, tx: number, ty: number, tz: number) => {
      position.set(px, py, pz)
      target.set(tx, ty, tz)
      camera.position.copy(position)
      camera.lookAt(target)
      camera.updateMatrixWorld()
      const offset = position.clone().sub(target)
      const radius = offset.length()
      if (radius > 1e-6) {
        controls.azimuthAngle = Math.atan2(offset.x, offset.z)
        controls.polarAngle = Math.acos(Math.max(-1, Math.min(1, offset.y / radius)))
      }
    }),
    rotateTo: vi.fn(async (az: number, pol: number) => {
      controls.azimuthAngle = az
      controls.polarAngle = pol
      const dist = Math.max(position.distanceTo(target), 1)
      const offset = new Vector3().setFromSphericalCoords(dist, pol, az)
      position.copy(target).add(offset)
      camera.position.copy(position)
      camera.lookAt(target)
      camera.updateMatrixWorld()
    }),
    fitToSphere: vi.fn(async (sphere: { center: Vector3; radius: number }) => {
      target.copy(sphere.center)
      const dir = position.clone().sub(target)
      if (dir.lengthSq() < 1e-6) dir.set(1, 0.65, 1)
      dir.normalize()
      position.copy(target).addScaledVector(dir, sphere.radius * 2.6)
      camera.position.copy(position)
      camera.lookAt(target)
      camera.updateMatrixWorld()
    }),
    normalizeRotations: vi.fn(),
    updateCameraUp: vi.fn(),
  }

  const world = {
    renderer: {
      three: { domElement, render: vi.fn() },
      onAfterUpdate: {
        add: (fn: () => void) => afterUpdate.add(fn),
        remove: (fn: () => void) => afterUpdate.delete(fn),
      },
    },
    camera: {
      three: camera,
      controls,
      mode: { id: 'Orbit' },
      projection: {
        get current() {
          return projectionMode
        },
        set: vi.fn(async (next: 'Perspective' | 'Orthographic') => {
          projectionMode = next
          projectionChanged.forEach(fn => fn())
        }),
        onChanged: {
          add: (fn: () => void) => projectionChanged.add(fn),
          remove: (fn: () => void) => projectionChanged.delete(fn),
        },
      },
    },
    scene: {
      three: { background: new Color(0xe9eeeb) },
    },
  }

  const initialized = new Set<() => void>()
  const cleared = new Set<() => void | Promise<void>>()
  const cleanup = new Set<() => void>()
  const model = {
    boundingBox: new Box3(new Vector3(-5, 0, -4), new Vector3(5, 3.2, 4)),
  }

  const ctx = {
    world,
    model,
    initialized,
    loaded: new Set(),
    cleared,
    cleanup,
    run: <T>(work: () => Promise<T>) => work(),
    isCurrent: () => true,
    assertReady: () => {},
  } as unknown as Context

  const viewer = {} as IfcViewer
  register(viewer, ctx)
  const cameraControls = createCameraControls(viewer, options)
  initialized.forEach(fn => fn())

  const host = parent.lastElementChild as HTMLElement
  const root = host.shadowRoot!
  const redraw = () => afterUpdate.forEach(fn => fn())

  return { camera, controls, world, cameraControls, cleared, cleanup, root, redraw }
}

describe('N2.1 · generic target framing, L-room fixture, Back and Home', () => {
  it('resolves the 14 m² L-shaped room interior view inside the room rather than the bbox border', () => {
    const interior = targetFromSpaceRegion(SAMPLE_L_SPACE, 'interior')
    expect(interior.eye).toEqual([1, 1.55, 3])
    expect(interior.target).toEqual([1, 1.55, 1])

    const resolved = resolveCameraTarget(interior)
    expect(resolved.eye.toArray()).toEqual([1, 1.55, 3])
    expect(resolved.target.toArray()).toEqual([1, 1.55, 1])

    // Bounding-box overview covers full 5x4m footprint at Y=0..2.8.
    const overview = targetFromSpaceRegion(SAMPLE_L_SPACE, 'overview')
    const resolvedOverview = resolveCameraTarget(overview)
    expect(resolvedOverview.target.x).toBeCloseTo(2.5)
    expect(resolvedOverview.target.z).toBeCloseTo(2)
    expect(resolvedOverview.eye.distanceTo(resolvedOverview.target)).toBeGreaterThan(3)
  })

  it('frames an off-origin target or L-room, orbits around it, restores prior camera on Back, and restores model on Home', async () => {
    const { controls, cameraControls } = createTestViewer()
    expect(cameraControls.canGoBack.value).toBe(false)

    // Focus off-origin selection displaced far from (0,0,0).
    await cameraControls.focusTarget({
      bounds: { min: [40, 2, -20], max: [44, 5, -16] },
      direction: [1, 0.5, 1],
      label: 'Parede deslocada',
    })
    expect(cameraControls.canGoBack.value).toBe(true)
    const focusedTarget = controls.getTarget(new Vector3())
    expect(focusedTarget.x).toBeCloseTo(42)
    expect(focusedTarget.y).toBeCloseTo(3.5)
    expect(focusedTarget.z).toBeCloseTo(-18)

    // Focus L-room interior view.
    await cameraControls.focusTarget(targetFromSpaceRegion(SAMPLE_L_SPACE, 'interior'))
    expect(controls.getPosition(new Vector3()).toArray()).toEqual([1, 1.55, 3])
    expect(controls.getTarget(new Vector3()).toArray()).toEqual([1, 1.55, 1])

    // Orbit around the L-room target keeps the same target.
    await controls.rotateTo(Math.PI / 2, Math.PI / 2)
    expect(controls.getTarget(new Vector3()).toArray()).toEqual([1, 1.55, 1])

    // Go back -> restores off-origin selection target.
    await cameraControls.goBack()
    expect(controls.getTarget(new Vector3()).x).toBeCloseTo(42)
    expect(cameraControls.canGoBack.value).toBe(true)

    // Go back again -> restores original model view.
    await cameraControls.goBack()
    expect(controls.getTarget(new Vector3()).toArray()).toEqual([0, 0, 0])
    expect(cameraControls.canGoBack.value).toBe(false)

    // Home frames full model centered at (0, 1.6, 0).
    await cameraControls.goHome()
    expect(controls.fitToSphere).toHaveBeenCalled()
    expect(controls.getTarget(new Vector3()).y).toBeCloseTo(1.6)
  })
})

describe('N2.2 · decoupled projection and dimension stability', () => {
  it('switches between Perspective and Orthographic while preserving eye and target', async () => {
    const { controls, cameraControls } = createTestViewer()
    await controls.setLookAt(14, 7, 9, 2, 1.5, -3)

    await cameraControls.toggleProjection(true)
    expect(cameraControls.projection.value).toBe('Orthographic')
    expect(controls.getPosition(new Vector3()).toArray()).toEqual([14, 7, 9])
    expect(controls.getTarget(new Vector3()).toArray()).toEqual([2, 1.5, -3])

    await cameraControls.toggleProjection(false)
    expect(cameraControls.projection.value).toBe('Perspective')
    expect(controls.getPosition(new Vector3()).toArray()).toEqual([14, 7, 9])
    expect(controls.getTarget(new Vector3()).toArray()).toEqual([2, 1.5, -3])
  })

  it('supports optional automatic orthographic alignment on cardinal faces and restores perspective on orbit', async () => {
    const { cameraControls, root } = createTestViewer()
    cameraControls.setAutoOrtho(true)

    root.querySelector('[aria-label="Frente"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.waitFor(() => expect(cameraControls.projection.value).toBe('Orthographic'))

    // Clicking an edge bevel (non-cardinal) restores Perspective automatically.
    root.querySelector('[aria-label="Direita · Frente"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.waitFor(() => expect(cameraControls.projection.value).toBe('Perspective'))
  })

  it('keeps dimension layout non-inverted across camera roll and projection changes', () => {
    const vertices = [
      new Vector3(0, 0, 0),
      new Vector3(4, 0, 0),
      new Vector3(4, 2.8, 0.2),
      new Vector3(0, 2.8, 0.2),
    ]
    const bounds = orientedBounds(vertices)
    const values = [
      { axis: 'x' as const, name: 'Comprimento', value: 4, approximate: false },
      { axis: 'y' as const, name: 'Altura', value: 2.8, approximate: false },
    ]
    const cam = new PerspectiveCamera(45, 16 / 9, 0.1, 100)
    cam.position.set(2, 1.4, 8)
    cam.up.set(1, 0, 0) // rolled 90°
    cam.lookAt(2, 1.4, 0.1)
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()

    const project = (p: Vector3) => {
      const v = p.clone().project(cam)
      return { x: (v.x + 1) * 400, y: (1 - v.y) * 300 }
    }
    const lines = layoutDimensions(bounds, values, project, 800, 600)
    expect(lines).toHaveLength(2)
    for (const line of lines) {
      expect(Number.isFinite(line.label.x)).toBe(true)
      expect(Number.isFinite(line.label.y)).toBe(true)
      expect(Math.hypot(line.nx, line.ny)).toBeCloseTo(1)
    }
  })
})

describe('N2.3 · 90° screen-plane roll, upper isometrics, perpendicular wall, and architect views', () => {
  it('rolls camera up cleanly by 90° on side faces and by azimuth on top/bottom poles', async () => {
    const up = new Vector3(0, 1, 0)
    const view = new Vector3(0, 0, 1)
    let rolled = up.clone()
    for (let i = 0; i < 4; i++) {
      rolled = rollUpVector(rolled, view, 'cw')
    }
    expect(rolled.toArray()).toEqual([0, 1, 0])

    const { camera, controls, cameraControls, root, redraw } = createTestViewer()

    // Align straight to Frente -> curved roll arrows become visible alongside neighbor arrows.
    await controls.setLookAt(0, 0, 10, 0, 0, 0)
    redraw()
    const rollRight = root.querySelector('[aria-label="Girar vista 90° à direita"]') as SVGElement
    expect(rollRight).toBeTruthy()
    expect(rollRight.getAttribute('tabindex')).toBe('0')

    // Roll 90° CW on side face -> updates camera.up and marks isRolled.
    await cameraControls.rollView('cw')
    expect(cameraControls.isRolled.value).toBe(true)
    expect(camera.up.distanceTo(new Vector3(0, 1, 0))).toBeGreaterThan(1)
    expect(controls.updateCameraUp).toHaveBeenCalled()

    // Reset up restores standard vertical orientation.
    await cameraControls.resetUp()
    expect(cameraControls.isRolled.value).toBe(false)
    expect(camera.up.toArray()).toEqual([0, 1, 0])

    // On Cima pole view, rolling rotates azimuth by 90° while keeping world Y up.
    await controls.setLookAt(0, 12, 0.0001, 0, 0, 0)
    const azBefore = controls.azimuthAngle
    await cameraControls.rollView('cw')
    expect(cameraControls.isRolled.value).toBe(false)
    expect(camera.up.toArray()).toEqual([0, 1, 0])
    expect(Math.abs(controls.azimuthAngle - azBefore)).toBeCloseTo(Math.PI / 2)
  })

  it('provides four upper isometrics and camera-facing perpendicular wall view', async () => {
    const { controls, cameraControls } = createTestViewer()

    const azValues = new Set<number>()
    for (const corner of ['se', 'sw', 'ne', 'nw'] as const) {
      await cameraControls.setIsometric(corner)
      azValues.add(Math.round(((controls.azimuthAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) * 100))
    }
    expect(azValues.size).toBe(4)

    // Diagonal wall normal (1, 0, 1): when camera is at (-5, 2, -5), chooses facing side (-1, 0, -1).
    const facing = choosePerpendicularDirection([1, 0, 1], new Vector3(-5, 2, -5), new Vector3(0, 1, 0))
    expect(facing.x).toBeLessThan(0)
    expect(facing.z).toBeLessThan(0)

    await cameraControls.alignPerpendicular([0, 0, 1], {
      target: [2, 1.4, 0],
      bounds: { min: [0, 0, -0.1], max: [4, 2.8, 0.1] },
    })
    expect(cameraControls.canGoBack.value).toBe(true)
    expect(controls.getTarget(new Vector3()).x).toBeCloseTo(2)
  })

  it('supports architect custom Home and saved views and clears them on model reset', async () => {
    const { controls, cameraControls, cleared } = createTestViewer()
    await controls.setLookAt(3, 4, 5, 1, 1, 1)

    expect(cameraControls.setCustomHome()).toBe(true)
    expect(cameraControls.hasCustomHome.value).toBe(true)

    const saved = cameraControls.saveView('Fachada Sul')
    expect(saved?.name).toBe('Fachada Sul')
    expect(cameraControls.savedViews.value).toHaveLength(1)

    await controls.setLookAt(20, 10, 20, 0, 0, 0)
    await cameraControls.goHome()
    expect(controls.getPosition(new Vector3()).toArray()).toEqual([3, 4, 5])

    await controls.setLookAt(20, 10, 20, 0, 0, 0)
    await cameraControls.applySavedView(saved!.id)
    expect(controls.getPosition(new Vector3()).toArray()).toEqual([3, 4, 5])

    cameraControls.deleteSavedView(saved!.id)
    expect(cameraControls.savedViews.value).toHaveLength(0)

    for (const clear of cleared) await clear()
    expect(cameraControls.hasCustomHome.value).toBe(false)
    expect(cameraControls.canGoBack.value).toBe(false)
  })

  it('exposes circular icon buttons (fit, projection cube/grid, preferences gear, contextual Back/Upright) around the cube', async () => {
    const { controls, cameraControls, root } = createTestViewer({ architectViews: true })

    const fitBtn = root.querySelector('[aria-label="Enquadrar modelo"]') as SVGElement
    const projBtn = root.querySelector('[aria-label="Alternar projeção ortográfica"]') as SVGElement
    const gearBtn = root.querySelector('[aria-label="Preferências do cubo"]') as SVGElement
    const popover = root.querySelector('.hud-popover') as HTMLDivElement
    const backBtn = root.querySelector('[aria-label="Voltar vista"]') as SVGElement
    const upBtn = root.querySelector('[aria-label="Restaurar vertical"]') as SVGElement

    expect(fitBtn).toBeTruthy()
    expect(projBtn.getAttribute('aria-pressed')).toBe('false')
    expect(popover.hidden).toBe(true)
    expect(backBtn.style.display).toBe('none')
    expect(upBtn.style.display).toBe('none')

    // Click fit icon button around the cube -> frames full model.
    fitBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.waitFor(() => expect(controls.fitToSphere).toHaveBeenCalled())

    // Toggle projection directly from the circular cube/grid SVG button.
    projBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.waitFor(() => expect(projBtn.getAttribute('aria-pressed')).toBe('true'))
    expect(cameraControls.projection.value).toBe('Orthographic')

    // Open gear popover -> preferences + architect saved views visible, no redundant isometric chips.
    gearBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(popover.hidden).toBe(false)
    expect(root.querySelector('.hud-iso-row')).toBeNull()
    expect(popover.textContent).toContain('Preferências do cubo')
    expect(popover.textContent).toContain('Vistas do arquiteto')

    // Contextual Back appears after focusTarget and restores on click.
    await cameraControls.focusTarget({ target: [4, 1, 2], bounds: { min: [3, 0, 1], max: [5, 2, 3] } })
    expect(backBtn.style.display).toBe('')
    backBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.waitFor(() => expect(backBtn.style.display).toBe('none'))

    // Contextual Upright appears after side-face roll and restores on click.
    await controls.setLookAt(0, 0, 10, 0, 0, 0)
    await cameraControls.rollView('cw')
    expect(upBtn.style.display).toBe('')
    upBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.waitFor(() => expect(upBtn.style.display).toBe('none'))
  })
})
