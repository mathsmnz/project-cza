import * as THREE from 'three'
import * as OBCF from '@thatopen/components-front'
import * as IFC from 'web-ifc'
import type { Fragment, FragmentIdMap } from '@thatopen/fragments'
import type { IfcViewer } from '../core/index'
import { contextOf } from '../internal/context'
import { signal } from '../internal/signal'
import { assessHorizontalRegularity, layoutDimensions, orientedBounds, type DimensionLine, type DimensionValue, type ScreenPoint } from './geometry'
import { indexElementQuantities, isQuantityCompatible, type ElementQuantities } from './quantities'

export type { DimensionLine, ScreenPoint } from './geometry'
export type { ElementQuantities } from './quantities'
export { assessHorizontalRegularity, horizontalHullArea } from './geometry'
export { indexElementQuantities, isQuantityCompatible } from './quantities'
type ElementKind = 'Parede' | 'Laje' | 'Porta' | 'Janela'
type Endpoint = { point: THREE.Vector3; snapped: boolean }
type Selection = {
  id: number
  kind: ElementKind
  bounds: ReturnType<typeof orientedBounds>
  values: DimensionValue[]
  area?: { value: number; approximate: boolean }
  irregular?: boolean
}
export interface SelectedElementTarget {
  id: number
  kind: ElementKind
  target: [number, number, number]
  bounds: { min: [number, number, number]; max: [number, number, number] }
  wallNormal?: [number, number, number]
}
export interface DimensionOverlay {
  dimensions: readonly DimensionLine[]
  selection: {
    id: number
    kind: ElementKind
    values: readonly DimensionValue[]
    area?: { value: number; approximate: boolean }
    irregular?: boolean
  } | null
  endpoints: readonly ScreenPoint[]
  snap: ScreenPoint | null
  distance: { value: number; label: ScreenPoint | null; horizontal: boolean; snapped: boolean } | null
}

const categories = {
  Parede: ['IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCWALLELEMENTEDCASE'],
  Laje: ['IFCSLAB', 'IFCSLABSTANDARDCASE', 'IFCSLABELEMENTEDCASE'],
  Porta: ['IFCDOOR', 'IFCDOORSTANDARDCASE'],
  Janela: ['IFCWINDOW', 'IFCWINDOWSTANDARDCASE'],
} satisfies Record<ElementKind, string[]>
const prefix: Record<string, number> = { MILLI: 0.001, CENTI: 0.01, DECI: 0.1, KILO: 1000 }
const empty = (): DimensionOverlay => ({ dimensions: [], selection: null, endpoints: [], snap: null, distance: null })

