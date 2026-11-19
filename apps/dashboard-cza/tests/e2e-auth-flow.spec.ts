import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { authApi } from '../src/stores/auth'
import SetupCard from '../src/components/SetupCard.vue'
import CreateUser from '../src/components/dashboard/modals/user/CreateUser.vue'
import ActivationCard from '../src/components/ActivationCard.vue'
import LoginCard from '../src/components/LoginCard.vue'
import PasswordCard from '../src/components/PasswordCard.vue'
import { useAuthStore } from '../src/stores/auth'
import { synchronizedTokenRefresh, SYNC_STORAGE_KEY } from '../src/api/axios'
import type { TokenValidationResponse } from '../src/types/types'

// Hoisted mocks for Router, Toasts, and API
const mocks = vi.hoisted(() => ({
  getSetupStatus: vi.fn(),
  executeSetup: vi.fn(),
  getInvitationByToken: vi.fn(),
  completeRegistration: vi.fn(),
  fetchRecoveryToken: vi.fn(),
  resetPassword: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  addToast: vi.fn(),
  setSystemInitialized: vi.fn(),
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRouter: () => ({
      push: mocks.push,
      replace: mocks.replace,
      go: vi.fn(),
    }),
    useRoute: () => ({
      query: { token: 'mock-test-token' },
      meta: { title: 'Test' },
    }),
  }
})

vi.mock('@/router', () => ({
  default: {
    push: mocks.push,
    replace: mocks.replace,
  },
  setSystemInitialized: mocks.setSystemInitialized,
}))

vi.mock('../src/stores/toast.ts', () => ({
  useToastStore: () => ({
    addToast: mocks.addToast,
    addApiError: vi.fn(),
  }),
}))

vi.mock('../src/api/axios.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/axios.ts')>()
  return {
    ...actual,
    getSetupStatus: mocks.getSetupStatus,
    executeSetup: mocks.executeSetup,
    getInvitationByToken: mocks.getInvitationByToken,
    completeRegistration: mocks.completeRegistration,
    fetchRecoveryToken: mocks.fetchRecoveryToken,
    resetPassword: mocks.resetPassword,
  }
})

