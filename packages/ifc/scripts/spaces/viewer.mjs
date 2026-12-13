import * as OBC from '@thatopen/components'
import wasm from 'web-ifc/web-ifc.wasm?url'
import {
  createIfcViewer,
  reinforcedEntityExclusions,
  architecturalEntityExclusions,
} from '../../src/core/index.ts'
import {
  createCameraControls,
  targetFromSpaceRegion,
} from '../../src/camera/index.ts'
import { createPlanControls } from '../../src/plans/index.ts'
import { createPresentationControls } from '../../src/presentation/index.ts'
import { contextOf } from '../../src/internal/context.ts'
import { createSpaceAnalysis, getSpaceStoreys } from '../../src/spaces/index.ts'
import fixture from '../../src/spaces/farroupilha.json'
import { verifyScene } from './verify-scene.mjs'

const $ = (id) => document.getElementById(id)
const query = new URLSearchParams(location.search)
const verify = query.has('verify')
const editor = query.get('profile') === 'editor'
$('profile').value = editor ? 'editor' : 'customer'
$('profile').onchange = () =>
  (location.search = '?profile=' + $('profile').value)
const viewer = createIfcViewer(
  editor
    ? { excludedCategories: architecturalEntityExclusions }
    : { excludedCategories: reinforcedEntityExclusions, bounds: 'all' },
)
const ctx = contextOf(viewer)
const camera = createCameraControls(viewer, { architectViews: editor })
const plans = createPlanControls(viewer)
if (!editor) createPresentationControls(viewer)
const analysis = createSpaceAnalysis(viewer)
const loader = ctx.components.get(OBC.IfcLoader)
loader.settings.autoSetWasm = false
loader.settings.customLocateFileHandler = () => wasm
const report = (message) => ($('output').textContent = message)
const tick = () => new Promise((resolve) => requestAnimationFrame(resolve))
const actions = ['frame', 'enter', 'back', 'home']
let busy = false,
  rooms = [],
  selected
function refresh() {
  $('frame').disabled = busy || !selected?.footprints.length
  $('enter').hidden = !selected?.views.some((v) => v.kind === 'interior')
  $('enter').disabled = busy
  $('back').disabled = busy || !camera.canGoBack.value
  $('home').disabled = busy || !rooms.length
}
function select(room) {
  if (busy) return
  selected = room
  for (const button of $('rooms').children)
    button.setAttribute('aria-pressed', String(button.dataset.id === room.id))
  for (const shape of $('map').querySelectorAll('path'))
    shape.classList.toggle('selected', shape.dataset.id === room.id)
  $('map')
    .querySelectorAll('circle,line')
    .forEach((el) => el.remove())
  const view = room.views.find((v) => v.kind === 'interior')
  const svg = $('map').querySelector('svg')
  if (view && svg) {
    const [x, , z] = view.eye,
      [u, , v] = view.target
    svg.insertAdjacentHTML(
      'beforeend',
      `<line x1="${x}" y1="${z}" x2="${u}" y2="${v}"/><circle cx="${x}" cy="${z}" r=".12"/>`,
    )
  }
  $('doors').replaceChildren()
  for (const link of room.links) {
    const neighbor = rooms.find((r) => r.id === link.to)
    const button = document.createElement('button')
    button.disabled = !neighbor
    button.textContent =
      'Porta #' +
      link.doorId +
      ' → ' +
      (neighbor?.name ?? (link.kind === 'external' ? 'Exterior' : 'Incerta'))
    button.onclick = () => select(neighbor)
    $('doors').append(button)
  }
  report(room.warnings.join('\n'))
  refresh()
}
function populate(result) {
  rooms = result.regions
  selected = undefined
  $('map').replaceChildren()
  $('rooms').replaceChildren()
  $('doors').replaceChildren()
  const points = rooms.flatMap((r) => r.footprints.flatMap((f) => f.outer))
  if (points.length) {
    const x = points.map((p) => p[0]),
      z = points.map((p) => p[1])
    const box = [
      Math.min(...x) - 0.1,
      Math.min(...z) - 0.1,
      Math.max(...x) - Math.min(...x) + 0.2,
      Math.max(...z) - Math.min(...z) + 0.2,
    ]
    $('map').innerHTML =
      '<svg viewBox="' +
      box.join(' ') +
      '" aria-label="Planta dos ambientes"></svg>'
  }
  for (const room of rooms) {
    const button = document.createElement('button')
    button.dataset.id = room.id
    button.textContent = room.name ?? room.id
    const area = document.createElement('span')
    if (room.area)
      area.textContent =
        (room.area.source === 'estimated' ? '≈ ' : '') +
        room.area.m2.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) +
        ' m²'
    button.append(area)
    button.onclick = () => select(room)
    $('rooms').append(button)
    for (const f of room.footprints) {
      const path = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path',
      )
      path.dataset.id = room.id
      path.setAttribute('fill-rule', 'evenodd')
      path.setAttribute(
        'd',
        [f.outer, ...f.holes].map((r) => 'M' + r.join('L') + 'Z').join(''),
      )
      path.onclick = button.onclick
      $('map').firstChild.append(path)
    }
  }
  if (rooms.length) select(rooms[0])
  else {
    refresh()
    report(result.warnings.join('\n') || 'Nenhum ambiente localizado.')
  }
}
async function navigate(action) {
  if (busy || $(action).disabled) return
  busy = true
  refresh()
  try {
    if (action === 'home') await camera.goHome()
    else if (action === 'back') await camera.goBack()
    else {
      const mode = action === 'enter' ? 'interior' : 'overview'
      await camera.focusTarget(targetFromSpaceRegion(selected, mode))
    }
    await tick()
  } finally {
    busy = false
    refresh()
  }
}
for (const action of actions)
  $(action).onclick = () => navigate(action).catch((e) => report(String(e)))
