import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(),
  load: vi.fn(),
  attach: vi.fn(),
  saveSpaces: vi.fn(async () => 4),
  dispose: vi.fn(),
  upload: vi.fn(),
  protectedUrl: vi.fn(),
  capture: vi.fn(),
  area: vi.fn(),
  visibility: vi.fn(),
  resetCamera: vi.fn(),
  setPlan: vi.fn(),
  resetMeasures: vi.fn(),
  setTheme: vi.fn(),
  toggleXray: vi.fn(),
  toggleMeasurement: vi.fn(),
  focus: vi.fn(),
  perpendicular: vi.fn(),
  selectPlan: vi.fn(),
  resetPlanView: vi.fn(),
}))
vi.mock('@cza/ifc/core', () => ({ architecturalEntityExclusions: [] }))
vi.mock('@cza/ifc/spaces/explorer', () => ({
  createSpaceExplorer: () => ({
    attach: mocks.attach,
    save: mocks.saveSpaces,
    metadata: { value: { names: {}, dirty: false }, subscribe: () => () => {} },
    close: vi.fn(),
    mark: vi.fn(),
    context: vi.fn(),
    available: { value: false, subscribe: () => () => {} },
    state: { value: { status: 'idle', regions: [] }, subscribe: () => () => {} },
  }),
}))
vi.mock('@cza/ifc/vue', () => ({
  useIfcState: (source: any) => source,
  useIfcViewer: () => ({
    state: ref({ status: 'ready' }),
    viewer: { initialize: mocks.initialize, load: mocks.load, dispose: mocks.dispose },
  }),
}))
vi.mock('@cza/ifc/camera', () => ({
  createCameraControls: () => ({
    gizmoSnap: ref(false),
    projection: ref('Perspective'),
    autoOrtho: ref(false),
    canGoBack: ref(false),
    isRolled: ref(false),
    hasCustomHome: ref(false),
    savedViews: ref([]),
    resetCamera: mocks.resetCamera,
    focusTarget: mocks.focus,
    alignPerpendicular: mocks.perpendicular,
    fitToScreen: vi.fn(),
    goHome: vi.fn(),
    goBack: vi.fn(),
    resetUp: vi.fn(),
    setProjection: vi.fn(),
    setIsometric: vi.fn(),
    setCustomHome: vi.fn(() => true),
    clearCustomHome: vi.fn(),
    saveView: vi.fn(() => ({ id: 'view-1', name: 'Vista 1' })),
    applySavedView: vi.fn(),
  }),
}))
vi.mock('@cza/ifc/plans', () => ({
  createPlanControls: () => ({
    plans: ref([{ id: 'ground', name: 'Térreo' }]),
    selectPlan: mocks.selectPlan,
    resetPlanView: mocks.resetPlanView,
  }),
}))
vi.mock('@cza/ifc/visibility', () => ({
  createVisibilityControls: () => ({
    elements: ref([
      { id: 12, entity: 'IFCROOF', name: 'Telhado', isRoof: true },
      { id: 8, entity: 'IFCSLAB', name: 'Piso', isRoof: false },
    ]),
    applyHiddenElements: mocks.visibility,
  }),
}))
vi.mock('@cza/ifc/presentation', () => ({
  createPresentationControls: () => ({
    theme: ref('light'),
    xray: ref(false),
    setTheme: mocks.setTheme,
    setPlan: mocks.setPlan,
    toggleXray: mocks.toggleXray,
  }),
}))
vi.mock('@cza/ifc/dimensions', () => ({
  createDimensionControls: () => ({
    overlay: ref({
      dimensions: [],
      endpoints: [],
      selection: { id: 7, kind: 'Parede', values: [] },
    }),
    selectedTarget: ref({ kind: 'Parede', target: [0, 0, 0], bounds: {}, wallNormal: [1, 0, 0] }),
    measuring: ref(false),
    snapping: ref(true),
    reset: mocks.resetMeasures,
    clearSelection: vi.fn(),
    toggleMeasurement: mocks.toggleMeasurement,
    setSnapping: vi.fn(),
    clearMeasurement: vi.fn(),
  }),
}))
vi.mock('@cza/ifc/capture', () => ({ createCapture: () => ({ capture: mocks.capture }) }))
vi.mock('@cza/ifc/area', () => ({ createAreaCalculator: () => ({ calculate: mocks.area }) }))
vi.mock('@/api/axios', () => ({
  uploadProjectFile: mocks.upload,
  fetchProtectedFileUrl: mocks.protectedUrl,
}))
vi.mock('@/api/axios.ts', () => ({
  uploadProjectFile: mocks.upload,
  fetchProtectedFileUrl: mocks.protectedUrl,
}))
import IfcEditor from '../src/components/editor/modals/IfcEditor.vue'

