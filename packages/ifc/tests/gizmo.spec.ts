// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { Color, PerspectiveCamera, Vector3 } from 'three'
import { setupGizmo } from '../src/camera/gizmo'
import {
  cubeRegions,
  pickRegionByProximity,
  snapDirection,
  viewAngles,
  type ProjectedRegion,
} from '../src/camera/cube'

function createWorld(background = new Color(0xe9eeeb)) {
  const parent = document.createElement('div')
  const domElement = document.createElement('canvas')
  parent.append(domElement)
  const callbacks = new Set<() => void>()
  const renderer = {
    three: { domElement, render: vi.fn() },
    onAfterUpdate: {
      add: (fn: () => void) => callbacks.add(fn),
      remove: (fn: () => void) => callbacks.delete(fn),
    },
  }
  const controls = {
    azimuthAngle: 0,
    polarAngle: Math.PI / 2,
    rotateTo: vi.fn(async (az: number, pol: number) => {
      controls.azimuthAngle = az
      controls.polarAngle = pol
    }),
  }
  const camera = { three: new PerspectiveCamera(), controls, mode: { id: 'Orbit' } }
  const scene = { three: { background } }
  const world = { renderer, camera, scene } as unknown as Parameters<typeof setupGizmo>[0]
  return { parent, domElement, callbacks, renderer, controls, camera, scene, world }
}

describe('cube geometry and angles', () => {
  it('provides 26 distinct views, a closed bevel mesh, and shortest angular paths including poles', () => {
    const regions = cubeRegions()
    expect(regions.filter(r => r.face)).toHaveLength(6)
    expect(regions.filter(r => r.kind === 'edge')).toHaveLength(12)
    expect(regions.filter(r => r.kind === 'corner')).toHaveLength(8)
    expect(regions.filter(r => r.vertices.length === 3)).toHaveLength(8)
    expect(new Set(regions.map(r => r.normal.toArray().join()))).toHaveLength(26)
    const edges = new Map<string, number>()
    for (const { vertices, normal } of regions) {
      vertices.forEach((v, i) => {
        const next = vertices[(i + 1) % vertices.length]!
        expect(v.dot(normal)).toBeCloseTo(next.dot(normal))
        const edge = [v.toArray().join(), next.toArray().join()].sort().join('/')
        edges.set(edge, (edges.get(edge) ?? 0) + 1)
      })
      const start = 12 * Math.PI + 0.2
      const { azimuth, polar } = viewAngles(normal, start)
      expect(Math.abs(azimuth - start)).toBeLessThanOrEqual(Math.PI)
      expect(new Vector3().setFromSphericalCoords(1, polar, azimuth).distanceTo(normal)).toBeLessThan(0.001)
    }
    expect(edges.size).toBe(48)
    expect([...edges.values()].every(n => n === 2)).toBe(true)

    // Top and bottom views snap to the nearest 90° cardinal azimuth instead of spinning back to 0.
    const topFromRight = viewAngles(new Vector3(0, 1, 0), 12 * Math.PI + Math.PI / 2 + 0.1)
    expect(topFromRight.azimuth).toBeCloseTo(12 * Math.PI + Math.PI / 2)
    expect(Math.abs(topFromRight.azimuth - (12 * Math.PI + Math.PI / 2 + 0.1))).toBeLessThanOrEqual(Math.PI / 4)

    const bottomFromBack = viewAngles(new Vector3(0, -1, 0), -6 * Math.PI + Math.PI - 0.15)
    expect(bottomFromBack.azimuth).toBeCloseTo(-5 * Math.PI)
  })

  it('snaps within magnetic cone and exits cleanly outside threshold', () => {
    const regions = cubeRegions()
    const nearFront = snapDirection(0.05, Math.PI / 2 - 0.04, regions)
    expect(nearFront?.name).toBe('Frente')

    const nearCorner = snapDirection(Math.PI / 4 + 0.03, Math.acos(1 / Math.sqrt(3)) - 0.02, regions)
    expect(nearCorner?.name).toBe('Direita · Cima · Frente')

    // Pulled clearly away from Frente (> 8°): does not stick.
    const pulledAway = snapDirection(0.26, Math.PI / 2 - 0.19, regions)
    expect(pulledAway).toBeNull()
  })

  it('resolves overlapping small targets by proximity without capturing empty space', () => {
    const candidates: ProjectedRegion[] = [
      {
        index: 0,
        kind: 'face',
        polygon: [[-20, -20], [20, -20], [20, 20], [-20, 20]],
        center: [0, 0],
      },
      {
        index: 1,
        kind: 'corner',
        polygon: [[20, -20], [27, -20], [20, -27]],
        center: [22.3, -22.3],
      },
    ]
    // Center of face hits face.
    expect(pickRegionByProximity(0, 0, candidates, false)).toBe(0)
    // Inside corner hits corner.
    expect(pickRegionByProximity(22, -22, candidates, false)).toBe(1)
    // Just outside tiny corner (within touch expansion) prefers corner.
    expect(pickRegionByProximity(28, -24, candidates, true)).toBe(1)
    // Far empty space returns -1 so canvas underneath receives gestures.
    expect(pickRegionByProximity(60, 60, candidates, true)).toBe(-1)
  })
})

