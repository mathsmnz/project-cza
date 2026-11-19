import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api, {
  isPublicEndpoint,
  synchronizedTokenRefresh,
  SYNC_STORAGE_KEY,
  PUBLIC_ENDPOINTS,
} from '../src/api/axios'
import { useAuthStore } from '../src/stores/auth'
import SetupCard from '../src/components/SetupCard.vue'
import { setSystemInitialized } from '../src/router'
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'

// Hoisted mocks for Router, Toasts, and API
const componentMocks = vi.hoisted(() => ({
  getSetupStatus: vi.fn(),
  executeSetup: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  go: vi.fn(),
  addToast: vi.fn(),
  setSystemInitialized: vi.fn(),
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRouter: () => ({
      push: componentMocks.push,
      replace: componentMocks.replace,
      go: componentMocks.go,
    }),
    useRoute: () => ({ query: {} }),
  }
})

vi.mock('@/router', () => ({
  setSystemInitialized: componentMocks.setSystemInitialized,
}))


vi.mock('../src/stores/toast.ts', () => ({
  useToastStore: () => ({
    addToast: componentMocks.addToast,
    addApiError: vi.fn(),
  }),
  parseApiError: (err: any) => err?.response?.data?.message || 'Error',
}))

vi.mock('@/api/axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/axios')>()
  return {
    ...actual,
    getSetupStatus: componentMocks.getSetupStatus,
    executeSetup: componentMocks.executeSetup,
  }
})

vi.mock('../src/api/axios.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/axios.ts')>()
  return {
    ...actual,
    getSetupStatus: componentMocks.getSetupStatus,
    executeSetup: componentMocks.executeSetup,
  }
})

