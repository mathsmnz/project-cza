import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(),
  load: vi.fn(),
  attach: vi.fn(),
  protectedUrl: vi.fn(),
  capture: vi.fn(),
  selectPlan: vi.fn(),
  resetPlanView: vi.fn(),
  options: vi.fn(),
  planOptions: vi.fn(),
}))
vi.mock('@cza/ifc/core', () => ({ reinforcedEntityExclusions: [1, 2, 3] }))
vi.mock('@cza/ifc/spaces/explorer', () => ({
  createSpaceExplorer: () => ({ attach: mocks.attach, state: ref({ regions: [] }) }),
}))
vi.mock('@cza/ifc/vue', () => ({
  useIfcState: (value: any) => value,
  useIfcViewer: (_container: unknown, options: unknown) => {
    mocks.options(options)
    return {
      state: ref({ status: 'ready' }),
      viewer: { initialize: mocks.initialize, load: mocks.load },
    }
  },
}))
vi.mock('@cza/ifc/camera', () => ({
  createCameraControls: () => ({
    gizmoSnap: ref(false),
    projection: ref('Perspective'),
    autoOrtho: ref(false),
    canGoBack: ref(false),
    isRolled: ref(false),
    setGizmoSnap: vi.fn(),
    setAutoOrtho: vi.fn(),
    setProjection: vi.fn(),
    setIsometric: vi.fn(),
    focusTarget: vi.fn(),
    alignPerpendicular: vi.fn(),
    goBack: vi.fn(),
    goHome: vi.fn(),
    resetUp: vi.fn(),
    fitToScreen: vi.fn(),
  }),
}))
vi.mock('@cza/ifc/plans', () => ({
  createPlanControls: (_viewer: unknown, options: unknown) => {
    mocks.planOptions(options)
    return {
      plans: ref([{ id: 'ground', name: 'Térreo' }]),
      selectPlan: mocks.selectPlan,
      resetPlanView: mocks.resetPlanView,
    }
  },
}))
vi.mock('@cza/ifc/capture', () => ({ createCapture: () => ({ capture: mocks.capture }) }))
vi.mock('@cza/ifc/dimensions', () => ({
  createDimensionControls: () => ({
    overlay: ref(null),
    selectedTarget: ref(null),
    measuring: ref(false),
    snapping: ref(true),
    reset: vi.fn(),
    clearSelection: vi.fn(),
  }),
}))
vi.mock('@cza/ifc/presentation', () => ({
  createPresentationControls: () => ({
    theme: ref('light'),
    hasRoof: ref(false),
    roofHidden: ref(false),
    xray: ref(false),
    orientation: ref({ kind: 'project', northXZ: [0, -1], projectNorthXZ: [0, -1], angleDeg: 0, hasTrueNorth: false, label: 'Norte de projeto' }),
    setTheme: vi.fn(),
    toggleXray: vi.fn(),
    setPlan: vi.fn(),
  }),
}))
vi.mock('../api/axios', () => ({ fetchProtectedFileUrl: mocks.protectedUrl }))
import { useCustomerIfc } from '../composables/useCustomerIfc'