export function createDimensionControls(viewer: IfcViewer) {
  const ctx = contextOf(viewer)
  const overlay = signal<DimensionOverlay>(empty())
  const selectedTarget = signal<SelectedElementTarget | null>(null)
  const measuring = signal(false)
  const snapping = signal(true)
  const ready = () => viewer.state.value.status === 'ready'
  const kinds = new Map<number, ElementKind>()
  const fragments = new Map<THREE.Object3D, Fragment>()
  let elementQuantities = new Map<number, ElementQuantities>()
  const raycaster = new THREE.Raycaster()
  const cursor = new THREE.Vector2()
  const instanceMatrix = new THREE.Matrix4()
  const projection = new THREE.Vector3()
  const reusablePoint = new THREE.Vector3()
  const geometryVertices = new WeakMap<THREE.BufferGeometry, THREE.Vector3[]>()
  const cameraMatrix = new THREE.Matrix4()
  const projectionMatrix = new THREE.Matrix4()
  let canvas: HTMLCanvasElement
  let selection: Selection | null = null
  let endpoints: Endpoint[] = []
  let snap: Endpoint | null = null
  let horizontal = false
  let dirty = true
  let width = 0
  let height = 0
  let version = 0
  let lengthScale: number | undefined
  let hoverFrame = 0
  let hoverEvent: PointerEvent | null = null
  let gesture: { id: number; x: number; y: number } | null = null
  const activePointers = new Set<number>()

  function fragmentVertices(fragment: Fragment, instance: number) {
    const geometry = fragment.mesh.geometry
    let local = geometryVertices.get(geometry)
    if (!local) {
      const position = geometry.getAttribute('position')
      if (!position) return []
      local = []
      const seen = new Set<string>()
      for (let index = 0; index < position.count; index++) {
        reusablePoint.fromBufferAttribute(position, index)
        const key = reusablePoint.toArray().map(value => Math.round(value * 10000)).join(',')
        if (seen.has(key)) continue
        seen.add(key)
        local.push(reusablePoint.clone())
      }
      geometryVertices.set(geometry, local)
    }
    fragment.mesh.getMatrixAt(instance, instanceMatrix)
    instanceMatrix.premultiply(fragment.mesh.matrixWorld)
    return local.map(vertex => vertex.clone().applyMatrix4(instanceMatrix))
  }

  function upwardSurfaceArea(fragment: Fragment, instance: number) {
    const geometry = fragment.mesh.geometry
    const position = geometry.getAttribute('position')
    if (!position) return 0
    fragment.mesh.getMatrixAt(instance, instanceMatrix)
    instanceMatrix.premultiply(fragment.mesh.matrixWorld)
    const index = geometry.getIndex()
    const count = index ? index.count : position.count
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const c = new THREE.Vector3()
    const ab = new THREE.Vector3()
    const ac = new THREE.Vector3()
    const normal = new THREE.Vector3()
    let area = 0
    for (let i = 0; i + 2 < count; i += 3) {
      const ia = index ? index.getX(i) : i
      const ib = index ? index.getX(i + 1) : i + 1
      const ic = index ? index.getX(i + 2) : i + 2
      a.fromBufferAttribute(position, ia).applyMatrix4(instanceMatrix)
      b.fromBufferAttribute(position, ib).applyMatrix4(instanceMatrix)
      c.fromBufferAttribute(position, ic).applyMatrix4(instanceMatrix)
      ab.subVectors(b, a)
      ac.subVectors(c, a)
      normal.crossVectors(ab, ac)
      const twice = normal.length()
      if (twice < 1e-8) continue
      if (normal.y / twice > 0.7) {
        area += Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) * 0.5
      }
    }
    return area
  }

  function sectionHeight() {
    if (!ctx.components.get(OBCF.Plans).currentPlan) return undefined
    const plane = ctx.world.renderer?.clippingPlanes.find(plane => plane.normal.y < -0.99)
    return plane ? -plane.constant / plane.normal.y : Infinity
  }

  function project(point: THREE.Vector3) {
    projection.copy(point).project(ctx.world.camera.three)
    if (Math.abs(projection.z) > 1) return undefined
    return { x: (projection.x + 1) * width / 2, y: (1 - projection.y) * height / 2 }
  }

  function draw() {
    if (!dirty && !selection && !endpoints.length && !snap) return
    const camera = ctx.world.camera.three
    if (!dirty && width === canvas.clientWidth && height === canvas.clientHeight &&
      cameraMatrix.equals(camera.matrixWorld) && projectionMatrix.equals(camera.projectionMatrix)) return
    dirty = false
    width = canvas.clientWidth
    height = canvas.clientHeight
    cameraMatrix.copy(camera.matrixWorld)
    projectionMatrix.copy(camera.projectionMatrix)
    const [first, second] = endpoints.map(endpoint => endpoint.point)
    const pointsOnScreen = endpoints.flatMap(({ point }) => project(point) ?? [])
    overlay.value = {
      dimensions: selection ? layoutDimensions(selection.bounds, selection.values, project, width, height, sectionHeight()) : [],
      selection: selection
        ? {
            id: selection.id,
            kind: selection.kind,
            values: selection.values,
            area: selection.area,
            irregular: selection.irregular,
          }
        : null,
      endpoints: pointsOnScreen,
      snap: snap ? project(snap.point) ?? null : null,
      distance: first && second ? {
        value: horizontal ? Math.hypot(first.x - second.x, first.z - second.z) : first.distanceTo(second),
        label: project(first.clone().lerp(second, 0.5)) ?? null,
        horizontal,
        snapped: endpoints.every(endpoint => endpoint.snapped),
      } : null,
    }
  }

  function sectionItems(hit: THREE.Intersection) {
    const map = hit.object.userData.indexFragmentMap as Map<number, FragmentIdMap> | undefined
    return hit.faceIndex == null ? undefined : map?.get(hit.faceIndex)
  }

  function itemAt(hit: THREE.Intersection) {
    const fragment = fragments.get(hit.object)
    if (fragment && hit.instanceId !== undefined) {
      const id = fragment.getItemID(hit.instanceId)
      return id != null && !fragment.hiddenItems.has(id) ? id : undefined
    }
    for (const [key, ids] of Object.entries(sectionItems(hit) ?? {})) {
      const part = ctx.fragments.list.get(key)
      if (!part) continue
      for (const id of ids) if (!part.hiddenItems.has(id)) return id
    }
  }

  const isVisible = (hit: THREE.Intersection) => hit.object.visible && itemAt(hit) !== undefined &&
    (Boolean(sectionItems(hit)) || !ctx.world.renderer?.clippingPlanes.some(plane => plane.distanceToPoint(hit.point) < -0.002))

  function rayTargets() {
    const plan = ctx.components.get(OBCF.Plans).currentPlan
    const fills = plan?.plane.edges.fillMeshes.filter(mesh => mesh.parent && mesh.visible) ?? []
    return [...fragments.keys(), ...fills]
  }
  function cast(x: number, y: number, rect: DOMRect, targets: THREE.Object3D[], far = Infinity) {
    cursor.set(x / rect.width * 2 - 1, 1 - y / rect.height * 2)
    raycaster.setFromCamera(cursor, ctx.world.camera.three)
    raycaster.far = far
    return raycaster.intersectObjects(targets, false).find(isVisible)
  }

  function locate(event: PointerEvent, allowFree: boolean): Endpoint | null {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const targets = rayTargets()
    const hit = cast(x, y, rect, targets)
    if (!snapping.value) return allowFree && hit ? { point: hit.point, snapped: false } : null
    const radius = event.pointerType === 'touch' ? 26 : 16
    const candidates: { point: THREE.Vector3; screen: ScreenPoint; distance: number }[] = []
    const examined = new Set<string>()
    for (const [dx, dy] of [[0, 0], [-radius, 0], [radius, 0], [0, -radius], [0, radius]]) {
      const edge = dx || dy ? cast(x + dx!, y + dy!, rect, targets) : hit
      if (!edge) continue
      const fragment = fragments.get(edge.object)
      const id = itemAt(edge)
      const key = `${edge.object.uuid}:${edge.instanceId ?? edge.faceIndex}`
      if (examined.has(key) || id == null) continue
      examined.add(key)
      const kind = kinds.get(id)
      if (kind !== 'Parede' && kind !== 'Laje') continue
      const isSection = !fragment && edge.object instanceof THREE.Mesh && edge.face
      const vertices = fragment && edge.instanceId !== undefined ? fragmentVertices(fragment, edge.instanceId) : []
      if (isSection && edge.object instanceof THREE.Mesh) {
        const position = edge.object.geometry.getAttribute('position')
        for (const index of [isSection.a, isSection.b, isSection.c]) {
          vertices.push(new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(edge.object.matrixWorld))
        }
      }
      for (const point of vertices) {
        if (!isSection && ctx.world.renderer?.clippingPlanes.some(plane => plane.distanceToPoint(point) < -0.002)) continue
        const screen = project(point)
        if (!screen) continue
        const distance = Math.hypot(screen.x - x, screen.y - y)
        if (distance <= radius) candidates.push({ point, screen, distance })
      }
    }
    candidates.sort((a, b) => a.distance - b.distance)
    for (const { point, screen } of candidates.slice(0, 12)) {
      cursor.set(screen.x / rect.width * 2 - 1, 1 - screen.y / rect.height * 2)
      raycaster.setFromCamera(cursor, ctx.world.camera.three)
      const far = raycaster.ray.origin.distanceTo(point) - 0.02
      if (!cast(screen.x, screen.y, rect, targets, Math.max(0, far))) return { point, snapped: true }
    }
    return allowFree && hit ? { point: hit.point, snapped: false } : null
  }

  function clearSelection() {
    version++
    selection = null
    selectedTarget.value = null
    dirty = true
    if (ctx.highlighter.isSetup) ctx.highlighter.clear(ctx.highlighter.config.selectName)
  }

  async function select(event: PointerEvent) {
    clearSelection()
    const current = version
    const rect = canvas.getBoundingClientRect()
    const hit = cast(event.clientX - rect.left, event.clientY - rect.top, rect, rayTargets())
    if (!hit) return
    const id = itemAt(hit)
    if (id == null) return
    const { model, highlighter } = ctx
    const fill = sectionItems(hit) && hit.object instanceof THREE.Mesh ? hit.object : undefined
    const map = fill ? sectionItems(hit)! : model.getFragmentMap([id])
    await highlighter.highlightByID(highlighter.config.selectName, map, true, false, undefined, fill)
    const kind = kinds.get(id)
    if (!kind || current !== version || model !== ctx.model) return
    const properties = await model.getProperties(id)
    if (current !== version || model !== ctx.model) return
    model.updateMatrixWorld(true)
    const vertices = model.items.flatMap(item => [...(item.getInstancesIDs(id) ?? [])].flatMap(instance => fragmentVertices(item, instance)))
    if (!vertices.length) return
    const bounds = orientedBounds(vertices)
    const qty = elementQuantities.get(id)
    const itemDimension = (axis: DimensionValue['axis'], name: string, declaredMeters?: number, rawProperty?: unknown) => {
      const index = { x: 0, y: 1, z: 2 }[axis]
      const geometric = bounds.ranges[index]!.length
      const propRaw = Number(rawProperty)
      const propMeters = lengthScale !== undefined && Number.isFinite(propRaw) && propRaw > 0
        ? propRaw * lengthScale
        : undefined
      const candidate = isQuantityCompatible(declaredMeters, geometric)
        ? declaredMeters
        : isQuantityCompatible(propMeters, geometric)
          ? propMeters
          : undefined
      return { axis, name, value: candidate ?? geometric, approximate: candidate === undefined }
    }

    let values: DimensionValue[]
    let area: { value: number; approximate: boolean } | undefined
    let irregular = false

    if (kind === 'Parede') {
      values = [
        itemDimension('x', 'Comprimento', qty?.length),
        itemDimension('y', 'Altura', qty?.height),
        itemDimension('z', 'Espessura', qty?.width ?? qty?.thickness),
      ]
      if (qty?.area && qty.area > 0.01) area = { value: qty.area, approximate: false }
    } else if (kind === 'Laje') {
      const isRoof = properties?.PredefinedType?.value === 'ROOF'
      const surfaceArea = model.items.reduce((sum, item) => {
        const instances = [...(item.getInstancesIDs(id) ?? [])]
        return sum + instances.reduce((acc, inst) => acc + upwardSurfaceArea(item, inst), 0)
      }, 0)
      const regularity = assessHorizontalRegularity(vertices, bounds, surfaceArea > 0.01 ? surfaceArea : undefined)
      const hasDeclaredPlanDims =
        isQuantityCompatible(qty?.length, bounds.ranges[0]!.length) &&
        isQuantityCompatible(qty?.width, bounds.ranges[2]!.length)
      irregular = !regularity.regular && !hasDeclaredPlanDims
      values = [
        ...(irregular
          ? []
          : [
              itemDimension('x', 'Comprimento', qty?.length),
              itemDimension('z', 'Largura', qty?.width),
            ]),
        ...(isRoof ? [] : [itemDimension('y', 'Espessura', qty?.thickness)]),
      ]
      if (qty?.area && qty.area > 0.01) {
        area = { value: qty.area, approximate: false }
      } else if (surfaceArea > 0.01) {
        area = { value: surfaceArea, approximate: true }
      }
    } else {
      values = [
        itemDimension('x', 'Largura', qty?.width, properties?.OverallWidth?.value),
        itemDimension('y', 'Altura', qty?.height, properties?.OverallHeight?.value),
      ]
      if (qty?.area && qty.area > 0.01) area = { value: qty.area, approximate: false }
    }

    selection = {
      id,
      kind,
      bounds,
      values: values.filter(({ value }) => Number.isFinite(value) && value > 0.005),
      area,
      irregular: irregular || undefined,
    }
    const box = new THREE.Box3().setFromPoints(vertices)
    const center = box.getCenter(new THREE.Vector3())
    const normalAxis = bounds.axes[2]
    selectedTarget.value = {
      id,
      kind,
      target: [center.x, center.y, center.z],
      bounds: {
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
      },
      wallNormal: (kind === 'Parede' || kind === 'Porta' || kind === 'Janela') && normalAxis
        ? [normalAxis.x, normalAxis.y, normalAxis.z]
        : undefined,
    }
    dirty = true
  }

  function clearMeasurement() {
    endpoints = []
    leave()
    measuring.value = false
    dirty = true
  }

  function reset() { clearSelection(); clearMeasurement() }
  function down(event: PointerEvent) {
    activePointers.add(event.pointerId)
    gesture = event.isPrimary && event.button === 0 && activePointers.size === 1
      ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null
    if (gesture && ready() && measuring.value && event.pointerType === 'touch') {
      snap = locate(event, false)
      dirty = true
    }
  }
  function move(event: PointerEvent) {
    if (gesture && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 6) gesture = null
    if (!ready() || !measuring.value || activePointers.size || event.pointerType === 'touch') return
    hoverEvent = event
    if (hoverFrame) return
    hoverFrame = requestAnimationFrame(() => {
      hoverFrame = 0
      const pointer = hoverEvent
      hoverEvent = null
      snap = pointer && ready() && measuring.value && !activePointers.size ? locate(pointer, false) : null
      dirty = true
    })
  }
  function up(event: PointerEvent) {
    activePointers.delete(event.pointerId)
    const start = gesture
    gesture = null
    if (!ready() || !start || start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return
    if (!measuring.value) { void select(event).catch(clearSelection); return }
    const point = locate(event, true)
    if (!point) return
    endpoints.push(point)
    snap = null
    if (endpoints.length === 2) measuring.value = false
    dirty = true
  }
  function leave() {
    if (hoverFrame) cancelAnimationFrame(hoverFrame)
    hoverFrame = 0
    hoverEvent = null
    snap = null
    dirty = true
  }
  function cancel(event: PointerEvent) { activePointers.delete(event.pointerId); gesture = null; leave() }

  ctx.initialized.add(() => {
    const { highlighter, world } = ctx
    const renderer = world.renderer
    if (!renderer) return
    canvas = renderer.three.domElement
    canvas.tabIndex = 0
    highlighter.config.autoHighlightOnClick = false
    highlighter.zoomToSelection = false
    highlighter.colors.set(highlighter.config.selectName, new THREE.Color(0x45b9a1))
    const pointers = new AbortController()
    const options = { signal: pointers.signal }
    canvas.addEventListener('pointerdown', down, options)
    canvas.addEventListener('pointermove', move, options)
    canvas.addEventListener('pointerup', up, { ...options, capture: true })
    canvas.addEventListener('pointercancel', cancel, options)
    canvas.addEventListener('pointerleave', leave, options)
    canvas.addEventListener('keydown', event => {
      if (event.key === 'Escape') reset()
    }, options)
    renderer.onAfterUpdate.add(draw)
    ctx.cleanup.add(() => { leave(); pointers.abort(); renderer.onAfterUpdate.remove(draw) })
  })
  ctx.cleared.add(() => { reset(); kinds.clear(); fragments.clear(); elementQuantities.clear(); lengthScale = undefined; overlay.value = empty() })
  ctx.loaded.add(async () => {
    for (const fragment of ctx.model.items) fragments.set(fragment.mesh, fragment)
    for (const [kind, entities] of Object.entries(categories)) {
      const map = ctx.classifier.find({ entities })
      for (const ids of Object.values(map)) for (const id of ids) kinds.set(id, kind as ElementKind)
    }
    const units = await ctx.model.getAllPropertiesOfType(IFC.IFCSIUNIT)
    const length = Object.values(units ?? {}).find(unit => unit.UnitType?.value === 'LENGTHUNIT' && unit.Name?.value === 'METRE')
    if (length) lengthScale = length.Prefix?.value ? prefix[length.Prefix.value] : 1
    elementQuantities = await indexElementQuantities(ctx.model, lengthScale ?? 1)
  })

  return {
    overlay,
    selectedTarget,
    measuring,
    snapping,
    reset,
    clearSelection,
    clearMeasurement,
    setSnapping(enabled: boolean) { snapping.value = enabled; leave() },
    toggleMeasurement() {
      if (!ready()) return
      if (measuring.value) { clearMeasurement(); return }
      reset()
      horizontal = sectionHeight() !== undefined
      measuring.value = true
    },
  }
}