describe('setupGizmo', () => {
  it('keeps controls outside the capture canvas and hides them in plan mode', () => {
    const { parent, callbacks, renderer, controls, camera, world } = createWorld()
    const home = vi.fn(async () => {})
    const cleanup = setupGizmo(world, home)
    const host = parent.lastElementChild as HTMLElement
    const root = host.shadowRoot!
    expect(root.querySelectorAll('polygon')).toHaveLength(26)
    root.querySelector('[aria-label="Direita · Frente"]')!.dispatchEvent(new MouseEvent('click'))
    expect(controls.rotateTo).toHaveBeenCalledWith(Math.PI / 4, Math.PI / 2, true)
    root.querySelector('[aria-label="Vista à direita"]')!.dispatchEvent(new MouseEvent('click'))
    expect(controls.rotateTo).toHaveBeenLastCalledWith(Math.PI / 2, Math.PI / 2, true)
    root.querySelector('[aria-label="Enquadrar na vista inicial"]')!.dispatchEvent(new MouseEvent('click'))
    expect(home).toHaveBeenCalledOnce()
    camera.mode.id = 'Plan'
    callbacks.forEach(fn => fn())
    expect(host.hidden).toBe(true)
    expect(renderer.three.render).not.toHaveBeenCalled()
    cleanup()
    expect(callbacks.size).toBe(0)
    expect(parent.children).toHaveLength(1)
  })

  it('switches palette automatically between light and dark studio backgrounds', () => {
    const { parent, callbacks, scene, world } = createWorld(new Color(0xe9eeeb))
    const cleanup = setupGizmo(world, async () => {})
    const root = (parent.lastElementChild as HTMLElement).shadowRoot!
    const panel = root.querySelector('svg')!
    const front = root.querySelector('[aria-label="Frente"]') as SVGPolygonElement

    expect(panel.dataset.theme).toBe('light')
    const lightFill = front.getAttribute('fill')

    scene.three.background = new Color(0x151e29)
    callbacks.forEach(fn => fn())

    expect(panel.dataset.theme).toBe('dark')
    const darkFill = front.getAttribute('fill')
    expect(darkFill).not.toBe(lightFill)
    expect(darkFill).toMatch(/^hsl\(212, 24%, [1-4]\d/)
    cleanup()
  })

  it('supports keyboard navigation, double-click face framing, and optional angular snap', async () => {
    const { parent, controls, world } = createWorld()
    const home = vi.fn(async () => {})
    const frame = vi.fn(async () => {})
    let snapEnabled = true
    const cleanup = setupGizmo(world, { home, frame, snap: () => snapEnabled })
    const root = (parent.lastElementChild as HTMLElement).shadowRoot!
    const panel = root.querySelector('svg')!
    const front = root.querySelector('[aria-label="Frente"]') as SVGPolygonElement

    // Single click rotates without framing.
    front.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(frame).not.toHaveBeenCalled()

    // Double click on a face aligns and frames.
    front.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await vi.waitFor(() => expect(frame).toHaveBeenCalledOnce())

    // Keyboard ArrowLeft / ArrowUp / Home work from the gizmo.
    controls.rotateTo.mockClear()
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    expect(controls.rotateTo).toHaveBeenCalledWith(Math.PI / 4, Math.PI / 2, true)
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    expect(home).toHaveBeenCalledOnce()

    // Hidden back face is removed from tab order.
    const back = root.querySelector('[aria-label="Trás"]') as SVGPolygonElement
    expect(back.getAttribute('tabindex')).toBe('-1')
    expect(front.getAttribute('tabindex')).toBe('0')

    // Optional snap on cube drag release aligns when within cone, and stays free when disabled.
    controls.azimuthAngle = 0
    controls.polarAngle = Math.PI / 2
    controls.rotateTo.mockClear()
    const PointerEvt = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
    front.dispatchEvent(new PointerEvt('pointerdown', {
      bubbles: true, button: 0, clientX: 50, clientY: 50, isPrimary: true, pointerId: 1, pointerType: 'mouse',
    } as PointerEventInit))
    panel.dispatchEvent(new PointerEvt('pointermove', {
      bubbles: true, clientX: 45, clientY: 50, pointerId: 1, pointerType: 'mouse',
    } as PointerEventInit))
    panel.dispatchEvent(new PointerEvt('pointerup', {
      bubbles: true, clientX: 45, clientY: 50, pointerId: 1, pointerType: 'mouse',
    } as PointerEventInit))
    // 5px drag = 0.075 rad from Frente -> snaps back to exact Frente (0, PI/2).
    expect(controls.rotateTo).toHaveBeenLastCalledWith(0, Math.PI / 2, true)

    snapEnabled = false
    controls.azimuthAngle = 0
    controls.polarAngle = Math.PI / 2
    controls.rotateTo.mockClear()
    front.dispatchEvent(new PointerEvt('pointerdown', {
      bubbles: true, button: 0, clientX: 50, clientY: 50, isPrimary: true, pointerId: 2, pointerType: 'mouse',
    } as PointerEventInit))
    panel.dispatchEvent(new PointerEvt('pointermove', {
      bubbles: true, clientX: 45, clientY: 50, pointerId: 2, pointerType: 'mouse',
    } as PointerEventInit))
    panel.dispatchEvent(new PointerEvt('pointerup', {
      bubbles: true, clientX: 45, clientY: 50, pointerId: 2, pointerType: 'mouse',
    } as PointerEventInit))
    // Without snap, stays at dragged azimuth (0.075 rad).
    expect(controls.rotateTo).toHaveBeenLastCalledWith(0.075, Math.PI / 2, false)

    cleanup()
  })
})
