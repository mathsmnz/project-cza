import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import CreateUser from '../src/components/dashboard/modals/user/CreateUser.vue'
import EditUser from '../src/components/dashboard/modals/user/EditUser.vue'
import LoginCard from '../src/components/LoginCard.vue'
import ActivationCard from '../src/components/ActivationCard.vue'
import AnalyticsPanel from '../src/components/dashboard/analytics/AnalyticsPanel.vue'
import ArmPanel from '../src/components/dashboard/arm/ArmPanel.vue'

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  telemetry: vi.fn(),
  registration: vi.fn(),
  invitation: vi.fn(),
  fetchProjects: vi.fn(),
  listArmRuns: vi.fn(),
  createArmRun: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
}))
vi.mock('../src/stores/auth.ts', () => ({ useAuthStore: () => ({ login: mocks.login }) }))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  useRoute: () => ({ query: { token: 'test-invitation' } }),
}))
vi.mock('../src/api/axios.ts', () => ({
  getAllTelemetry: mocks.telemetry,
  completeRegistration: mocks.registration,
  getInvitationByToken: mocks.invitation,
  fetchProjects: mocks.fetchProjects,
  listArmRuns: mocks.listArmRuns,
  createArmRun: mocks.createArmRun,
}))

const wrappers: { unmount: () => void }[] = []
function keep<T extends { unmount: () => void }>(wrapper: T) {
  wrappers.push(wrapper)
  return wrapper
}
beforeEach(() => {
  vi.resetAllMocks()
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

describe('dashboard rollout', () => {
  it('keeps invitation failures visible and allows retry without duplicate submissions', async () => {
    const wrapper = keep(
      mount(CreateUser, { props: { availableProjects: [] }, attachTo: document.body }),
    )
    const form = document.querySelector('form')!
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(wrapper.emitted('create-invitation')).toHaveLength(1)
    ;(wrapper.emitted('create-invitation')![0]![2] as () => void)()
    await flushPromises()
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'Não foi possível criar',
    )
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(wrapper.emitted('create-invitation')).toHaveLength(2)
  })

  it('blocks saving/dismissing a busy user dialog and displays parent errors', async () => {
    const wrapper = keep(
      mount(EditUser, {
        props: { user: null, busy: true, error: 'Falha ao salvar' },
        attachTo: document.body,
      }),
    )
    document
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    document.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }))
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(wrapper.emitted('cancel')).toBeUndefined()
    expect(document.body.textContent).toContain('Falha ao salvar')
    await wrapper.setProps({ busy: false })
    document
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(wrapper.emitted('save')).toHaveLength(1)
  })

  it('supports login form submission and shows failed credentials inline', async () => {
    mocks.login.mockResolvedValue(false)
    const wrapper = keep(mount(LoginCard, { global: { plugins: [createPinia()] } }))
    await wrapper.find('input[type="email"]').setValue('demo@example.com')
    await wrapper.find('input[type="password"]').setValue('test-password')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mocks.login).toHaveBeenCalledWith('demo@example.com', 'test-password')
    expect(wrapper.find('[role="alert"]').text()).toContain('Confira seu e-mail')
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('keeps registration fields available after password mismatch', async () => {
    mocks.invitation.mockResolvedValue({ email: 'demo@example.com' })
    const wrapper = keep(
      mount(ActivationCard, {
        props: { token: 'test-invitation' },
        global: { plugins: [createPinia()] },
      }),
    )
    await flushPromises()
    const passwords = wrapper.findAll('input[type="password"]')
    await passwords[0]!.setValue('password-one')
    await passwords[1]!.setValue('password-two')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('form').exists()).toBe(true)
    expect(wrapper.text()).toContain('As senhas não coincidem')
    expect(mocks.registration).not.toHaveBeenCalled()
  })

  it('renders telemetry errors with an actionable retry', async () => {
    mocks.telemetry.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([])
    const wrapper = keep(mount(AnalyticsPanel, { global: { plugins: [createPinia()] } }))
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Nenhuma sessão registrada')
    expect(mocks.telemetry).toHaveBeenCalledTimes(2)
  })

  it('keeps ARM category selection operable with pressed-state feedback', async () => {
    mocks.fetchProjects.mockResolvedValue([])
    mocks.listArmRuns.mockResolvedValue([])
    const wrapper = keep(mount(ArmPanel))
    await flushPromises()
    const buttons = wrapper.findAll('button[aria-pressed]')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]!.attributes('aria-pressed')).toBe('true')
    await buttons[1]!.trigger('click')
    expect(buttons[1]!.attributes('aria-pressed')).toBe('true')
    expect(buttons[0]!.attributes('aria-pressed')).toBe('false')
  })
})