const bytes = new Uint8Array([1, 2, 3]).buffer
const wrappers: { unmount(): void }[] = []
let downloads: Array<{ href: string; name: string }>
let input: HTMLInputElement | undefined
let fetchMock: ReturnType<typeof vi.fn>
let revoke = vi.fn<(url: string) => void>()
function open() {
  let adapter!: ReturnType<typeof useCustomerIfc>
  const wrapper = mount(
    defineComponent({
      setup() {
        adapter = useCustomerIfc(ref(document.createElement('div')))
        return {}
      },
      template: '<div />',
    }),
  )
  wrappers.push(wrapper)
  return { adapter, wrapper }
}
beforeEach(() => {
  vi.clearAllMocks()
  downloads = []
  input = undefined
  mocks.initialize.mockResolvedValue(undefined)
  mocks.load.mockResolvedValue(true)
  mocks.protectedUrl.mockResolvedValue('blob:original')
  mocks.capture.mockResolvedValue(new File(['png'], 'selection.png', { type: 'image/png' }))
  mocks.selectPlan.mockResolvedValue(undefined)
  mocks.resetPlanView.mockResolvedValue(undefined)
  fetchMock = vi.fn(async () => ({ ok: true, arrayBuffer: async () => bytes }))
  vi.stubGlobal('fetch', fetchMock)
  revoke = vi.fn<(url: string) => void>()
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = vi.fn(() => 'blob:image')
      static revokeObjectURL = revoke
    },
  )
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push({ href: this.href, name: this.download })
  })
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
    this: HTMLInputElement,
  ) {
    input = this
  })
})
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('customer IFC workflow', () => {
  it('loads the selected protected file and preserves original export after local import', async () => {
    const { adapter } = open()
    await adapter.loadProject('project', 'selection')
    expect(mocks.protectedUrl).toHaveBeenCalledWith('project', 'selection.ifc')
    expect(mocks.load).toHaveBeenCalledWith(bytes, 'selection.ifc')
    expect(mocks.attach).toHaveBeenCalledWith(bytes, 'selection.ifc', {
      model: 'selection.ifc', read: expect.any(Function),
    })
    expect(adapter.displayedProjectSelection.value).toEqual({ projectId: 'project', selectionId: 'selection' })
    const imported = adapter.loadFromFile()
    const localBytes = new Uint8Array([4, 5]).buffer
    Object.defineProperty(input!, 'files', {
      value: [{ name: 'local.ifc', arrayBuffer: async () => localBytes }],
    })
    input!.dispatchEvent(new Event('change'))
    await imported
    expect(mocks.load).toHaveBeenLastCalledWith(localBytes, 'local.ifc')
    expect(mocks.attach).toHaveBeenLastCalledWith(localBytes, 'local.ifc')
    expect(adapter.displayedProjectSelection.value).toBeNull()
    adapter.downloadFile()
    expect(downloads).toEqual([{ href: 'blob:original', name: 'selection.ifc' }])
    expect(revoke).not.toHaveBeenCalledWith('blob:original')
    expect(mocks.options).toHaveBeenCalledWith({ excludedCategories: [1, 2, 3], bounds: 'all' })
  })

  it('downloads PNG with customer capture policy and delegates plan navigation', async () => {
    const { adapter } = open()
    await adapter.loadProject('project', 'selection')
    await adapter.selectPlan('ground')
    await adapter.captureView()
    await adapter.resetPlanView()
    expect(mocks.capture).toHaveBeenCalledWith('selection', {
      colors: 'model',
      framing: 'origin-scaled',
      resolution: { mode: 'viewport', scale: 4 * (window.devicePixelRatio || 1) },
    })
    expect(downloads).toEqual([{ href: 'blob:image', name: 'selection.png' }])
    expect(mocks.selectPlan).toHaveBeenCalledWith('ground')
    expect(mocks.resetPlanView).toHaveBeenCalled()
  })

  it('fits the plan with identified rooms and restores the customer framing in 3D', async () => {
    const { adapter } = open()
    await adapter.loadProject('project', 'selection')
    await adapter.selectPlan('ground')
    Object.assign(adapter.spaces.state.value, { regions: [{ id: 'room' }] })
    await adapter.captureView()
    expect(mocks.capture).toHaveBeenLastCalledWith('selection', expect.objectContaining({ framing: 'tight-bounds' }))
    await adapter.resetPlanView()
    await adapter.captureView()
    expect(mocks.capture).toHaveBeenLastCalledWith('selection', expect.objectContaining({ framing: 'origin-scaled' }))
  })

  it('treats picker cancellation as a no-op and releases the busy guard', async () => {
    const { adapter } = open()
    const imported = adapter.loadFromFile()
    input!.dispatchEvent(new Event('cancel'))
    await imported
    expect(mocks.load).not.toHaveBeenCalled()
    expect(adapter.error.value).toBe('')
    expect(adapter.busy.value).toBe(false)
  })

  it('revokes late protected URLs after unmount without loading or downloading', async () => {
    let resolve!: (url: string) => void
    mocks.protectedUrl.mockReturnValueOnce(
      new Promise<string>((done) => {
        resolve = done
      }),
    )
    const { adapter, wrapper } = open()
    const loading = adapter.loadProject('project', 'selection')
    await flushPromises()
    wrapper.unmount()
    resolve('blob:late')
    await loading
    expect(revoke).toHaveBeenCalledWith('blob:late')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mocks.load).not.toHaveBeenCalled()
  })

  it('shows a fetch error, revokes the failed URL and supports retry', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network'))
    const { adapter } = open()
    await adapter.loadProject('project', 'selection')
    expect(adapter.error.value).toContain('Não foi possível carregar')
    expect(adapter.canDownload.value).toBe(false)
    expect(adapter.busy.value).toBe(false)
    expect(revoke).toHaveBeenCalledWith('blob:original')
    await adapter.loadProject('project', 'selection')
    expect(adapter.error.value).toBe('')
    expect(adapter.canDownload.value).toBe(true)
  })

  it('rejects duplicate captures while preserving retry after failure', async () => {
    let reject!: (error: Error) => void
    const { adapter } = open()
    await adapter.loadProject('project', 'selection')
    mocks.capture.mockReturnValueOnce(
      new Promise<File>((_done, fail) => {
        reject = fail
      }),
    )
    const capture = adapter.captureView()
    await adapter.captureView()
    expect(mocks.capture).toHaveBeenCalledTimes(1)
    reject(new Error('GPU failure'))
    await capture
    expect(adapter.error.value).toContain('gerar a imagem')
    expect(adapter.busy.value).toBe(false)
    expect(downloads).toEqual([])
    await adapter.captureView()
    expect(downloads).toHaveLength(1)
  })
})
