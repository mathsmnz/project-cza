import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'

const actions = vi.hoisted(() => ({
  loadProject: vi.fn(),
  selectPlan: vi.fn(),
  resetPlanView: vi.fn(),
  loadFromFile: vi.fn(),
  downloadFile: vi.fn(),
  captureView: vi.fn(),
}))
vi.mock('@/stores/data.js', () => ({ useDataStore: () => ({ getSelectionId: 'selection-1' }) }))
vi.mock('@/stores/projects.ts', () => ({ useProjectsStore: () => ({}) }))
vi.mock('pinia', () => ({ storeToRefs: () => ({ currentProject: ref({ id: 'project-1' }) }) }))
vi.mock('@/composables/useCustomerIfc', () => ({
  useCustomerIfc: () => ({
    ...actions,
    plans: ref([{ id: 'ground', name: 'Térreo' }]),
    spaces: {
      metadata: { value: { names: {}, dirty: false, stored: false }, subscribe: () => () => {} },
      close: vi.fn(), mark: vi.fn(), context: vi.fn(),
      available: { value: false, subscribe: () => () => {} },
      state: { value: { status: 'idle', regions: [] }, subscribe: () => () => {} },
    },
    goBack: vi.fn(), focusTarget: vi.fn(), canGoBack: ref(false),
    busy: ref(false),
    error: ref('Falha ao carregar'),
    canCapture: ref(true),
    canDownload: ref(false),
    isEditorReady: ref(true),
  }),
}))
import EditorView from '../views/EditorView.vue'

beforeEach(() => {
  vi.clearAllMocks()
})
describe('customer viewer composition', () => {
  it('loads the selected project and routes level/reset/retry actions to its adapter', async () => {
    const wrapper = mount(EditorView)
    await flushPromises()
    expect(actions.loadProject).toHaveBeenCalledWith('project-1', 'selection-1')
    await wrapper.get('select').setValue('ground')
    expect(actions.selectPlan).toHaveBeenCalledWith('ground')
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Resetar Visualização')!
      .trigger('click')
    expect(actions.resetPlanView).toHaveBeenCalledOnce()
    expect(wrapper.get('select').element.value).toBe('')
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Tentar novamente')!
      .trigger('click')
    expect(actions.loadProject).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('Recalcular Área')
    expect(wrapper.text()).not.toContain('Salvar IFC')
    expect(
      wrapper
        .findAll('button')
        .find((button) => button.text() === 'Exportar Modelo')!
        .attributes('disabled'),
    ).toBeDefined()
    wrapper.unmount()
  })
})