async function run() {
  await viewer.initialize($('scene'))
  const bytes = await (await fetch('/base.ifc')).arrayBuffer()
  await viewer.load(bytes, fixture.model)
  const storeys = await getSpaceStoreys(viewer)
  const plan = plans.plans.value[0]
  const floor = storeys.find((s) => s.planId === plan?.id)
  if (!floor)
    throw Error(
      'Planta sem correspondência IFC ' + JSON.stringify({ plan, storeys }),
    )
  $('floor').textContent = floor.name
  report('Analisando ambientes…')
  analysis.analyze({
    model: fixture.model,
    storeyId: floor.storeyId,
    revision: '0bf1c8da',
    bytes,
  })
  const start = performance.now()
  while (
    analysis.state.value.status === 'loading' &&
    performance.now() - start < 30000
  )
    await tick()
  const result = analysis.state.value
  populate(result)
  if (!verify) return
  if (result.status !== 'success') throw Error(JSON.stringify(result.warnings))
  const checks = await verifyScene(ctx, rooms, fixture, select, navigate)
  const models = await (await fetch('/models.json')).json()
  if (models.length) await benchmark(models)
  return { profile: $('profile').value, storey: floor, ...checks }
}
async function benchmark(models) {
  for (const file of ['base.ifc', ...models]) {
    const bytes = await (await fetch('/' + file)).arrayBuffer()
    await viewer.load(bytes, file)
    if (analysis.state.value.status !== 'idle')
      throw Error('Estado anterior ao trocar para ' + file)
    const storeys = await getSpaceStoreys(viewer)
    if (!storeys.length) throw Error('Sem pavimento em ' + file)
    for (const floor of storeys) {
      if (!plans.plans.value.some((p) => p.id === floor.planId))
        throw Error('Sem planta em ' + file)
      const request = {
        model: file,
        storeyId: floor.storeyId,
        revision: file,
        bytes,
      }
      const start = performance.now()
      analysis.analyze(request)
      let frames = 0
      while (
        analysis.state.value.status === 'loading' &&
        performance.now() - start < 15000
      ) {
        await tick()
        frames++
      }
      const elapsed = performance.now() - start
      const result = analysis.state.value
      if (
        result.model !== file ||
        result.storeyId !== floor.storeyId ||
        !['partial', 'success', 'empty'].includes(result.status)
      )
        throw Error(file + ' ' + result.warnings)
      const hit = performance.now()
      analysis.analyze(request)
      const cached = performance.now() - hit
      if (analysis.state.value.status !== result.status)
        throw Error('Cache ausente em ' + file)
      const row = [
        file.slice(0, 8),
        floor.storeyId,
        result.regions.length,
        result.status,
        Math.round(elapsed),
        +cached.toFixed(2),
        frames,
        Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
      ]
      await fetch('/sample', { method: 'POST', body: row.join(' ') })
    }
  }
}
if (verify) {
  const hold = document.createElement('img')
  hold.hidden = true
  hold.src = '/wait'
  document.body.append(hold)
}
run()
  .then((result) => {
    if (verify) finish('OK ' + JSON.stringify(result))
  })
  .catch((error) => finish('ERRO ' + error + ' ' + error.stack?.slice(0, 600)))
function finish(message) {
  report(
    message.startsWith('OK ')
      ? 'Validação concluída · 4 ambientes e 5 portas'
      : message,
  )
  if (verify) fetch('/result', { method: 'POST', body: message })
}