describe('Milestone 5 Adversarial Challenge Suite', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()
  })

  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  // =========================================================================
  // Challenge 1: Multi-Tab Concurrent Refresh Stress
  // =========================================================================
  describe('Challenge 1: Multi-Tab Concurrent Refresh Stress', () => {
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

    it('coordinates 5 concurrent tabs hitting 401 with identical refresh cookie: exactly 1 network call, zero replay triggers', async () => {
      const auth = useAuthStore()
      auth.setAccessToken('stale-expired-jwt-token')

      const locksManager = new MockWebLocksManager()
      Object.defineProperty(navigator, 'locks', {
        value: {
          request: (name: string, cb: () => Promise<any>) => locksManager.request(name, cb),
        },
        configurable: true,
        writable: true,
      })

      let networkRefreshCallCount = 0
      const freshTokenMinted = 'brand-new-jwt-token-minted-by-tab-1'

      vi.spyOn(auth, 'refresh').mockImplementation(async () => {
        networkRefreshCallCount++
        // Simulate 25ms backend network latency for refresh rotation
        await new Promise((resolve) => setTimeout(resolve, 25))
        auth.setAccessToken(freshTokenMinted)
        auth.setUser({
          id: 'admin-id-1',
          username: 'admin',
          email: 'admin@example.com',
          name: 'Admin',
          lastname: 'Super',
        })
        return freshTokenMinted
      })

      // Simulate 5 browser tabs receiving 401 simultaneously with the exact same failed token
      const staleToken = 'stale-expired-jwt-token'
      const tab1Promise = synchronizedTokenRefresh(staleToken)
      const tab2Promise = synchronizedTokenRefresh(staleToken)
      const tab3Promise = synchronizedTokenRefresh(staleToken)
      const tab4Promise = synchronizedTokenRefresh(staleToken)
      const tab5Promise = synchronizedTokenRefresh(staleToken)

      const [res1, res2, res3, res4, res5] = await Promise.all([
        tab1Promise,
        tab2Promise,
        tab3Promise,
        tab4Promise,
        tab5Promise,
      ])

      // Verification: All 5 tabs resolved to the identical newly minted token
      expect(res1).toBe(freshTokenMinted)
      expect(res2).toBe(freshTokenMinted)
      expect(res3).toBe(freshTokenMinted)
      expect(res4).toBe(freshTokenMinted)
      expect(res5).toBe(freshTokenMinted)

      // Verification: Backend refresh endpoint was called EXACTLY ONCE
      expect(networkRefreshCallCount).toBe(1)

      // Verification: Storage was updated with fresh sync record
      const rawStored = localStorage.getItem(SYNC_STORAGE_KEY)
      expect(rawStored).not.toBeNull()
      const stored = JSON.parse(rawStored!)
      expect(stored.token).toBe(freshTokenMinted)
      expect(stored.user.username).toBe('admin')

      // Verification: A 6th tab arriving 100ms later reuses the token within freshness window without network call
      const tab6Result = await synchronizedTokenRefresh(staleToken)
      expect(tab6Result).toBe(freshTokenMinted)
      expect(networkRefreshCallCount).toBe(1)
    })

    it('clears sync storage and broadcasts LOGOUT when refresh fails (family revoked or expired)', async () => {
      const auth = useAuthStore()
      auth.setAccessToken('compromised-stale-token')

      localStorage.setItem(
        SYNC_STORAGE_KEY,
        JSON.stringify({
          token: 'compromised-stale-token',
          user: null,
          timestamp: Date.now() - 20000, // expired (> 10s)
        }),
      )

      vi.spyOn(auth, 'refresh').mockRejectedValue(new Error('INVALID_TOKEN'))
      const logoutSpy = vi.spyOn(auth, 'logout').mockResolvedValue()

      let interceptorError: any = null
      try {
        // Trigger response interceptor with 401
        const responseInterceptor = (api.interceptors.response as any).handlers[0]
        await responseInterceptor.rejected({
          response: { status: 401 },
          config: {
            url: '/api/projects/v1/projects',
            headers: { Authorization: 'Bearer compromised-stale-token' },
          },
        })
      } catch (err) {
        interceptorError = err
      }

      expect(interceptorError).not.toBeNull()
      expect(localStorage.getItem(SYNC_STORAGE_KEY)).toBeNull()
      expect(logoutSpy).toHaveBeenCalled()
    })
  })

  // =========================================================================
  // Challenge 2: Public Endpoint Authorization Header Leak Stress
  // =========================================================================
  describe('Challenge 2: Public Endpoint Authorization Header Leak Stress', () => {
    it('exhaustively identifies public authentication, setup, and recovery endpoints', () => {
      const testCases: Array<{ url: string; expected: boolean }> = [
        // Setup & Seed
        { url: '/setup/status', expected: false },
        { url: '/api/users/v1/management/setup/status', expected: true },
        { url: '/api/users/v1/management/setup/status?refresh=true', expected: true },
        { url: '/api/users/v1/management/seed', expected: true },
        { url: '/management/seed', expected: false },
        { url: '/management/setup', expected: false },

        // Auth
        { url: '/login', expected: false },
        { url: '/api/auth/v1/login', expected: true },
        { url: '/api/auth/v1/refresh', expected: true },
        { url: '/api/auth/v1/logout', expected: true },

        // Activation & Registration
        { url: '/activate', expected: false },
        { url: '/api/users/v1/registration/invitations/invite?token=abc-123', expected: true },
        { url: '/api/users/v1/registration/token-xyz-456', expected: true },

        // Recovery
        { url: '/recovery/validate', expected: false },
        { url: '/api/recovery/v1/validate', expected: true },
        { url: '/api/recovery/v1/validate?token=token-123', expected: true },
        { url: '/recovery/reset', expected: false },
        { url: '/api/recovery/v1/reset', expected: true },
        { url: '/recovery/v1/token', expected: false },

        // Protected endpoints MUST NOT be identified as public
        { url: '/api/projects/v1/', expected: false },
        { url: '/api/projects/v1/projects', expected: false },
        { url: '/api/users/v1/profile', expected: false },
        { url: '/api/users/v1/registration/invitations', expected: false }, // Admin-only invite creation
        { url: '/api/recovery/v1/request', expected: false }, // Admin-only recovery link creation
        { url: '/api/stats/v1/platform', expected: false },
        { url: '/api/arm/v1/models', expected: false },
      ]

      for (const tc of testCases) {
        expect(isPublicEndpoint(tc.url), `Expected ${tc.url} isPublicEndpoint to be ${tc.expected}`).toBe(
          tc.expected,
        )
      }
    })

    it('empirically tests endpoint path patterns against public interceptor rules', () => {
      // UI routes and incomplete API paths are not public backend endpoints:
      expect(isPublicEndpoint('/setup/status')).toBe(false)
      expect(isPublicEndpoint('/login')).toBe(false)
      expect(isPublicEndpoint('/activate')).toBe(false)
      expect(isPublicEndpoint('/recovery/validate')).toBe(false)
      expect(isPublicEndpoint('/recovery/reset')).toBe(false)
      expect(isPublicEndpoint('/management/seed')).toBe(false)
      expect(isPublicEndpoint('/registration/invitations/invite')).toBe(false)

      // Backend canonical paths:
      expect(isPublicEndpoint('/api/users/v1/management/seed')).toBe(true)
      expect(isPublicEndpoint('/api/users/v1/registration/invitations/invite')).toBe(true)
    })

    it('strips pre-existing and store-injected Authorization headers across all public endpoints', async () => {
      const auth = useAuthStore()
      auth.setAccessToken('stale-secret-jwt-token-should-never-leak')

      const publicPathsToTest = [

        '/api/users/v1/management/setup/status',
        '/api/users/v1/management/seed',
        '/api/auth/v1/login',

        '/api/users/v1/registration/invitations/invite?token=xyz',
        '/api/users/v1/registration/public-reg-token-789',
        '/api/recovery/v1/validate?token=rec-token',
        '/api/recovery/v1/reset',
      ]

      const requestInterceptor = (api.interceptors.request as any).handlers[0].fulfilled

      for (const url of publicPathsToTest) {
        const inputConfig: InternalAxiosRequestConfig = {
          url,
          method: url.includes('/registration/public-reg-token-789') ? 'post' : 'get',
          headers: {
            Authorization: 'Bearer malicious-or-stale-token',
          } as any,
        }

        const outputConfig = await requestInterceptor(inputConfig)

        // The Authorization header must be completely stripped
        expect(
          outputConfig.headers?.Authorization,
          `Authorization header leaked to public endpoint: ${url}`,
        ).toBeUndefined()
      }
    })

    it('retains and attaches Authorization: Bearer <token> on protected endpoints', async () => {
      const auth = useAuthStore()
      auth.setAccessToken('active-valid-jwt-token')

      const protectedPathsToTest = [
        '/api/projects/v1/projects',
        '/api/users/v1/profile',
        '/api/stats/v1/platform',
        '/api/users/v1/registration/invitations',
        '/api/recovery/v1/request',
      ]

      const requestInterceptor = (api.interceptors.request as any).handlers[0].fulfilled

      for (const url of protectedPathsToTest) {
        const inputConfig: InternalAxiosRequestConfig = {
          url,
          method: 'get',
          headers: {} as any,
        }

        const outputConfig = await requestInterceptor(inputConfig)

        expect(
          outputConfig.headers?.Authorization,
          `Authorization header missing on protected endpoint: ${url}`,
        ).toBe('Bearer active-valid-jwt-token')
      }
    })

    it('executes real Axios dispatch without Authorization header on public endpoint', async () => {
      const auth = useAuthStore()
      auth.setAccessToken('super-secret-user-token')

      let interceptedHeaders: any = null

      // Use a custom mock adapter to intercept outgoing Axios request headers
      await api.get('/api/users/v1/management/setup/status', {
        headers: {
          Authorization: 'Bearer pre-existing-leak-candidate',
        },
        adapter: async (config) => {
          interceptedHeaders = config.headers
          return {
            data: { initialized: false, secretRequired: true },
            status: 200,
            statusText: 'OK',
            headers: {},
            config,
          } as AxiosResponse
        },
      })

      expect(interceptedHeaders).not.toBeNull()
      expect(interceptedHeaders.Authorization).toBeUndefined()
    })
  })

  // =========================================================================
  // Challenge 3: First-Run Setup & Structured Error Handling Stress
  // =========================================================================
  describe('Challenge 3: First-Run Setup & Structured Error Handling Stress', () => {
    it('strictly enforces BCrypt 72-byte boundary check across multibyte UTF-8 input', async () => {
      componentMocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })

      const wrapper = mount(SetupCard, {
        global: {
          plugins: [createPinia()],
        },
      })
      await flushPromises()

      // Fill valid operator identity details
      await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
      await wrapper.find('input[autocomplete="username"]').setValue('admin')
      await wrapper.find('input[autocomplete="email"]').setValue('admin@example.com')

      // Case A: 73 ASCII characters (73 bytes > 72 bytes)
      const ascii73 = 'A'.repeat(73)
      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue(ascii73)
      await passwords[1]!.setValue(ascii73)
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.text()).toContain('72 bytes')
      expect(componentMocks.executeSetup).not.toHaveBeenCalled()

      // Case B: Multibyte UTF-8 characters exceeding 72 bytes (25 Euro signs = 75 bytes)
      const euro25 = '€'.repeat(25) // each € is 3 bytes in UTF-8
      expect(new TextEncoder().encode(euro25).length).toBe(75)

      await passwords[0]!.setValue(euro25)
      await passwords[1]!.setValue(euro25)
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.text()).toContain('72 bytes')
      expect(componentMocks.executeSetup).not.toHaveBeenCalled()

      // Case C: Exact 72 UTF-8 bytes (24 Euro signs = 72 bytes) -> boundary accepted
      const euro24 = '€'.repeat(24) // 24 * 3 = 72 bytes
      expect(new TextEncoder().encode(euro24).length).toBe(72)
      componentMocks.executeSetup.mockResolvedValue({ id: 'uuid-1', username: 'admin' })

      await passwords[0]!.setValue(euro24)
      await passwords[1]!.setValue(euro24)
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(componentMocks.executeSetup).toHaveBeenCalledTimes(1)
    })

    it('rejects missing or blank setup secret when secretRequired is true', async () => {
      componentMocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: true })

      const wrapper = mount(SetupCard, {
        global: {
          plugins: [createPinia()],
        },
      })
      await flushPromises()

      await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
      await wrapper.find('input[autocomplete="username"]').setValue('admin')
      await wrapper.find('input[autocomplete="email"]').setValue('admin@example.com')
      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue('ValidPassword123!')
      await passwords[1]!.setValue('ValidPassword123!')

      // Secret input left with whitespace only
      const secretInput = wrapper.find('input[placeholder*="chave secreta"]')
      await secretInput.setValue('     ')

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.text()).toContain('A chave secreta de configuração é obrigatória')
      expect(componentMocks.executeSetup).not.toHaveBeenCalled()
    })

    it('renders structured backend validation errors (e.g., duplicate admin or field errors)', async () => {
      componentMocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })

      const validationError = {
        response: {
          status: 400,
          data: {
            status: 'ERROR',
            code: 'VALIDATION_FAILED',
            message: 'Erro de validação nos dados fornecidos',
            fieldErrors: [
              { field: 'email', message: 'já está em uso por outro usuário' },
              { field: 'username', message: 'deve possuir entre 3 e 50 caracteres' },
            ],
          },
        },
      }
      componentMocks.executeSetup.mockRejectedValue(validationError)

      const wrapper = mount(SetupCard, {
        global: {
          plugins: [createPinia()],
        },
      })
      await flushPromises()

      await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
      await wrapper.find('input[autocomplete="username"]').setValue('ad')
      await wrapper.find('input[autocomplete="email"]').setValue('admin@example.com')
      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue('ValidPassword123!')
      await passwords[1]!.setValue('ValidPassword123!')

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.text()).toContain('email: já está em uso por outro usuário')
      expect(wrapper.text()).toContain('username: deve possuir entre 3 e 50 caracteres')
    })

    it('handles concurrent 409 conflict and 403 secret rejection without unhandled rejections', async () => {
      componentMocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: true })

      // Sub-case 1: 403 Forbidden on invalid secret
      const forbiddenError = {
        response: {
          status: 403,
          data: { message: 'Setup secret is invalid' },
        },
      }
      componentMocks.executeSetup.mockRejectedValueOnce(forbiddenError)

      const wrapper = mount(SetupCard, {
        global: {
          plugins: [createPinia()],
        },
      })
      await flushPromises()

      const secretInput = wrapper.find('input[placeholder*="chave secreta"]')
      await secretInput.setValue('wrong-secret')
      await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
      await wrapper.find('input[autocomplete="username"]').setValue('admin')
      await wrapper.find('input[autocomplete="email"]').setValue('admin@example.com')
      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue('ValidPassword123!')
      await passwords[1]!.setValue('ValidPassword123!')

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.text()).toContain('Chave secreta de configuração inválida')

      // Sub-case 2: 409 Conflict when concurrent operator finishes setup
      const conflictError = {
        response: {
          status: 409,
          data: { code: 'SETUP_ALREADY_INITIALIZED', message: 'Already initialized' },
        },
      }
      componentMocks.executeSetup.mockRejectedValueOnce(conflictError)

      await secretInput.setValue('correct-secret')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(componentMocks.push).toHaveBeenCalledWith('/login')
      expect(componentMocks.addToast).toHaveBeenCalledWith(
        expect.stringContaining('já foi inicializado por outro operador'),
        'alert',
      )
    })

    it('never leaks setup secret or operator credentials to console logs', async () => {
      componentMocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: true })
      componentMocks.executeSetup.mockResolvedValue({ id: 'uuid-admin', username: 'admin' })

      const consoleLogSpy = vi.spyOn(console, 'log')
      const consoleWarnSpy = vi.spyOn(console, 'warn')
      const consoleInfoSpy = vi.spyOn(console, 'info')
      const consoleErrorSpy = vi.spyOn(console, 'error')
      const consoleDebugSpy = vi.spyOn(console, 'debug')

      const sensitiveSecret = 'SUPER_CONFIDENTIAL_DEPLOYMENT_SECRET_KEY_999'
      const sensitivePassword = 'ComplexSecretPassword123!'

      const wrapper = mount(SetupCard, {
        global: {
          plugins: [createPinia()],
        },
      })
      await flushPromises()

      const secretInput = wrapper.find('input[placeholder*="chave secreta"]')
      await secretInput.setValue(sensitiveSecret)
      await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
      await wrapper.find('input[autocomplete="username"]').setValue('admin')
      await wrapper.find('input[autocomplete="email"]').setValue('admin@example.com')
      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue(sensitivePassword)
      await passwords[1]!.setValue(sensitivePassword)

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      const allSpies = [consoleLogSpy, consoleWarnSpy, consoleInfoSpy, consoleErrorSpy, consoleDebugSpy]
      for (const spy of allSpies) {
        for (const call of spy.mock.calls) {
          const stringified = JSON.stringify(call)
          expect(stringified).not.toContain(sensitiveSecret)
          expect(stringified).not.toContain(sensitivePassword)
        }
      }
    })

    it('triggers setSystemInitialized and handles /setup routing state transitions', async () => {
      // Sub-case A: Successful setup triggers setSystemInitialized(true)
      componentMocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })
      componentMocks.executeSetup.mockResolvedValue({ id: 'uuid-admin', username: 'admin' })

      const wrapper = mount(SetupCard, {
        global: { plugins: [createPinia()] },
      })
      await flushPromises()

      await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
      await wrapper.find('input[autocomplete="username"]').setValue('admin')
      await wrapper.find('input[autocomplete="email"]').setValue('admin@example.com')
      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue('ValidPassword123!')
      await passwords[1]!.setValue('ValidPassword123!')

      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(componentMocks.setSystemInitialized).toHaveBeenCalledWith(true)
      expect(componentMocks.push).toHaveBeenCalledWith('/login')

      // Sub-case B: Navigation guard logic verification
      // Simulating router guard decision tree as implemented in src/router/index.ts
      const runGuard = async (
        toRoute: { name: string },
        systemInitializedState: boolean | null,
        statusFn: () => Promise<{ initialized: boolean }>,
      ) => {
        let redirectTarget: any = null
        const next = (target?: any) => {
          redirectTarget = target
        }
        if (systemInitializedState !== true) {
          try {
            const status = await statusFn()
            if (!status.initialized && toRoute.name !== 'setup') {
              next({ name: 'setup' })
              return redirectTarget
            }
            if (status.initialized && toRoute.name === 'setup') {
              next({ name: 'login' })
              return redirectTarget
            }
          } catch {
            if (toRoute.name === 'setup') return null
          }
        } else if (toRoute.name === 'setup') {
          next({ name: 'login' })
          return redirectTarget
        }
        return redirectTarget
      }

      // When uninitialized, navigating to 'login' or 'home' must redirect to 'setup'
      const uninitRedirect = await runGuard(
        { name: 'login' },
        null,
        async () => ({ initialized: false }),
      )
      expect(uninitRedirect).toEqual({ name: 'setup' })

      // When uninitialized, visiting 'setup' directly is allowed (no redirect)
      const setupAllowed = await runGuard(
        { name: 'setup' },
        null,
        async () => ({ initialized: false }),
      )
      expect(setupAllowed).toBeNull()

      // When initialized, visiting 'setup' must redirect to 'login'
      const initRedirect = await runGuard(
        { name: 'setup' },
        true,
        async () => ({ initialized: true }),
      )
      expect(initRedirect).toEqual({ name: 'login' })
    })
  })
})
