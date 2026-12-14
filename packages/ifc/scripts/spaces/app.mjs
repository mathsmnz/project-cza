import { createApp, h, ref } from 'vue'
import '@cza/ui/styles.css'
import Editor from '../../../../apps/editor-cza/src/components/editor/modals/IfcEditor.vue'
import Customer from '../../../../apps/sistema-cza/src/views/EditorView.vue'

const profile = new URLSearchParams(location.search).get('profile')
const editor = profile === 'editor'
const delay = () => new Promise((resolve) => setTimeout(resolve, 100))
async function waitFor(check, label) {
  for (let i = 0; i < 300; i++) {
    const found = check()
    if (found) return found
    await delay()
  }
  throw Error(label + ' ' + document.body.innerText.slice(0, 500))
}
const panel = () => document.querySelector('.spaces')
const ready = () => !panel()?.querySelector('fieldset:disabled')
async function click(label) {
  const button = await waitFor(
    () =>
      Array.from(panel()?.querySelectorAll('button:enabled') ?? []).find((b) =>
        b.textContent.trim().startsWith(label),
      ),
    label,
  )
  button.click()
  await delay()
  await waitFor(ready, label)
}
async function tool(label) {
  const button = await waitFor(
    () =>
      Array.from(document.querySelectorAll('button:enabled')).find(
        (b) => b.textContent.trim() === label,
      ),
    label,
  )
  button.click()
  await delay()
}
// Reference points on Farroupilha in the initial studio view at 1360 × 930.
async function inspectEditor() {
  const canvas = window.testScene.world.renderer.three.domElement
  const rect = canvas.getBoundingClientRect()
  async function point(x, y) {
    for (const type of ['pointerdown', 'pointerup']) {
      canvas.dispatchEvent(
        new PointerEvent(type, {
          isPrimary: true,
          button: 0,
          pointerType: 'mouse',
          pointerId: 1,
          clientX: rect.left + x * rect.width,
          clientY: rect.top + y * rect.height,
        }),
      )
    }
    await delay()
  }
  await point(0.45, 0.78)
  await point(0.62, 0.78)
  await waitFor(
    () => document.querySelector('.dimension-overlay .ruler text'),
    'Distância medida',
  )
  await tool('Limpar medida')
  await point(0.4, 0.657)
  const selected = await waitFor(
    () => document.querySelector('.selected-element'),
    'Elemento',
  )
  await waitFor(
    () => document.querySelector('.dimension-overlay [data-axis]'),
    'Cotas',
  )
  selected.scrollIntoView({ block: 'center' })
  await delay()
  return 'OK ' + selected.innerText
}
async function run() {
  const params = new URLSearchParams(location.search)
  if (params.has('cache') || params.has('naming') || params.has('suggest')) {
    const app = createApp(Editor, {
      mode: 'base-card',
      projectId: 'demo',
      ifcFile: 'base.ifc',
      hasFile: true,
      currentArea: 42,
    })
    app.mount('#app')
    await click('Ambientes')
    const input = await waitFor(
      () => panel()?.querySelector('.edit-name input'),
      'Nome',
    )
    const original = panel().querySelector('.room span').textContent
    if (params.has('suggest')) {
      if (
        input.value !== 'Sala e cozinha' ||
        !panel().innerText.includes('Nome sugerido pelos objetos')
      )
        throw Error('Sugestão ausente')
      await click('Confirmar sugestão')
      await click('Salvar ambientes')
      await waitFor(
        () =>
          window.testArchive && panel().innerText.includes('Ambientes salvos'),
        'Salvar',
      )
      if (Object.values(window.testArchive.names)[0] !== 'Sala e cozinha')
        throw Error('Confirmação ausente')
      return snapshot()
    }
    input.value = 'Sala integrada'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await click('Salvar ambientes')
    await waitFor(
      () =>
        window.testArchive && panel().innerText.includes('Ambientes salvos'),
      'Salvar',
    )
    if (params.has('naming')) return snapshot()
    app.unmount()
    await delay()
    createApp(Customer).mount('#app')
    await waitFor(panel, 'Consumidor')
    const worker = window.Worker
    let calls = 0
    window.Worker = class extends worker {
      constructor(...args) {
        super(...args)
        calls++
      }
    }
    await click('Ambientes')
    await waitFor(
      () => panel()?.innerText.includes('Sala integrada'),
      'Nome salvo',
    )
    if (
      calls ||
      panel().querySelector('input') ||
      panel().querySelector('.room span').textContent !== original
    )
      throw Error('Cache não reutilizado')
    panel().querySelectorAll('.room')[1].click()
    await delay()
    if (!panel().innerText.includes('→ Sala integrada'))
      throw Error('Destino sem nome')
    return (
      (await snapshot()) +
      '\nSem recálculo · níveis ' +
      window.testArchive.floors.length
    )
  }
  if (params.has('sample')) {
    const model = editor
      ? h(Editor, {
          mode: 'base-card',
          displayName: 'Validação de ambientes',
          ifcFile: 'base.ifc',
          projectId: 'demo',
          hasFile: true,
        })
      : h(Customer)
    createApp({ render: () => model }).mount('#app')
    await click('Ambientes')
    await waitFor(
      () =>
        panel()?.querySelector('.room') ||
        /Nenhum ambiente|parcial|possível/.test(panel()?.innerText),
      'Análise',
    )
    const report = await snapshot()
    const count = panel().querySelectorAll('.room').length
    const levels = Array.from(
      document.querySelectorAll('select option'),
      (el) => el.textContent,
    )
    const message = count + ' ambientes · ' + levels.join(', ') + '\n' + report
    return (
      (count && (!params.has('count') || count === Number(params.get('count')))
        ? 'OK '
        : 'ERRO ') + message
    )
  }
  if (editor) {
    const area = ref(42)
    createApp({
      render: () =>
        h(Editor, {
          mode: 'base-card',
          displayName: 'Casa Base',
          ifcFile: 'base.ifc',
          projectId: 'demo',
          hasFile: true,
          currentArea: area.value,
          onAreaCalculated: (value) => {
            area.value = value
          },
        }),
    }).mount('#app')
    await tool('Substituir área')
    if (area.value !== 42) throw Error('Área alterada sem confirmação')
    const dialog = document.querySelector('dialog')
    const windowButtons = dialog.querySelectorAll('header button')
    function windowStyle(button) {
      const style = getComputedStyle(button)
      const icon = getComputedStyle(button.querySelector('svg'))
      return [
        style.width,
        style.height,
        icon.width,
        icon.height,
        icon.strokeWidth,
        icon.stroke,
      ].join()
    }
    if (
      windowButtons.length !== 2 ||
      windowStyle(windowButtons[0]) !== windowStyle(windowButtons[1])
    )
      throw Error('Estilos dos controles de janela')
    const initial = dialog.getBoundingClientRect()
    const toggleWindow = async (label, width, height) => {
      dialog.querySelector(`button[aria-label="${label}"]`).click()
      await waitFor(
        () => dialog.offsetWidth === width && dialog.offsetHeight === height,
        label,
      )
    }
    await toggleWindow('Maximizar janela', innerWidth, innerHeight)
    const theme = dialog.querySelector('[role="switch"]')
    if (location.search.includes('maximized')) {
      theme.click()
      await waitFor(
        () => theme.getAttribute('aria-checked') === 'true',
        'Tema escuro',
      )
      for (let i = 0; i < 6; i++) await delay()
      return 'OK Maximizado · Tema escuro'
    }
    await toggleWindow(
      'Restaurar janela',
      Math.round(initial.width),
      Math.round(initial.height),
    )
    if (location.search.includes('review')) {
      for (let i = 0; i < 6; i++) await delay()
      return 'OK ' + document.querySelector('.area-review').innerText
    }
    await tool('Manter área atual')
    if (area.value !== 42) throw Error('Área alterada após cancelar')
    await tool('Substituir área')
    await tool('Confirmar substituição')
    if (area.value === 42 || area.value <= 0) throw Error('Área não atualizada')
    await tool('Raio X')
    await tool('Desativar raio X')
    await tool('Ocultar cobertura')
    await tool('Restaurar cobertura')
    await tool('Medir distância')
    if (location.search.includes('inspect')) return inspectEditor()
    await tool('Cancelar medição')
    if (!window.testScene.world.scene.three.userData.czaOrientation)
      throw Error('Orientação IFC')
    if (location.search.includes('png'))
      await verifyCapture('Baixar vista em PNG')
  } else createApp(Customer).mount('#app')
  await click('Ambientes')
  await waitFor(
    () => panel()?.querySelectorAll('.room').length === 4,
    '4 ambientes',
  )
  const check = (label) => {
    if (
      !panel()
        .querySelector('.room[aria-pressed=true]')
        ?.textContent.includes(label)
    )
      throw Error(label)
  }
  check('16,33')
  if (panel().querySelectorAll('.floor-map path').length !== 4)
    throw Error('Contornos')
  const standard = getComputedStyle(
    document.querySelector('.cza-viewer-actions .cza-button'),
  )
  for (const button of panel().querySelectorAll('button, summary')) {
    const style = getComputedStyle(button)
    for (const key of [
      'fontFamily',
      'fontSize',
      'fontWeight',
      'minHeight',
      'borderTopWidth',
    ])
      if (style[key] !== standard[key])
        throw Error(button.innerText + ' · ' + key)
  }
  if (location.search.includes('controls')) return snapshot()
  const highlight = () =>
    window.testScene.world.scene.three.getObjectByName('ifc-room-highlight')
  const verifyRoom = () => {
    const active = panel().querySelector('.room[aria-pressed=true]')
    const mark = highlight()
    if (!mark?.children.length || !active?.textContent.includes('7,80'))
      throw Error('Destaque do ambiente no raio X')
  }
  await tool('Raio X')
  const first = highlight()
  panel().querySelectorAll('.room')[1].click()
  await delay()
  verifyRoom()
  if (
    !first ||
    first.parent ||
    first.userData.roomId === highlight().userData.roomId
  )
    throw Error('Troca do destaque')
  if (location.search.includes('global-highlight')) return snapshot()
  await tool('Desativar raio X')
  if (highlight()) throw Error('Destaque residual')
  panel().querySelector('.room').click()
  await delay()
  await click('Enquadrar')
  await click('Isolar')
  if (location.search.includes('isolate')) return snapshot()
  document.querySelector('.theme-toggle').click()
  await delay()
  if (
    !document.querySelector(
      editor ? '.theme-toggle[aria-checked="true"]' : '.theme-toggle.is-dark',
    )
  )
    throw Error('Tema escuro')
  await click('Raio X do entorno')
  if (!highlight()?.children.length) throw Error('Destaque do entorno')
  if (location.search.includes('local-highlight')) {
    panel()
      .querySelectorAll('.floor-map path')[1]
      .dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await delay()
    verifyRoom()
    return snapshot()
  }
  if (location.search.includes('xray')) return snapshot()
  await click('Restaurar entorno')
  if (highlight()) throw Error('Destaque residual no entorno')
  document.querySelector('.theme-toggle').click()
  await click('Voltar')
  await click('Ver planta')
  await click('Entrar')
  await click(editor ? '→ Banheiro' : '→ Ambiente 04')
  check('4,84')
  await click('Voltar')
  check('16,33')
  await click('Voltar')
  await waitFor(
    () => panel().innerText.includes('Ver em 3D'),
    'Restaurar planta',
  )
  if (location.search.includes('png')) await verifyCapture()
  if (panel().innerText.includes('Não foi possível'))
    throw Error(panel().innerText)
  return snapshot()
}
async function verifyCapture(
  label = editor ? 'Salvar planta no projeto' : 'Gerar Imagem',
) {
  const camera = window.testScene.world.camera
  const snapshot = () => [
    ...camera.three.position.toArray(),
    ...camera.three.quaternion.toArray(),
    camera.three.zoom,
  ]
  await delay()
  const before = snapshot()
  let pending
  const original = HTMLAnchorElement.prototype.click
  HTMLAnchorElement.prototype.click = function () {
    pending = fetch(this.href)
      .then((r) => r.blob())
      .then(createImageBitmap)
  }
  try {
    const capture = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === label,
    )
    capture.click()
    const bitmap = await waitFor(() => pending, 'PNG')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    const pen = canvas.getContext('2d')
    pen.drawImage(bitmap, 0, 0, 96, 96)
    const pixels = pen.getImageData(0, 0, 96, 96).data
    const alpha = pixels.filter((_, i) => i % 4 === 3)
    if (!alpha.includes(0) || !alpha.includes(255))
      throw Error('Transparência PNG')
    console.log('PNG', bitmap.width, bitmap.height)
    bitmap.close()
    await waitFor(ready, 'Restaurar após PNG')
    await delay()
    const after = snapshot()
    if (after.some((n, i) => Math.abs(n - before[i]) > 0.001))
      throw Error('Câmera após PNG ' + JSON.stringify({ before, after }))
  } finally {
    HTMLAnchorElement.prototype.click = original
  }
}
async function snapshot() {
  panel().scrollIntoView({ block: 'start' })
  for (let i = 0; i < 6; i++) await delay()
  return 'OK ' + profile + ' ' + panel().innerText
}
run()
  .catch((e) => 'ERRO ' + e + ' ' + e.stack?.slice(0, 400))
  .then((body) => fetch('/result', { method: 'POST', body }))