const bytes = new Uint8Array([1, 2, 3]).buffer
let fetched: ReturnType<typeof vi.fn>
let revoke: ReturnType<typeof vi.fn>
const props = { mode: 'base-card', ifcFile: 'selection-id', projectId: 'project-id', hasFile: true }
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  vi.clearAllMocks()
  mocks.initialize.mockResolvedValue(undefined)
  mocks.load.mockResolvedValue(true)
  mocks.dispose.mockResolvedValue(undefined)
  mocks.upload.mockResolvedValue({})
  mocks.protectedUrl.mockResolvedValue('blob:protected')
  mocks.area.mockResolvedValue({ value: 42, method: 'slab-surface' })
  mocks.capture.mockResolvedValue(new File(['png'], 'selection-id.png', { type: 'image/png' }))
  mocks.selectPlan.mockResolvedValue(undefined)
  mocks.resetPlanView.mockResolvedValue(undefined)
  fetched = vi.fn(async () => ({ ok: true, arrayBuffer: async () => bytes }))
  vi.stubGlobal('fetch', fetched)
  revoke = vi.fn()
  URL.revokeObjectURL = revoke
  URL.createObjectURL = vi.fn(() => 'blob:download')
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})
function open(extra: Record<string, unknown> = {}) {
  return mount(IfcEditor, {
    props: { ...props, ...extra },
    global: { stubs: { teleport: true } },
  })
}
async function click(wrapper: ReturnType<typeof open>, label: string) {
  await wrapper
    .findAll('button')
    .find((button) => button.text() === label)!
    .trigger('click')
  await flushPromises()
}

