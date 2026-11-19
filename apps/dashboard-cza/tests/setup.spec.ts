import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import SetupCard from '../src/components/SetupCard.vue'
import ActivateView from '../src/views/ActivateView.vue'
import PasswordView from '../src/views/PasswordView.vue'
import { extractApiError } from '../src/util/apiError'

const mocks = vi.hoisted(() => ({
  getSetupStatus: vi.fn(),
  executeSetup: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  addToast: vi.fn(),
  setSystemInitialized: vi.fn(),
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRouter: () => ({ push: mocks.push, replace: mocks.replace, go: vi.fn() }),
    useRoute: () => ({ query: { token: 'mock-query-token' } }),
  }
})

vi.mock('@/router', () => ({
  setSystemInitialized: mocks.setSystemInitialized,
}))

vi.mock('../src/stores/toast.ts', () => ({
  useToastStore: () => ({ addToast: mocks.addToast }),
}))

vi.mock('../src/api/axios.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/axios.ts')>()
  return {
    ...actual,
    getSetupStatus: mocks.getSetupStatus,
    executeSetup: mocks.executeSetup,
  }
})

describe('Feature 38: SetupCard Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('checks setup status on mount and displays secret field when secretRequired is true', async () => {
    mocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: true })

    const wrapper = mount(SetupCard, {
      global: { plugins: [createPinia()] },
    })

    await flushPromises()

    expect(mocks.getSetupStatus).toHaveBeenCalled()
    expect(wrapper.text()).toContain('Chave Secreta de Configuração')
    expect(wrapper.find('input[placeholder*="chave secreta"]').exists()).toBe(true)
  })

  it('hides secret field when secretRequired is false', async () => {
    mocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })

    const wrapper = mount(SetupCard, {
      global: { plugins: [createPinia()] },
    })

    await flushPromises()

    expect(mocks.getSetupStatus).toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('Chave Secreta de Configuração')
  })

  it('redirects to /login when system is already initialized', async () => {
    mocks.getSetupStatus.mockResolvedValue({ initialized: true, secretRequired: false })

    mount(SetupCard, {
      global: { plugins: [createPinia()] },
    })

    await flushPromises()

    expect(mocks.addToast).toHaveBeenCalledWith(
      expect.stringContaining('já foi inicializado'),
      'alert',
    )
  })

  it('blocks submission on password mismatch', async () => {
    mocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })

    const wrapper = mount(SetupCard, {
      global: { plugins: [createPinia()] },
    })

    await flushPromises()

    await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
    await wrapper.find('input[autocomplete="username"]').setValue('admin')
    await wrapper.find('input[autocomplete="email"]').setValue('admin@test.com')

    const passwords = wrapper.findAll('input[autocomplete="new-password"]')
    await passwords[0]!.setValue('Password123!')
    await passwords[1]!.setValue('DifferentPassword!')

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('As senhas não coincidem')
    expect(mocks.executeSetup).not.toHaveBeenCalled()
  })

  it('blocks submission when password exceeds 72 bytes', async () => {
    mocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })

    const wrapper = mount(SetupCard, {
      global: { plugins: [createPinia()] },
    })

    await flushPromises()

    const longPassword = 'a'.repeat(73)
    const passwords = wrapper.findAll('input[autocomplete="new-password"]')
    await passwords[0]!.setValue(longPassword)
    await passwords[1]!.setValue(longPassword)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('72 bytes')
    expect(mocks.executeSetup).not.toHaveBeenCalled()
  })

  it('executes setup and redirects to /login upon success', async () => {
    mocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: true })
    mocks.executeSetup.mockResolvedValue({ id: 'admin-uuid', username: 'admin' })

    const wrapper = mount(SetupCard, {
      global: { plugins: [createPinia()] },
    })

    await flushPromises()

    const secretInput = wrapper.find('input[placeholder*="chave secreta"]')
    await secretInput.setValue('my-secret-key')

    await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
    await wrapper.find('input[autocomplete="username"]').setValue('admin')
    await wrapper.find('input[autocomplete="email"]').setValue('admin@example.com')

    const passwords = wrapper.findAll('input[autocomplete="new-password"]')
    await passwords[0]!.setValue('Password123!')
    await passwords[1]!.setValue('Password123!')

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mocks.executeSetup).toHaveBeenCalledWith(
      {
        name: 'Admin',
        lastName: undefined,
        username: 'admin',
        email: 'admin@example.com',
        password: 'Password123!',
      },
      'my-secret-key',
    )
    expect(mocks.push).toHaveBeenCalledWith('/login')
  })

  it('redirects to /login when concurrent initialization 409 conflict occurs', async () => {
    mocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })
    const conflictErr = {
      response: {
        status: 409,
        data: {
          code: 'SETUP_ALREADY_INITIALIZED',
          message: 'System has already been initialized',
        },
      },
    }
    mocks.executeSetup.mockRejectedValue(conflictErr)

    const wrapper = mount(SetupCard, {
      global: { plugins: [createPinia()] },
    })

    await flushPromises()

    await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
    await wrapper.find('input[autocomplete="username"]').setValue('admin')
    await wrapper.find('input[autocomplete="email"]').setValue('admin@example.com')

    const passwords = wrapper.findAll('input[autocomplete="new-password"]')
    await passwords[0]!.setValue('Password123!')
    await passwords[1]!.setValue('Password123!')

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mocks.push).toHaveBeenCalledWith('/login')
    expect(mocks.addToast).toHaveBeenCalledWith(
      expect.stringContaining('já foi inicializado por outro operador'),
      'alert',
    )
  })
})

describe('Feature 42: View Prop Binding & Error Parsing', () => {
  it('correctly extracts structured API error messages and fieldErrors', () => {
    const errorPayload = {
      response: {
        data: {
          status: 'ERROR',
          code: 'VALIDATION_FAILED',
          message: 'Validation failed for request',
          fieldErrors: [
            { field: 'email', message: 'must be a well-formed email address' },
            { field: 'password', message: 'exceeds 72 bytes' },
          ],
        },
      },
    }

    const extracted = extractApiError(errorPayload)
    expect(extracted.code).toBe('VALIDATION_FAILED')
    expect(extracted.message).toContain('email: must be a well-formed email address')
    expect(extracted.fieldErrors).toEqual({
      email: 'must be a well-formed email address',
      password: 'exceeds 72 bytes',
    })
  })

  it('ActivateView correctly binds token prop to ActivationCard', () => {
    const wrapper = mount(ActivateView, {
      global: {
        plugins: [createPinia()],
        stubs: { ActivationCard: { template: '<div id="stub" :data-token="token"></div>', props: ['token'] } },
      },
    })
    const stub = wrapper.find('#stub')
    expect(stub.attributes('data-token')).toBe('mock-query-token')
  })

  it('PasswordView correctly binds token prop to PasswordCard', () => {
    const wrapper = mount(PasswordView, {
      global: {
        plugins: [createPinia()],
        stubs: { PasswordCard: { template: '<div id="stub" :data-token="token"></div>', props: ['token'] } },
      },
    })
    const stub = wrapper.find('#stub')
    expect(stub.attributes('data-token')).toBe('mock-query-token')
  })
})
