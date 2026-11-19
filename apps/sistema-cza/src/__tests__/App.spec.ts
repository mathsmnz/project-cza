import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import App from '../App.vue'
import LoginCard from '../components/LoginCard.vue'
import HomeView from '../views/HomeView.vue'
import AboutView from '../views/AboutView.vue'

const mocks = vi.hoisted(() => ({ login: vi.fn(), push: vi.fn(), watchAuth: vi.fn() }))
const route = reactive<{ name: string; query: { redirect?: string } }>({ name: 'home', query: {} })
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ push: mocks.push }) }))
vi.mock('../stores/auth', () => ({ useAuthStore: () => ({ login: mocks.login }) }))
vi.mock('../util/authWatcher', () => ({ useAuthWatcher: mocks.watchAuth }))
vi.mock('../components/navigation/NavBar.vue', () => ({
  default: { template: '<nav data-legacy-navbar />' },
}))
vi.mock('../components/navigation/JourneyNavBar.vue', () => ({
  default: { template: '<nav data-public-navbar />' },
}))
const wrappers: { unmount: () => void }[] = []
function keep<T extends { unmount: () => void }>(wrapper: T) {
  wrappers.push(wrapper)
  return wrapper
}
beforeEach(() => {
  vi.resetAllMocks()
  route.name = 'home'
  route.query = {}
})
afterEach(() => wrappers.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('customer app public pages', () => {
  it('retains shared navigation and constrains the viewport when entering the editor', async () => {
    const wrapper = keep(
      mount(App, { global: { stubs: { RouterView: { template: '<div data-page />' } } } }),
    )
    expect(wrapper.find('[data-public-navbar]').exists()).toBe(true)
    expect(wrapper.find('main').attributes('class')).toBe('overflow-auto min-h-0 h-full w-full')
    route.name = 'editor'
    await flushPromises()
    expect(wrapper.attributes('class')).toBe(
      'grid grid-rows-[auto_minmax(0,1fr)] h-dvh w-full min-w-0 font-montserrat overflow-hidden',
    )
    expect(wrapper.find('main').attributes('class')).toBe('overflow-hidden min-h-0 h-full w-full')
    expect(wrapper.find('[data-legacy-navbar]').exists()).toBe(false)
    expect(wrapper.find('[data-public-navbar]').exists()).toBe(true)
    expect(mocks.watchAuth).toHaveBeenCalledOnce()
    route.name = 'login'
    await flushPromises()
    expect(wrapper.find('[data-public-navbar]').exists()).toBe(true)
    expect(wrapper.find('[data-legacy-navbar]').exists()).toBe(false)
  })

  it('preserves the object-shaped auth request and safe redirect', async () => {
    route.query.redirect = '/editor?project=demo'
    mocks.login.mockResolvedValue(true)
    const wrapper = keep(mount(LoginCard))
    await wrapper.find('input[type="email"]').setValue('demo@example.com')
    await wrapper.find('input[type="password"]').setValue('test-password')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mocks.login).toHaveBeenCalledWith({
      email: 'demo@example.com',
      password: 'test-password',
    })
    expect(mocks.push).toHaveBeenCalledWith('/editor?project=demo')
  })

  it('rejects external redirect destinations after login', async () => {
    route.query.redirect = '//external.example/path'
    mocks.login.mockResolvedValue(true)
    const wrapper = keep(mount(LoginCard))
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mocks.push).toHaveBeenCalledWith('/')
  })

  it('shows failed login inline and permits retry', async () => {
    mocks.login.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('offline'))
    const wrapper = keep(mount(LoginCard))
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain('Confira seu e-mail')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain('Não foi possível entrar')
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('keeps the landing action pointed at preflight and preserves explanatory About copy', () => {
    const home = keep(
      mount(HomeView, {
        global: {
          stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } },
        },
      }),
    )
    expect(home.find('a').attributes('href')).toBe('/preflight')
    const about = keep(mount(AboutView))
    expect(about.text()).toContain('Como Funciona')
  })
})