describe('configuration IFC workflow adapter', () => {
  it.each(['base.ifc', 'selection-id'])(
    'recalculates %s on open but only replaces a present area after confirmation',
    async (ifcFile) => {
      const wrapper = open({ ifcFile, currentArea: 38.51 })
      await flushPromises()
      expect(mocks.area).toHaveBeenCalledWith(false)
      expect(wrapper.text()).toContain('38,51 m²')
      expect(wrapper.text()).toContain('42,00 m²')
      expect(wrapper.emitted('area-calculated')).toBeUndefined()
      await click(wrapper, 'Substituir área')
      await click(wrapper, 'Manter área atual')
      await click(wrapper, 'Salvar IFC')
      expect(wrapper.emitted('area-calculated')).toBeUndefined()
      await click(wrapper, 'Substituir área')
      await click(wrapper, 'Confirmar substituição')
      expect(wrapper.emitted('area-calculated')).toEqual([[42]])
      await wrapper.setProps({ currentArea: 42 })
      expect(wrapper.text()).not.toContain('Substituir área')
      wrapper.unmount()
    },
  )
  it('requires a fresh confirmation after importing a different local IFC', async () => {
    const wrapper = open({ currentArea: 38 })
    await flushPromises()
    await click(wrapper, 'Substituir área')
    mocks.area.mockResolvedValueOnce({ value: 51 })
    const picker = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementationOnce(function (
      this: HTMLInputElement,
    ) {
      Object.defineProperty(this, 'files', {
        value: [{ name: 'local.ifc', arrayBuffer: async () => bytes }],
      })
      this.dispatchEvent(new Event('change'))
    })
    try {
      await click(wrapper, 'Carregar IFC')
      expect(mocks.load).toHaveBeenLastCalledWith(bytes, 'local.ifc')
      expect(wrapper.text()).toContain('38,00 m²')
      expect(wrapper.text()).toContain('51,00 m²')
      expect(wrapper.text()).not.toContain('Confirmar substituição')
      expect(wrapper.emitted('area-calculated')).toBeUndefined()
      await click(wrapper, 'Substituir área')
      await click(wrapper, 'Confirmar substituição')
      expect(wrapper.emitted('area-calculated')).toEqual([[51]])
    } finally {
      picker.mockRestore()
      wrapper.unmount()
    }
  })
  it('does not overwrite a saved zero, identical area or unavailable measurement', async () => {
    const wrapper = open({ currentArea: 0 })
    await flushPromises()
    expect(wrapper.text()).toContain('Substituir área')
    await wrapper.setProps({ currentArea: 42 })
    expect(wrapper.text()).not.toContain('Substituir área')
    mocks.area.mockResolvedValueOnce({ value: 0 })
    await click(wrapper, 'Recalcular área visível')
    expect(wrapper.text()).toContain('Indisponível')
    expect(wrapper.emitted('area-calculated')).toBeUndefined()
    wrapper.unmount()
  })
  it('retains a usable IFC if FLOOR geometry is missing and guards manual remeasurement', async () => {
    mocks.area.mockRejectedValueOnce(new Error('no slabs'))
    const wrapper = open({ currentArea: 12 })
    await flushPromises()
    expect(wrapper.text()).toContain('Indisponível')
    expect(wrapper.text()).toContain('Medir distância')
    await click(wrapper, 'Recalcular área visível')
    expect(mocks.area).toHaveBeenLastCalledWith(true)
    expect(wrapper.emitted('area-calculated')).toBeUndefined()
    await click(wrapper, 'Substituir área')
    mocks.area.mockResolvedValueOnce({ value: 39 })
    await wrapper.findAll('fieldset.cza-viewer-elements input')[1]!.setValue(true)
    await flushPromises()
    expect(wrapper.text()).toContain('39,00 m²')
    expect(wrapper.text()).not.toContain('Confirmar substituição')
    expect(wrapper.emitted('area-calculated')).toBeUndefined()
    wrapper.unmount()
  })
  it('keeps manual exclusions across both roof actions and restores 3D without a fixed camera', async () => {
    const wrapper = open()
    await flushPromises()
    await wrapper.findAll('fieldset.cza-viewer-elements input')[1]!.setValue(true)
    await flushPromises()
    await click(wrapper, 'Ocultar cobertura')
    expect(mocks.visibility).toHaveBeenLastCalledWith([8], true)
    await click(wrapper, 'Restaurar cobertura')
    expect(mocks.visibility).toHaveBeenLastCalledWith([8], false)
    await wrapper.get('select').setValue('ground')
    await flushPromises()
    expect(mocks.setPlan).toHaveBeenCalledWith(true)
    await click(wrapper, 'Voltar para visão 3D')
    expect(mocks.resetPlanView).toHaveBeenCalledOnce()
    expect(mocks.setPlan).toHaveBeenLastCalledWith(false)
    expect(mocks.resetCamera).not.toHaveBeenCalled()
    wrapper.unmount()
  })
  it('maximizes and restores the same dialog without reloading the IFC', async () => {
    const wrapper = mount(IfcEditor, { props })
    try {
      await flushPromises()
      const dialog = document.querySelector('dialog[open]')!
      const toggle = dialog.querySelector<HTMLButtonElement>(
        'header button[aria-label="Maximizar janela"]',
      )!
      toggle.click()
      await flushPromises()
      expect(dialog.classList.contains('maximized-viewer')).toBe(true)
      expect(toggle.getAttribute('aria-label')).toBe('Restaurar janela')
      toggle.click()
      await flushPromises()
      expect(dialog.classList.contains('maximized-viewer')).toBe(false)
      expect(toggle.getAttribute('aria-label')).toBe('Maximizar janela')
      expect(mocks.load).toHaveBeenCalledOnce()
      expect(wrapper.emitted('close')).toBeUndefined()
    } finally {
      wrapper.unmount()
    }
  })
  it('connects the inspection controls and downloads the current view without uploading', async () => {
    const wrapper = open()
    await flushPromises()
    const theme = wrapper.get('button[role="switch"]')
    expect(theme.text()).toBe('Tema escuro')
    expect(theme.attributes('aria-checked')).toBe('false')
    for (const label of [
      'Tema escuro',
      'Raio X',
      'Medir distância',
      'Focar seleção',
      'Vista perpendicular',
      'Baixar vista em PNG',
    ])
      await click(wrapper, label)
    expect(mocks.setTheme).toHaveBeenCalledWith('dark')
    expect(mocks.toggleXray).toHaveBeenCalledOnce()
    expect(mocks.toggleMeasurement).toHaveBeenCalledOnce()
    expect(mocks.focus).toHaveBeenCalledOnce()
    expect(mocks.perpendicular).toHaveBeenCalledOnce()
    expect(mocks.capture).toHaveBeenCalledWith('selection-id', {
      colors: 'model',
      framing: 'current-view',
    })
    expect(mocks.selectPlan).not.toHaveBeenCalled()
    expect(mocks.upload).not.toHaveBeenCalled()
    wrapper.unmount()
  })
  it('distinguishes an empty project from a failed request and allows retry', async () => {
    const empty = open({ hasFile: false })
    await flushPromises()
    expect(empty.text()).not.toContain('Tentar novamente')
    expect(mocks.protectedUrl).not.toHaveBeenCalled()
    empty.unmount()
    mocks.protectedUrl.mockRejectedValueOnce(new Error('network'))
    const wrapper = open({ currentArea: 34 })
    await flushPromises()
    await click(wrapper, 'Tentar novamente')
    expect(wrapper.text()).not.toContain('Tentar novamente')
    expect(wrapper.text()).toContain('34,00 m²')
    expect(wrapper.emitted('area-calculated')).toBeUndefined()
    wrapper.unmount()
  })
  it('loads bytes once, emits area and uploads the same IFC under its selection filename', async () => {
    const wrapper = open()
    await flushPromises()
    expect(mocks.protectedUrl).toHaveBeenCalledWith('project-id', 'selection-id.ifc')
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(mocks.load).toHaveBeenCalledWith(bytes, 'selection-id.ifc')
    expect(mocks.attach).toHaveBeenCalledWith(bytes, 'selection-id.ifc', {
      list: expect.any(Function),
      model: 'selection-id.ifc',
      read: expect.any(Function),
      write: expect.any(Function),
    })
    expect(wrapper.emitted('area-calculated')).toEqual([[42]])
    await click(wrapper, 'Salvar IFC')
    expect(wrapper.emitted('ifc-saved')).toHaveLength(1)
    expect(mocks.saveSpaces).toHaveBeenCalledOnce()
    const [file, project] = mocks.upload.mock.calls[0]!
    expect(file.name).toBe('selection-id.ifc')
    expect(file.size).toBe(3)
    expect(project).toBe('project-id')
    wrapper.unmount()
    expect(mocks.dispose).toHaveBeenCalled()
    expect(revoke).toHaveBeenCalledWith('blob:protected')
  })

  it('keeps base.ifc intact and downloads/uploads the returned PNG', async () => {
    const wrapper = open({ ifcFile: 'base.ifc' })
    await flushPromises()
    expect(mocks.protectedUrl).toHaveBeenCalledWith('project-id', 'base.ifc')
    await click(wrapper, 'Salvar planta no projeto')
    expect(mocks.selectPlan).toHaveBeenCalledWith('ground')
    expect(mocks.capture).toHaveBeenCalledWith('base.ifc', { hiddenElementIds: [] })
    expect(URL.createObjectURL).toHaveBeenCalledWith(await mocks.capture.mock.results[0]!.value)
    expect(mocks.upload).toHaveBeenCalledWith(
      await mocks.capture.mock.results[0]!.value,
      'project-id',
    )
    expect(mocks.resetPlanView).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('restores plan view on capture failure without attempting upload', async () => {
    const wrapper = open()
    await flushPromises()
    mocks.capture.mockRejectedValueOnce(new Error('capture failed'))
    await click(wrapper, 'Salvar planta no projeto')
    expect(mocks.upload).not.toHaveBeenCalled()
    expect(mocks.resetPlanView).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('revokes a protected URL arriving after unmount without loading it', async () => {
    let resolve!: (url: string) => void
    mocks.protectedUrl.mockReturnValueOnce(
      new Promise<string>((done) => {
        resolve = done
      }),
    )
    const wrapper = open()
    wrapper.unmount()
    resolve('blob:late')
    await flushPromises()
    expect(revoke).toHaveBeenCalledWith('blob:late')
    expect(mocks.load).not.toHaveBeenCalled()
    expect(mocks.area).not.toHaveBeenCalled()
  })
})
