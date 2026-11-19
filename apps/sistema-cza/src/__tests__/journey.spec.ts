import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PreflightView from '../views/PreflightView.vue'
import KbrsFilterView from '../views/KbrsFilterView.vue'
import ValidationView from '../views/ValidationView.vue'
import OptionSelector from '../components/OptionSelector.vue'
import ProjectSelector from '../components/ProjectSelector.vue'
import { UiDialog } from '@cza/ui'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  fetch: vi.fn(),
  tags: vi.fn(),
  status: vi.fn(),
  profile: vi.fn(),
  final: vi.fn(),
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('../api/axios', () => ({ fetchProtectedFileUrl: mocks.fetch, fetchAllTagsForProject: mocks.tags }))
vi.mock('../stores/projects', async () => {
  const { defineStore } = await import('pinia')
  return {
    useProjectsStore: defineStore('journey-projects', {
      state: () => ({
        projects: [
          { id: 1, name: 'Casa A', description: 'Descrição A' },
          { id: 2, name: 'Casa B', description: 'Descrição B' },
        ],
        currentProject: { id: 1, name: 'Casa A', baseCost: 100, description: 'Descrição A' },
        currentProjectCustomization: {
          groups: [
            {
              id: 'g',
              label: 'Sala',
              combos: [{ id: 'c', associated: 'c', label: 'Ampliar sala' }],
            },
          ],
          selections: [
            {
              id: 'selection',
              label: 'Ampliação',
              cost: 150,
              area: 60,
              description: 'Mais espaço',
              relatedGroups: ['g'],
              relatedCombos: ['c'],
              tags: ['tag-garage'],
            },
          ],
        },
      }),
      actions: {
        setCurrentProject(project: any) {
          this.currentProject = project
        },
      },
    }),
  }
})
vi.mock('../stores/telemetry', () => ({
  useTelemetryStore: () => ({
    finalSelection: ['c'],
    setStatus: mocks.status,
    setProblemSpace: mocks.profile,
    setFinalSelection: mocks.final,
    trackGroupSelection: vi.fn(),
    trackComboSelection: vi.fn(),
    trackAbandonedSelection: vi.fn(),
    resetStore: vi.fn(),
  }),
}))
vi.mock('../stores/data', () => ({ useDataStore: () => ({ selectionId: 'selection' }) }))
vi.mock('../stores/recommendation', async () => {
  const { defineStore } = await import('pinia')
  return {
    useRecommendationStore: defineStore('journey-recommendation', {
      state: () => ({ activeSelectionIds: [] as string[] }),
    }),
  }
})
import { useProjectsStore } from '../stores/projects'
const wrappers: ReturnType<typeof mount>[] = []
function render(component: any, props = {}) {
  const wrapper = mount(component, {
    props,
    global: {
      stubs: {
        teleport: true,
        RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        ImageFullscreenViewer: true,
      },
    },
  })
  wrappers.push(wrapper)
  return wrapper
}
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  vi.clearAllMocks()
  setActivePinia(createPinia())
  mocks.fetch.mockResolvedValue('/test-plan.png')
  mocks.tags.mockResolvedValue([{ id: 'tag-garage', name: 'Garagem' }])
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  wrappers.splice(0).forEach((w) => w.unmount())
  vi.unstubAllGlobals()
})

describe('customer journey', () => {
  it('shows tag names instead of internal identifiers', async () => {
    const wrapper = render(KbrsFilterView)
    await flushPromises()
    expect(wrapper.text()).toContain('Garagem')
    expect(wrapper.text()).not.toContain('tag-garage')
  })
  it('switches projects immediately on preflight without a warning', async () => {
    const wrapper = render(PreflightView)
    await wrapper.get('button[aria-expanded]').trigger('click')
    await wrapper.findAll('.cza-project-dropdown-menu button')[1]!.trigger('click')
    expect(wrapper.findComponent(UiDialog).exists()).toBe(false)
    await flushPromises()
    expect(useProjectsStore().currentProject?.name).toBe('Casa B')
    expect(wrapper.text()).toContain('Descrição B')
    expect(wrapper.find('a').attributes('href')).toBe('/options')
  })
  it('retains confirmation by default outside preflight', async () => {
    const wrapper = render(ProjectSelector)
    await wrapper.get('button[aria-expanded]').trigger('click')
    await wrapper.findAll('.cza-project-dropdown-menu button')[1]!.trigger('click')
    expect(useProjectsStore().currentProject?.name).toBe('Casa A')
    expect(wrapper.findComponent(UiDialog).exists()).toBe(true)
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Trocar de Projeto')!
      .trigger('click')
    await flushPromises()
    expect(useProjectsStore().currentProject?.name).toBe('Casa B')
  })
  it('shows no-project feedback and prevents progression without customization', async () => {
    const store = useProjectsStore()
    store.currentProjectCustomization = null
    const wrapper = render(PreflightView)
    expect(wrapper.find('button[disabled]').exists()).toBe(true)
    expect(wrapper.find('a').exists()).toBe(false)
    store.projects = []
    await flushPromises()
    expect(wrapper.text()).toContain('Sem projetos disponíveis')
  })
  it('retains the KBRS profile handoff to options', async () => {
    const wrapper = render(KbrsFilterView)
    await wrapper.find('button').trigger('click')
    expect(mocks.profile).toHaveBeenCalledWith('kbrs_residentsCount', '3')
    expect(mocks.push).toHaveBeenCalledWith('/options')
  })
  it('keeps option selection and the validation handoff', async () => {
    const config = useProjectsStore().currentProjectCustomization!
    const wrapper = render(OptionSelector, {
      optionsData: config.groups,
      selectionsData: config.selections,
    })
    expect(wrapper.find('button[disabled]').exists()).toBe(true)
    await wrapper.findAll('input')[0]!.setValue(true)
    await wrapper.findAll('input')[1]!.setValue(true)
    await wrapper.find('button').trigger('click')
    expect(mocks.final).toHaveBeenCalledWith(['c'])
    expect(mocks.push).toHaveBeenCalledWith('/validation')
  })
  it('keeps the financial summary and editor handoff', async () => {
    const wrapper = render(ValidationView)
    await flushPromises()
    expect(wrapper.text()).toContain('50,00')
    expect(wrapper.text()).toContain('60.00 m²')
    expect(wrapper.text()).toContain('Ampliar sala')
    const proceed = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Validar e Ver 3D')!
    await proceed.trigger('click')
    expect(mocks.status).toHaveBeenCalledWith('VALIDATED')
    expect(mocks.push).toHaveBeenCalledWith('/editor')
  })
  it('shows an image failure instead of an endless loading state', async () => {
    mocks.fetch.mockRejectedValue(new Error('offline'))
    const wrapper = render(ValidationView)
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain('Não foi possível carregar a planta')
  })
})
