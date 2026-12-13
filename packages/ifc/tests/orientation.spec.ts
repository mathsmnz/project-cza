// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { Color, Matrix4, PerspectiveCamera } from 'three'
import * as IFC from 'web-ifc'
import { extractModelOrientation, resolveIfcOrientation } from '../src/presentation/orientation'
import { setupGizmo } from '../src/camera/gizmo'

describe('IFC orientation and compass (N3.3)', () => {
  it('identifies valid IFC TrueNorth separately from Project North and applies model rotation', () => {
    // Farroupilha base.ifc style: TrueNorth = (6.12e-17, 1) -> aligned with Three.js -Z
    const aligned = resolveIfcOrientation({ trueNorthRatios: [6.123233995736766e-17, 1] })
    expect(aligned.kind).toBe('true')
    expect(aligned.hasTrueNorth).toBe(true)
    expect(aligned.northXZ[0]).toBeCloseTo(0)
    expect(aligned.northXZ[1]).toBeCloseTo(-1)
    expect(aligned.angleDeg).toBe(0)

    // Rotated TrueNorth (45° east of project north: dx=+0.707, dy=+0.707 -> Three (+0.707, 0, -0.707))
    const rotated = resolveIfcOrientation({ trueNorthRatios: [1, 1] })
    expect(rotated.kind).toBe('true')
    expect(rotated.angleDeg).toBeCloseTo(45)
    expect(rotated.projectNorthXZ).toEqual([0, -1])

    // Model matrix rotated 90° around Y rotates north accordingly
    const rot90 = new Matrix4().makeRotationY(Math.PI / 2)
    const withMatrix = resolveIfcOrientation({ trueNorthRatios: [0, 1], modelMatrix: rot90 })
    expect(withMatrix.northXZ[0]).toBeCloseTo(-1)
    expect(withMatrix.northXZ[1]).toBeCloseTo(0)
  })

  it('falls back to Project North without faking TrueNorth when reference is absent or degenerate', async () => {
    const missing = resolveIfcOrientation({ trueNorthRatios: null })
    expect(missing.kind).toBe('project')
    expect(missing.hasTrueNorth).toBe(false)
    expect(missing.label).toBe('Norte de projeto')

    const degenerate = resolveIfcOrientation({ trueNorthRatios: [0, 0] })
    expect(degenerate.kind).toBe('project')
    expect(degenerate.hasTrueNorth).toBe(false)

    // Extract from mocked IFC properties with valid TrueNorth
    const model = {
      getAllPropertiesOfType: vi.fn(async (type: number) =>
        type === IFC.IFCGEOMETRICREPRESENTATIONCONTEXT
          ? { 22: { ContextType: { value: 'Model' }, TrueNorth: { value: 21 }, WorldCoordinateSystem: { value: 20 } } }
          : undefined,
      ),
      getProperties: vi.fn(async (id: number) => {
        if (id === 21) return { DirectionRatios: [{ value: 1 }, { value: 0 }] }
        if (id === 20) return {}
        return undefined
      }),
    }
    const extracted = await extractModelOrientation(model)
    expect(extracted.kind).toBe('true')
    expect(extracted.angleDeg).toBeCloseTo(90)
  })

  it('renders N/L/S/O for TrueNorth vs NP for Project North on 3D ring and compact 2D plan compass', () => {
    const parent = document.createElement('div')
    const domElement = document.createElement('canvas')
    parent.append(domElement)
    const callbacks = new Set<() => void>()
    const camera = new PerspectiveCamera()
    camera.position.set(10, 10, 10)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()

    const scene = {
      three: {
        background: new Color(0xe9eeeb),
        userData: {
          czaOrientation: resolveIfcOrientation({ trueNorthRatios: [0, 1] }),
        },
      },
    }
    const rotateTo = vi.fn()
    const controls = { azimuthAngle: 0, polarAngle: 1.05, rotateTo }
    const world = {
      renderer: {
        three: { domElement, render: vi.fn() },
        onAfterUpdate: {
          add: (fn: () => void) => callbacks.add(fn),
          remove: (fn: () => void) => callbacks.delete(fn),
        },
      },
      camera: { three: camera, controls, mode: { id: 'Orbit' } },
      scene,
    } as unknown as Parameters<typeof setupGizmo>[0]

    const cleanup = setupGizmo(world, async () => {})
    const host = parent.children[1] as HTMLElement
    const root = host.shadowRoot!
    const ringLabels = Array.from(root.querySelectorAll('.compass-arrows text')).map(el => el.textContent)
    expect(ringLabels).toEqual(['N', 'L', 'S', 'O'])

    // Clicking a cardinal arrow on the ring aligns azimuth while preserving current polar elevation.
    const eastBtn = root.querySelector('[aria-label="Alinhar ao Leste"]') as SVGElement
    eastBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(rotateTo).toHaveBeenLastCalledWith(Math.PI / 2, 1.05, true)

    // Dragging the compass ring band orbits ONLY azimuth (turntable lock on polarAngle).
    rotateTo.mockClear()
    const ringBand = root.querySelector('.compass-band') as SVGPathElement
    const panel = root.querySelector('svg')!
    const PointerEvt = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
    ringBand.dispatchEvent(new PointerEvt('pointerdown', {
      bubbles: true, button: 0, clientX: 60, clientY: 60, isPrimary: true, pointerId: 9, pointerType: 'mouse',
    } as PointerEventInit))
    panel.dispatchEvent(new PointerEvt('pointermove', {
      bubbles: true, clientX: 40, clientY: 95, pointerId: 9, pointerType: 'mouse',
    } as PointerEventInit))
    panel.dispatchEvent(new PointerEvt('pointerup', {
      bubbles: true, clientX: 40, clientY: 95, pointerId: 9, pointerType: 'mouse',
    } as PointerEventInit))
    expect(rotateTo).toHaveBeenCalledWith(0.3, 1.05, false)

    // Switch to Project North only (no TrueNorth in IFC) -> shows NP only (plus 3 neutral clickable arrows)
    scene.three.userData.czaOrientation = resolveIfcOrientation({ trueNorthRatios: null })
    callbacks.forEach(fn => fn())
    const visibleRingLabels = Array.from(root.querySelectorAll('.compass-arrows text'))
      .filter(el => (el as SVGElement).style.display !== 'none')
      .map(el => el.textContent)
    expect(visibleRingLabels).toEqual(['NP'])
    expect(root.querySelectorAll('.compass-btn')).toHaveLength(4)

    // Enter Plan mode -> 3D host hides, compact 2D plan compass appears showing NP
    world.camera.mode.id = 'Plan'
    callbacks.forEach(fn => fn())
    expect(host.hidden).toBe(true)
    const planHost = parent.lastElementChild as HTMLElement
    expect(planHost.hidden).toBe(false)
    expect(planHost.shadowRoot!.querySelector('text')!.textContent).toBe('NP')

    cleanup()
    expect(parent.children).toHaveLength(1)
  })
})
