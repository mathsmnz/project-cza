import { afterEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { setupGizmo } from '../src/camera/gizmo'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('never draws the gizmo from pointer events while capture pauses world updates', () => {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('document', { createElement: () => ({
    getContext: () => ({ fillRect() {}, fillText() {} }),
  }) })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const canvas = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  })
  const renderer = {
    domElement: canvas, autoClear: true,
    getSize: (value: THREE.Vector2) => value.set(900, 600),
    getPixelRatio: () => 2,
    clearDepth: vi.fn(), setScissorTest: vi.fn(), setScissor: vi.fn(),
    setViewport: vi.fn(), render: vi.fn(),
  }
  const callbacks = new Set<() => void>()
  const world = {
    enabled: true,
    renderer: { three: renderer, onAfterUpdate: {
      add: (fn: () => void) => callbacks.add(fn),
      remove: (fn: () => void) => callbacks.delete(fn),
    } },
    camera: { three: new THREE.PerspectiveCamera(), controls: {} },
  }
  const cleanup = setupGizmo(world as any)
  const update = () => { if (world.enabled) callbacks.forEach(fn => fn()) }
  const move = (x: number, y: number) => canvas.dispatchEvent(
    Object.assign(new Event('mousemove'), { clientX: x, clientY: y }),
  )
  try {
    update()
    expect(renderer.render).toHaveBeenCalledTimes(1)
    expect(renderer.setViewport).toHaveBeenCalledWith(690, 390, 180, 180)
    renderer.render.mockClear()
    world.enabled = false
    move(20, 500) // outside the gizmo, formerly rendered it over the entire canvas
    const raycast = vi.spyOn(THREE.Raycaster.prototype, 'intersectObject')
    raycast.mockReturnValue([{ faceIndex: 0, point: new THREE.Vector3() }] as any)
    move(740, 100) // highlight a face
    raycast.mockReturnValue([])
    move(740, 100) // clear the highlight
    update()
    expect(renderer.render).not.toHaveBeenCalled()
    world.enabled = true
    update()
    expect(renderer.render).toHaveBeenCalledTimes(1)
    expect(renderer.setViewport).toHaveBeenLastCalledWith(0, 0, 900, 600)
  } finally { cleanup() }
  expect(callbacks.size).toBe(0)
})