describe('Milestone 6: Frontend End-to-End Auth Hardening Flow', () => {
  const wrappers: { unmount: () => void }[] = []
  function keep<T extends { unmount: () => void }>(wrapper: T): T {
    wrappers.push(wrapper)
    return wrapper
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()

    // Dialog mock for native HTMLDialogElement
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
  })

  afterEach(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
    document.body.innerHTML = ''
    localStorage.clear()
  })

  // =========================================================================
  // 1. Greenfield First-Run Setup Flow (SetupCard.vue)
  // =========================================================================
  describe('Phase 1: Greenfield First-Run Setup Flow', () => {
    it('checks status, renders setup secret field, and executes setup successfully with redirect', async () => {
      mocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: true })
      mocks.executeSetup.mockResolvedValue({ id: 'admin-uuid-1', username: 'superadmin' })

      const wrapper = keep(mount(SetupCard, { global: { plugins: [createPinia()] } }))
      await flushPromises()

      expect(mocks.getSetupStatus).toHaveBeenCalled()
      expect(wrapper.find('input[placeholder*="chave secreta"]').exists()).toBe(true)

      // Fill in operator administrator credentials
      await wrapper.find('input[placeholder*="chave secreta"]').setValue('deployment-secret-xyz')
      await wrapper.find('input[autocomplete="given-name"]').setValue('Super')
      await wrapper.find('input[autocomplete="family-name"]').setValue('Admin')
      await wrapper.find('input[autocomplete="username"]').setValue('superadmin')
      await wrapper.find('input[autocomplete="email"]').setValue('admin@cza.local')

      const passwordInputs = wrapper.findAll('input[autocomplete="new-password"]')
      await passwordInputs[0]!.setValue('ValidMasterPass123!')
      await passwordInputs[1]!.setValue('ValidMasterPass123!')

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(mocks.executeSetup).toHaveBeenCalledWith(
        {
          name: 'Super',
          lastName: 'Admin',
          username: 'superadmin',
          email: 'admin@cza.local',
          password: 'ValidMasterPass123!',
        },
        'deployment-secret-xyz',
      )
      expect(mocks.setSystemInitialized).toHaveBeenCalledWith(true)
      expect(mocks.addToast).toHaveBeenCalledWith(
        expect.stringContaining('Administrador configurado com sucesso'),
        'success',
      )
      expect(mocks.push).toHaveBeenCalledWith('/login')
    })

    it('displays structured feedback when another operator initialized concurrently (409 Conflict)', async () => {
      mocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })
      mocks.executeSetup.mockRejectedValue({
        response: {
          status: 409,
          data: {
            code: 'SETUP_ALREADY_INITIALIZED',
            message: 'System has already been initialized',
          },
        },
      })

      const wrapper = keep(mount(SetupCard, { global: { plugins: [createPinia()] } }))
      await flushPromises()

      await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
      await wrapper.find('input[autocomplete="username"]').setValue('admin')
      await wrapper.find('input[autocomplete="email"]').setValue('admin@cza.local')

      const passwordInputs = wrapper.findAll('input[autocomplete="new-password"]')
      await passwordInputs[0]!.setValue('ValidPass123!')
      await passwordInputs[1]!.setValue('ValidPass123!')

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(mocks.addToast).toHaveBeenCalledWith(
        expect.stringContaining('já foi inicializado por outro operador'),
        'alert',
      )
      expect(mocks.push).toHaveBeenCalledWith('/login')
    })

    it('enforces client-side validation for password mismatch and 72-byte boundary', async () => {
      mocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })
      const wrapper = keep(mount(SetupCard, { global: { plugins: [createPinia()] } }))
      await flushPromises()

      await wrapper.find('input[autocomplete="given-name"]').setValue('Operator')
      await wrapper.find('input[autocomplete="username"]').setValue('operator')
      await wrapper.find('input[autocomplete="email"]').setValue('operator@cza.local')

      const passwordInputs = wrapper.findAll('input[autocomplete="new-password"]')

      // Password mismatch
      await passwordInputs[0]!.setValue('Password123!')
      await passwordInputs[1]!.setValue('DifferentPassword123!')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.text()).toContain('As senhas não coincidem')
      expect(mocks.executeSetup).not.toHaveBeenCalled()

      // Exceeds 72 bytes
      const longPass = 'B'.repeat(73)
      await passwordInputs[0]!.setValue(longPass)
      await passwordInputs[1]!.setValue(longPass)
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.text()).toContain('72 bytes')
      expect(mocks.executeSetup).not.toHaveBeenCalled()
    })
  })

  // =========================================================================
  // 2. Admin User Invitation Flow (CreateUser.vue)
  // =========================================================================
  describe('Phase 2: Admin User Invitation Flow', () => {
    it('dispatches invitation creation with project binding, renders link, and provides copy button', async () => {
      const availableProjects = [
        { id: 'proj-1', name: 'Project Alpha' },
        { id: 'proj-2', name: 'Project Beta' },
      ]

      const wrapper = keep(
        mount(CreateUser, {
          props: { availableProjects },
          attachTo: document.body,
        }),
      )

      const emailInput = document.querySelector('input[type="email"]') as HTMLInputElement
      expect(emailInput).not.toBeNull()
      emailInput.value = 'newuser@cza.local'
      emailInput.dispatchEvent(new Event('input'))

      const selectRole = document.querySelector('select') as HTMLSelectElement
      selectRole.value = 'ADMIN'
      selectRole.dispatchEvent(new Event('change'))

      // Select Project Alpha
      const checkbox = document.querySelector('input[type="checkbox"]') as HTMLInputElement
      checkbox.checked = true
      checkbox.dispatchEvent(new Event('change'))

      // Submit form
      const form = document.querySelector('form')!
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await flushPromises()

      expect(wrapper.emitted('create-invitation')).toHaveLength(1)
      const [emittedData, onSuccess] = wrapper.emitted('create-invitation')![0]! as [
        any,
        (link: string) => void,
        () => void,
      ]

      expect(emittedData.email).toBe('newuser@cza.local')
      expect(emittedData.role).toBe('ADMIN')

      // Invoke success callback
      const mockLink = 'https://dashboard.cza.local/activate?token=invite-token-123'
      onSuccess(mockLink)
      await flushPromises()

      const linkInput = document.querySelector('input[readonly]') as HTMLInputElement
      expect(linkInput).not.toBeNull()
      expect(linkInput.value).toBe(mockLink)
      expect(document.body.textContent).toContain('Copiar')
    })

    it('displays structured error feedback when invitation creation fails (e.g. 409 EMAIL_EXISTS)', async () => {
      const wrapper = keep(
        mount(CreateUser, {
          props: { availableProjects: [] },
          attachTo: document.body,
        }),
      )

      const emailInput = document.querySelector('input[type="email"]') as HTMLInputElement
      emailInput.value = 'duplicate@cza.local'
      emailInput.dispatchEvent(new Event('input'))

      const form = document.querySelector('form')!
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await flushPromises()

      const [, , onError] = wrapper.emitted('create-invitation')![0]! as [
        any,
        (link: string) => void,
        () => void,
      ]

      // Invoke error callback
      onError()
      await flushPromises()

      expect(document.body.textContent).toContain('Não foi possível criar o convite')
      // Ensure fields remain available to retry
      expect(emailInput.disabled).toBe(false)
    })
  })

  // =========================================================================
  // 3. User Account Activation Flow (ActivationCard.vue)
  // =========================================================================
  describe('Phase 3: User Account Activation Flow', () => {
    it('loads invitation details on mount, completes registration, and redirects to login', async () => {
      mocks.getInvitationByToken.mockResolvedValue({
        email: 'invited.person@cza.local',
        role: 'USER',
        status: 'PENDING',
      })
      mocks.completeRegistration.mockResolvedValue({
        id: 'user-new-id',
        username: 'new_person',
        email: 'invited.person@cza.local',
      })

      const wrapper = keep(
        mount(ActivationCard, {
          props: { token: 'valid-activation-token' },
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      expect(mocks.getInvitationByToken).toHaveBeenCalledWith('valid-activation-token')
      expect(wrapper.find('input[type="email"]').element.value).toBe('invited.person@cza.local')

      // Fill in user details
      await wrapper.find('input[autocomplete="given-name"]').setValue('Person')
      await wrapper.find('input[autocomplete="family-name"]').setValue('User')
      await wrapper.find('input[autocomplete="username"]').setValue('new_person')

      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue('MySecureActivationPass123!')
      await passwords[1]!.setValue('MySecureActivationPass123!')

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(mocks.completeRegistration).toHaveBeenCalledWith('valid-activation-token', {
        name: 'Person',
        lastName: 'User',
        username: 'new_person',
        password: 'MySecureActivationPass123!',
      })
      expect(mocks.addToast).toHaveBeenCalledWith(
        expect.stringContaining('Cadastro concluído com sucesso'),
        'success',
      )
      expect(mocks.push).toHaveBeenCalledWith('/login')
    })

    it('displays structured error when invitation token is invalid or expired', async () => {
      mocks.getInvitationByToken.mockRejectedValue({
        response: {
          status: 400,
          data: {
            code: 'INVALID_REGISTRATION_TOKEN',
            message: 'The registration token is invalid or expired.',
          },
        },
      })

      const wrapper = keep(
        mount(ActivationCard, {
          props: { token: 'expired-token-xyz' },
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      expect(wrapper.text()).toContain('The registration token is invalid or expired')
      expect(mocks.addToast).toHaveBeenCalledWith(
        'The registration token is invalid or expired.',
        'error',
      )
    })
  })

  // =========================================================================
  // 4. User Authentication & Login Flow (LoginCard.vue)
  // =========================================================================
  describe('Phase 4: User Authentication & Login Flow', () => {
    it('authenticates with normalized email, populates Pinia store, and navigates to target path', async () => {
      const pinia = createPinia()
      setActivePinia(pinia)
      const auth = useAuthStore(pinia)

      const loginSpy = vi.spyOn(auth, 'login').mockImplementation(async (email, password) => {
        auth.setAccessToken('mock-access-token-123')
        auth.setUser({
          id: 'user-uuid-1',
          username: 'alice',
          email: 'alice@cza.local',
          name: 'Alice',
          lastname: 'Liddell',
        })
        return {
          accessToken: 'mock-access-token-123',
          user: auth.user!,
        }
      })

      const wrapper = keep(mount(LoginCard, { global: { plugins: [pinia] } }))

      await wrapper.find('input[type="email"]').setValue('   Alice@CZA.Local   ')
      await wrapper.find('input[type="password"]').setValue('ValidLoginPass123!')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(loginSpy).toHaveBeenCalledWith('Alice@CZA.Local', 'ValidLoginPass123!')
      expect(auth.isAuthenticated).toBe(true)
      expect(auth.user?.username).toBe('alice')
      expect(mocks.push).toHaveBeenCalledWith('/')
    })

    it('renders generic credential error feedback inline when login fails (401)', async () => {
      const pinia = createPinia()
      setActivePinia(pinia)
      const auth = useAuthStore(pinia)
      vi.spyOn(auth, 'login').mockResolvedValue(false as any)

      const wrapper = keep(mount(LoginCard, { global: { plugins: [pinia] } }))

      await wrapper.find('input[type="email"]').setValue('user@example.com')
      await wrapper.find('input[type="password"]').setValue('WrongPassword123!')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.find('[role="alert"]').text()).toContain('Confira seu e-mail e senha')
      expect(auth.isAuthenticated).toBe(false)
      expect(mocks.push).not.toHaveBeenCalled()
    })
  })

  // =========================================================================
  // 5. Cross-Tab Synchronized Refresh with Web Locks (synchronizedTokenRefresh)
  // =========================================================================
  describe('Phase 5: Cross-Tab Synchronized Token Refresh (Web Locks)', () => {
    class MockWebLocksManager {
      private lockQueue: Array<() => Promise<any>> = []
      private isLocked = false

      async request(name: string, callback: () => Promise<any>): Promise<any> {
        return new Promise((resolve, reject) => {
          this.lockQueue.push(async () => {
            try {
              const res = await callback()
              resolve(res)
            } catch (err) {
              reject(err)
            }
          })
          this.processQueue()
        })
      }

      private async processQueue() {
        if (this.isLocked) return
        this.isLocked = true
        while (this.lockQueue.length > 0) {
          const job = this.lockQueue.shift()!
          await job()
        }
        this.isLocked = false
      }
    }

    it('coordinates 4 concurrent tabs/callers hitting 401: exactly 1 network call, zero replay triggers', async () => {
      const auth = useAuthStore()
      auth.setAccessToken('stale-jwt-token')

      const locksManager = new MockWebLocksManager()
      Object.defineProperty(navigator, 'locks', {
        value: {
          request: (name: string, cb: () => Promise<any>) => locksManager.request(name, cb),
        },
        configurable: true,
        writable: true,
      })

      let networkRefreshCallCount = 0
      const freshlyRotatedToken = 'fresh-rotated-jwt-token-456'

      vi.spyOn(auth, 'refresh').mockImplementation(async () => {
        networkRefreshCallCount++
        await new Promise((resolve) => setTimeout(resolve, 20))
        auth.setAccessToken(freshlyRotatedToken)
        auth.setUser({
          id: 'user-id-1',
          username: 'alice',
          email: 'alice@example.com',
          name: 'Alice',
          lastname: 'Liddell',
        })
        return freshlyRotatedToken
      })

      // 4 concurrent tabs trigger synchronizedTokenRefresh
      const [res1, res2, res3, res4] = await Promise.all([
        synchronizedTokenRefresh('stale-jwt-token'),
        synchronizedTokenRefresh('stale-jwt-token'),
        synchronizedTokenRefresh('stale-jwt-token'),
        synchronizedTokenRefresh('stale-jwt-token'),
      ])

      expect(networkRefreshCallCount).toBe(1)
      expect(res1).toBe(freshlyRotatedToken)
      expect(res2).toBe(freshlyRotatedToken)
      expect(res3).toBe(freshlyRotatedToken)
      expect(res4).toBe(freshlyRotatedToken)

      // Storage sync verify
      const savedSync = JSON.parse(localStorage.getItem(SYNC_STORAGE_KEY) || '{}')
      expect(savedSync.token).toBe(freshlyRotatedToken)
    })
  })

  // =========================================================================
  // 6. User Logout Flow (useAuthStore)
  // =========================================================================
  describe('Phase 6: User Logout Flow', () => {
    it('revokes session, clears Pinia state, and redirects to home', async () => {
      const pinia = createPinia()
      setActivePinia(pinia)
      const auth = useAuthStore(pinia)
      auth.setAccessToken('valid-jwt-token-to-revoke')
      auth.setUser({
        id: 'user-logout-id',
        username: 'bob',
        email: 'bob@cza.local',
        name: 'Bob',
        lastname: 'Builder',
      })

      expect(auth.isAuthenticated).toBe(true)

      const reqSpy = vi.spyOn(authApi, 'post').mockResolvedValue({ data: {}, status: 200 })

      await auth.logout()

      expect(auth.accessToken).toBeNull()
      expect(auth.user).toBeNull()
      expect(auth.isAuthenticated).toBe(false)
      expect(mocks.push).toHaveBeenCalledWith('/')
      reqSpy.mockRestore()
    })
  })

  // =========================================================================
  // 7. Password Recovery & Reset Flow (PasswordCard.vue)
  // =========================================================================
  describe('Phase 7: Password Recovery & Reset Flow', () => {
    it('validates recovery token on mount, executes password reset, and redirects to login', async () => {
      const mockRecoveryResponse: TokenValidationResponse = {
        valid: true,
        recovery: {
          id: 'recovery-uuid-1',
          email: 'charlie@cza.local',
          token: 'recovery-token-charlie',
          expiryDate: new Date(Date.now() + 3600000).toISOString(),
          status: 'PENDING',
        },
      }
      mocks.fetchRecoveryToken.mockResolvedValue(mockRecoveryResponse)
      mocks.resetPassword.mockResolvedValue({ status: 'USED' })

      const wrapper = keep(
        mount(PasswordCard, {
          props: { token: 'recovery-token-charlie' },
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      expect(mocks.fetchRecoveryToken).toHaveBeenCalledWith('recovery-token-charlie')
      expect(wrapper.text()).toContain('charlie@cza.local')

      const passwordInputs = wrapper.findAll('input[type="password"]')
      await passwordInputs[0]!.setValue('BrandNewResetPassword123!')
      await passwordInputs[1]!.setValue('BrandNewResetPassword123!')

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(mocks.resetPassword).toHaveBeenCalledWith({
        token: 'recovery-token-charlie',
        password: 'BrandNewResetPassword123!',
      })
      expect(mocks.addToast).toHaveBeenCalledWith('Senha redefinida com sucesso!', 'success')
      expect(wrapper.text()).toContain('Senha redefinida com sucesso')
    })

    it('displays structured error when recovery token is invalid or expired', async () => {
      mocks.fetchRecoveryToken.mockResolvedValue({ valid: false })

      const wrapper = keep(
        mount(PasswordCard, {
          props: { token: 'expired-recovery-token' },
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      expect(wrapper.text()).toContain('Este link de recuperação é inválido ou expirou')
      expect(mocks.addToast).toHaveBeenCalledWith(
        'Este link de recuperação é inválido ou expirou.',
        'error',
      )
      expect(wrapper.find('form').exists()).toBe(false)
    })
  })
})
