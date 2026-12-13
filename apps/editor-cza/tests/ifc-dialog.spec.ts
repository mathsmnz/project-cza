import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(),
  load: vi.fn(),
  attach: vi.fn(),
  dispose: vi.fn(),
  upload: vi.fn(),
  protectedUrl: vi.fn(),
  capture: vi.fn(),
  area: vi.fn(),
  selectPlan: vi.fn(),
  resetPlanView: vi.fn(),
}))
vi.mock('@cza/ifc/core', () => ({ architecturalEntityExclusions: [] }))
vi.mock('@cza/ifc/spaces/explorer', () => ({
  createSpaceExplorer: () => ({
    attach: mocks.attach, close: vi.fn(), mark: vi.fn(), context: vi.fn(),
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
    resetCamera: vi.fn(),
    focusTarget: vi.fn(),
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
  createVisibilityControls: () => ({ elements: ref([]), setElementsVisibility: vi.fn() }),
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
  it('loads bytes once, emits area and uploads the same IFC under its selection filename', async () => {
    const wrapper = open()
    await flushPromises()
    expect(mocks.protectedUrl).toHaveBeenCalledWith('project-id', 'selection-id.ifc')
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(mocks.load).toHaveBeenCalledWith(bytes, 'selection-id.ifc')
    expect(mocks.attach).toHaveBeenCalledWith(bytes, 'selection-id.ifc')
    expect(wrapper.emitted('area-calculated')).toEqual([[42]])
    await click(wrapper, 'Salvar IFC')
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
    await click(wrapper, 'Gerar Imagem')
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
    await click(wrapper, 'Gerar Imagem')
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
