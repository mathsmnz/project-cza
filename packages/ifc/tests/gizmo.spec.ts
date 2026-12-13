// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { setupGizmo } from '../src/camera/gizmo'
import { cubeRegions, viewAngles } from '../src/camera/cube'

it('provides 26 distinct views and a closed bevel mesh', () => {
  const regions = cubeRegions()
  expect(regions.filter(r => r.face)).toHaveLength(6)
  expect(regions.filter(r => r.vertices.length === 3)).toHaveLength(8)
  expect(new Set(regions.map(r => r.normal.toArray().join()))).toHaveLength(26)
  const edges = new Map<string, number>()
  for (const { vertices, normal } of regions) {
    vertices.forEach((v, i) => {
      const next = vertices[(i + 1) % vertices.length]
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
})

it('keeps controls outside the capture canvas and hides them in plan mode', () => {
  const parent = document.createElement('div')
  const domElement = document.createElement('canvas')
  parent.append(domElement)
  const callbacks = new Set<() => void>()
  const renderer = { three: { domElement, render: vi.fn() }, onAfterUpdate: {
    add: (fn: () => void) => callbacks.add(fn),
    remove: (fn: () => void) => callbacks.delete(fn),
  } }
  const controls = { azimuthAngle: 0, rotateTo: vi.fn() }
  const camera = { three: new PerspectiveCamera(), controls, mode: { id: 'Orbit' } }
  const home = vi.fn()
  const cleanup = setupGizmo({ renderer, camera } as unknown as Parameters<typeof setupGizmo>[0], home)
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
