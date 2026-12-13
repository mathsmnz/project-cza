import { createApp } from 'vue'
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
async function run() {
  if (editor)
    createApp(Editor, {
      mode: 'base-card',
      ifcFile: 'base.ifc',
      projectId: 'demo',
      hasFile: true,
    }).mount('#app')
  else createApp(Customer).mount('#app')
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
  if (panel().querySelectorAll('svg path').length !== 4)
    throw Error('Contornos')
  await click('Enquadrar')
  await click('Isolar')
  if (location.search.includes('isolate')) return snapshot()
  if (!editor) {
    document.querySelector('.theme-toggle').click()
    await delay()
    if (!document.querySelector('.theme-toggle.is-dark'))
      throw Error('Tema grafite')
  }
  await click('Raio X do entorno')
  if (location.search.includes('xray')) return snapshot()
  await click('Restaurar entorno')
  if (!editor) document.querySelector('.theme-toggle').click()
  await click('Voltar')
  await click('Ver planta')
  await click('Entrar')
  await click('→ Ambiente 04')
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
async function verifyCapture() {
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
      (b) => b.textContent.trim() === 'Gerar Imagem',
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
