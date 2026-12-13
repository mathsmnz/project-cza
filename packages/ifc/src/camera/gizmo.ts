import { Quaternion, Vector3 } from 'three'
import type { Context } from '../internal/context'
import { cubeRegions, viewAngles } from './cube'

function svg<K extends keyof SVGElementTagNameMap>(tag: K, parent: Element, attributes: Record<string, string> = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value)
  parent.append(element)
  return element
}

export function setupGizmo(world: Context['world'], home: () => Promise<void>) {
  const renderer = world.renderer
  const parent = renderer?.three.domElement.parentElement
  if (!parent || !renderer) return () => {}
  // Sibling of the WebGL canvas so that only painted targets intercept gestures.
  const host = document.createElement('div')
  host.style.cssText = 'position:absolute;top:8px;right:8px;width:min(166px,36%,32vh);pointer-events:none;user-select:none'
  const root = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = `
    svg { display:block; width:100%; overflow:visible; font:600 10px Arial,sans-serif }
    [role=button] { pointer-events:all; cursor:pointer; outline:none; touch-action:none }
    polygon { stroke:#8093a5; stroke-width:.85; stroke-linejoin:round }
    [role=button]:is(:hover,:focus-visible) { fill:#85d5ff; stroke:#0874bb }
    text { pointer-events:none; text-anchor:middle; dominant-baseline:central; fill:#23394d }
    .axes text { font-size:11px; stroke:white; stroke-width:2.5; paint-order:stroke }
    .dragging polygon { cursor:grabbing; pointer-events:all }
  `
  root.append(style)
  parent.append(host)
  const panel = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  root.append(panel)
  panel.setAttribute('viewBox', '0 0 166 166')
  panel.setAttribute('aria-label', 'Orientação do modelo')
  panel.setAttribute('role', 'group')
  const { controls } = world.camera

  function button(element: SVGElement, name: string, action: () => void) {
    element.setAttribute('role', 'button')
    element.setAttribute('aria-label', name)
    element.setAttribute('tabindex', '0')
    svg('title', element).textContent = name
    element.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        action()
      }
    })
    element.addEventListener('click', () => { if (!dragged) action() })
  }

  const reset = svg('g', panel, { fill: '#f5f8fc', stroke: '#9aabb9' })
  svg('circle', reset, { cx: '18', cy: '18', r: '14' })
  svg('path', reset, { d: 'M10 17l8-7 8 7 M12 16v9h4v-6h4v6h4v-9', fill: 'none',
    stroke: '#31485c', 'stroke-width': '1.7', 'stroke-linejoin': 'round' })
  button(reset, 'Enquadrar na vista inicial', home)

  const cube = svg('g', panel, { transform: 'translate(85 78)' })
  function align(direction: Vector3) {
    const { azimuth, polar } = viewAngles(direction, controls.azimuthAngle)
    void controls.rotateTo(azimuth, polar, true)
  }
  const regions = cubeRegions().map(region => {
    const polygon = svg('polygon', cube)
    button(polygon, region.name, () => align(region.normal))
    const label = region.face ? svg('text', cube) : null
    if (label) {
      label.textContent = region.name.toUpperCase()
      if (region.name.length >= 7) {
        label.setAttribute('textLength', '41')
        label.setAttribute('lengthAdjust', 'spacingAndGlyphs')
      }
    }
    return { ...region, polygon, label }
  })

  const arrows = svg('g', cube, { fill: '#52677b', stroke: '#f5f8fc', 'stroke-width': '1' })
  const neighbors = ['acima', 'à direita', 'abaixo', 'à esquerda'].map((name, i) => {
    const arrow = svg('path', arrows, {
      d: 'M-10 -45 L0 -56 L10 -45 Z', transform: `rotate(${i * 90})`,
    })
    const direction = new Vector3()
    button(arrow, 'Vista ' + name, () => align(direction))
    return direction
  })

  const triad = svg('g', panel, { class: 'axes', transform: 'translate(32 132)' })
  const axes = ['#b52e3d', '#207441', '#245dbb'].map((color, i) => {
    const line = svg('line', triad, { stroke: color, 'stroke-width': '2', 'stroke-linecap': 'round' })
    const label = svg('text', triad)
    label.style.fill = color
    label.textContent = 'XYZ'[i]
    return { direction: new Vector3().setComponent(i, 1), line, label }
  })

  let drag: { id: number; x: number; y: number; azimuth: number; polar: number } | undefined
  let dragged = false
  panel.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return
    dragged = false
    if (!(e.target instanceof SVGPolygonElement)) return
    e.target.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, azimuth: controls.azimuthAngle, polar: controls.polarAngle }
  })
  panel.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    if (!dragged && Math.hypot(dx, dy) < 4) return
    dragged = true
    panel.classList.add('dragging')
    void controls.rotateTo(drag.azimuth - dx * 0.015, drag.polar - dy * 0.015, false)
  })
  panel.addEventListener('lostpointercapture', e => {
    if (drag?.id !== e.pointerId) return
    drag = undefined
    panel.classList.remove('dragging')
  })

  const rotation = new Quaternion()
  const last = new Quaternion(0, 0, 0, 0)
  const project = (p: Vector3) => p.clone().applyQuaternion(rotation)
  const scale = 37
  function draw() {
    const plan = world.camera.mode.id === 'Plan'
    if (host.hidden !== plan) host.hidden = plan
    if (plan) return
    world.camera.three.getWorldQuaternion(rotation).invert()
    if (last.equals(rotation)) return
    last.copy(rotation)
    const aligned = regions.find(r => r.face && project(r.normal).z > 0.99999 &&
      project(r.up).y > 0.99999)
    arrows.style.display = aligned ? '' : 'none'
    if (aligned) {
      neighbors[0].copy(aligned.up)
      neighbors[1].copy(aligned.right)
      neighbors[2].copy(aligned.up).negate()
      neighbors[3].copy(aligned.right).negate()
    }
    for (const { normal, vertices, polygon, label, up, right } of regions) {
      const n = project(normal)
      const visible = n.z > 0.001
      polygon.style.display = visible ? '' : 'none'
      if (label) label.style.display = n.z > 0.24 ? '' : 'none'
      if (!visible) continue
      polygon.setAttribute('points', vertices.map(vertex => {
        const p = project(vertex)
        return `${p.x * scale},${-p.y * scale}`
      }).join(' '))
      const light = 79 + 13 * n.z + 7 * n.y - 5 * n.x
      polygon.setAttribute('fill', `hsl(209, 30%, ${Math.min(light, 98)}%)`)
      if (label) {
        const r = project(right)
        const u = project(up)
        if (r.x < 0) {
          r.negate()
          u.negate()
        }
        // Keep labels readable on foreshortened faces.
        const stretch = Math.min(1.7, 1 / Math.hypot(u.x, u.y))
        label.setAttribute('transform', `matrix(${r.x} ${-r.y} ${-u.x * stretch} ${u.y * stretch} ${scale*n.x} ${-scale*n.y})`)
      }
    }
    for (const { direction, label, line } of axes) {
      const { x, y } = project(direction)
      line.setAttribute('x2', String(x * 20))
      line.setAttribute('y2', String(-y * 20))
      label.style.display = Math.hypot(x, y) < 0.35 ? 'none' : ''
      label.setAttribute('x', String(x * 28))
      label.setAttribute('y', String(-y * 28))
    }
  }
  renderer.onAfterUpdate.add(draw)
  draw()
  return () => {
    renderer.onAfterUpdate.remove(draw)
    host.remove()
  }
}
