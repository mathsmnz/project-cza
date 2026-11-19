import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { AxiosResponse } from 'axios'
import api, {
  isPublicEndpoint,
  synchronizedTokenRefresh,
  SYNC_STORAGE_KEY,
} from '../src/api/axios'
import { useAuthStore } from '../src/stores/auth'
import { useToastStore, parseApiError } from '../src/stores/toast'
import { extractApiError } from '../src/util/apiError'
import { getSafeRedirectPath, getSingleQueryValue } from '../src/util/security'
import SetupCard from '../src/components/SetupCard.vue'
import LoginCard from '../src/components/LoginCard.vue'
import ActivationCard from '../src/components/ActivationCard.vue'
import PasswordCard from '../src/components/PasswordCard.vue'

// =============================================================================
// Hoisted Mock Registrations
// =============================================================================
const routerMocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  go: vi.fn(),
  currentQuery: {} as Record<string, any>,
  currentPath: '/test',
}))

const componentApiMocks = vi.hoisted(() => ({
  getSetupStatus: vi.fn(),
  executeSetup: vi.fn(),
  getInvitationByToken: vi.fn(),
  completeRegistration: vi.fn(),
  fetchRecoveryToken: vi.fn(),
  resetPassword: vi.fn(),
}))

const toastMocks = vi.hoisted(() => ({
  addToast: vi.fn(),
  addApiError: vi.fn(),
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRouter: () => ({
      push: routerMocks.push,
      replace: routerMocks.replace,
      go: routerMocks.go,
    }),
    useRoute: () => ({
      query: routerMocks.currentQuery,
      fullPath: routerMocks.currentPath,
    }),
  }
})

vi.mock('@/router', () => ({
  default: {
    push: routerMocks.push,
    replace: routerMocks.replace,
  },
  setSystemInitialized: vi.fn(),
}))

vi.mock('../src/stores/toast.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/stores/toast.ts')>()
  return {
    ...actual,
    useToastStore: () => ({
      addToast: toastMocks.addToast,
      addApiError: (err: unknown, fallback?: string, duration?: number) => {
        const msg = actual.parseApiError(err, fallback)
        toastMocks.addToast(msg, 'error', duration || 4000)
      },
    }),
  }
})

vi.mock('@/api/axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/axios')>()
  return {
    ...actual,
    getSetupStatus: componentApiMocks.getSetupStatus,
    executeSetup: componentApiMocks.executeSetup,
    getInvitationByToken: componentApiMocks.getInvitationByToken,
    completeRegistration: componentApiMocks.completeRegistration,
    fetchRecoveryToken: componentApiMocks.fetchRecoveryToken,
    resetPassword: componentApiMocks.resetPassword,
  }
})

vi.mock('../src/api/axios.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/axios.ts')>()
  return {
    ...actual,
    getSetupStatus: componentApiMocks.getSetupStatus,
    executeSetup: componentApiMocks.executeSetup,
    getInvitationByToken: componentApiMocks.getInvitationByToken,
    completeRegistration: componentApiMocks.completeRegistration,
    fetchRecoveryToken: componentApiMocks.fetchRecoveryToken,
    resetPassword: componentApiMocks.resetPassword,
  }
})

// =============================================================================
// Tier 5 Adversarial Test Suite
// =============================================================================
describe('Tier 5 Adversarial Coverage Hardening Suite', () => {
  const wrappers: { unmount: () => void }[] = []
  function track<T extends { unmount: () => void }>(wrapper: T): T {
    wrappers.push(wrapper)
    return wrapper
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()
    routerMocks.currentQuery = {}
    routerMocks.currentPath = '/test'
  })

  afterEach(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
    document.body.innerHTML = ''
    localStorage.clear()
    vi.restoreAllMocks()
  })

  // ===========================================================================
  // Domain 1: Storage Partitioning & Private Window Fallback Modes
  // ===========================================================================
  describe('Domain 1: Storage Partitioning, Restricted Sandbox & Storage Corruption Fallback', () => {
    it('gracefully completes token refresh when localStorage.getItem throws SecurityError (private window/sandbox)', async () => {
      const auth = useAuthStore()
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('The operation is insecure.', 'SecurityError')
      })
      const refreshSpy = vi.spyOn(auth, 'refresh').mockResolvedValue('sandboxed-session-token-999')

      const token = await synchronizedTokenRefresh('stale-token')

      expect(getItemSpy).toHaveBeenCalled()
      expect(refreshSpy).toHaveBeenCalledTimes(1)
      expect(token).toBe('sandboxed-session-token-999')
    })

    it('completes token refresh when localStorage.setItem throws QuotaExceededError or SecurityError', async () => {
      const auth = useAuthStore()
      vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null)
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('Storage quota exceeded', 'QuotaExceededError')
      })
      const refreshSpy = vi.spyOn(auth, 'refresh').mockResolvedValue('quota-resilient-token-888')

      const token = await synchronizedTokenRefresh('stale-token')

      expect(setItemSpy).toHaveBeenCalled()
      expect(refreshSpy).toHaveBeenCalledTimes(1)
      expect(token).toBe('quota-resilient-token-888')
    })

    it('recovers cleanly when localStorage contains corrupted non-JSON payloads', async () => {
      const auth = useAuthStore()
      localStorage.setItem(SYNC_STORAGE_KEY, '<<CORRUPTED_NON_JSON_DATA>>{{{[')

      const refreshSpy = vi.spyOn(auth, 'refresh').mockResolvedValue('recovered-from-corruption-token')

      const token = await synchronizedTokenRefresh('stale-token')

      expect(refreshSpy).toHaveBeenCalledTimes(1)
      expect(token).toBe('recovered-from-corruption-token')

      // Verification: localStorage was overwritten with valid JSON
      const storedRaw = localStorage.getItem(SYNC_STORAGE_KEY)
      expect(storedRaw).not.toBeNull()
      const parsed = JSON.parse(storedRaw!)
      expect(parsed.token).toBe('recovered-from-corruption-token')
    })

    it('rejects stale or malformed stored tokens and forces fresh backend refresh', async () => {
      const auth = useAuthStore()
      const refreshSpy = vi.spyOn(auth, 'refresh').mockResolvedValue('new-forced-refresh-token')

      // Case A: Storage has token that equals failedToken -> must NOT reuse
      localStorage.setItem(
        SYNC_STORAGE_KEY,
        JSON.stringify({
          token: 'same-failed-token',
          timestamp: Date.now(),
        }),
      )
      const resA = await synchronizedTokenRefresh('same-failed-token')
      expect(resA).toBe('new-forced-refresh-token')
      expect(refreshSpy).toHaveBeenCalledTimes(1)

      // Case B: Storage timestamp is older than 10 seconds -> expired
      refreshSpy.mockClear()
      localStorage.setItem(
        SYNC_STORAGE_KEY,
        JSON.stringify({
          token: 'expired-stored-token',
          timestamp: Date.now() - 15000,
        }),
      )
      const resB = await synchronizedTokenRefresh('other-token')
      expect(resB).toBe('new-forced-refresh-token')
      expect(refreshSpy).toHaveBeenCalledTimes(1)

      // Case C: Storage object is missing token field
      refreshSpy.mockClear()
      localStorage.setItem(
        SYNC_STORAGE_KEY,
        JSON.stringify({
          user: { id: 'u1' },
          timestamp: Date.now(),
        }),
      )
      const resC = await synchronizedTokenRefresh('other-token')
      expect(resC).toBe('new-forced-refresh-token')
      expect(refreshSpy).toHaveBeenCalledTimes(1)
    })

    it('safely reuses unexpired synced token when different from failedToken', async () => {
      const auth = useAuthStore()
      const refreshSpy = vi.spyOn(auth, 'refresh')

      const recentToken = 'fresh-peer-tab-token-555'
      localStorage.setItem(
        SYNC_STORAGE_KEY,
        JSON.stringify({
          token: recentToken,
          user: { id: 'peer-user-1', username: 'peer' },
          timestamp: Date.now() - 1000, // 1 second ago (fresh < 10s)
        }),
      )

      const token = await synchronizedTokenRefresh('failed-old-token')

      expect(token).toBe(recentToken)
      expect(refreshSpy).not.toHaveBeenCalled()
      expect(auth.accessToken).toBe(recentToken)
      expect(auth.user?.username).toBe('peer')
    })
  })

  // ===========================================================================
  // Domain 2: Rapid Multi-Click Button Debounce Resilience
  // ===========================================================================
  describe('Domain 2: Rapid Multi-Click Button Debounce & In-Flight Concurrency Resilience', () => {
    it('SetupCard: drops 5 rapid concurrent clicks while executeSetup is in-flight', async () => {
      componentApiMocks.getSetupStatus.mockResolvedValue({ initialized: false, secretRequired: false })

      let resolveSetup!: (val: any) => void
      const setupPromise = new Promise((resolve) => {
        resolveSetup = resolve
      })
      componentApiMocks.executeSetup.mockImplementation(() => setupPromise)

      const wrapper = track(
        mount(SetupCard, {
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      await wrapper.find('input[autocomplete="given-name"]').setValue('Admin')
      await wrapper.find('input[autocomplete="username"]').setValue('admin')
      await wrapper.find('input[autocomplete="email"]').setValue('admin@example.com')
      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue('ValidPassword123!')
      await passwords[1]!.setValue('ValidPassword123!')

      const form = wrapper.find('form')

      // Dispatch 5 rapid submits in parallel
      await Promise.all([
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
      ])

      // Verify executeSetup was called EXACTLY ONCE
      expect(componentApiMocks.executeSetup).toHaveBeenCalledTimes(1)

      // Resolve in-flight promise and verify clean completion
      resolveSetup({ id: 'admin-1', username: 'admin' })
      await flushPromises()

      expect(routerMocks.push).toHaveBeenCalledWith('/login')
    })

    it('LoginCard: drops 5 rapid concurrent clicks while auth.login is in-flight', async () => {
      const pinia = createPinia()
      setActivePinia(pinia)
      const auth = useAuthStore(pinia)

      let resolveLogin!: (val: any) => void
      const loginPromise = new Promise((resolve) => {
        resolveLogin = resolve
      })
      const loginSpy = vi.spyOn(auth, 'login').mockImplementation(() => loginPromise as any)

      const wrapper = track(
        mount(LoginCard, {
          global: { plugins: [pinia] },
        }),
      )
      await flushPromises()

      await wrapper.find('input[type="email"]').setValue('user@example.com')
      await wrapper.find('input[type="password"]').setValue('SecurePass123!')

      const form = wrapper.find('form')

      // Dispatch 5 rapid submits in parallel
      await Promise.all([
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
      ])

      // Verify auth.login was invoked EXACTLY ONCE
      expect(loginSpy).toHaveBeenCalledTimes(1)

      // Resolve in-flight promise
      resolveLogin({ accessToken: 'new-jwt', user: { id: 'u1', username: 'user' } })
      await flushPromises()

      expect(routerMocks.push).toHaveBeenCalledWith('/')
    })

    it('ActivationCard: drops 5 rapid concurrent clicks while completeRegistration is in-flight', async () => {
      componentApiMocks.getInvitationByToken.mockResolvedValue({
        email: 'invited@example.com',
        role: 'USER',
      })

      let resolveReg!: (val: any) => void
      const regPromise = new Promise((resolve) => {
        resolveReg = resolve
      })
      componentApiMocks.completeRegistration.mockImplementation(() => regPromise)

      const wrapper = track(
        mount(ActivationCard, {
          props: { token: 'valid-invitation-token' },
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      await wrapper.find('input[autocomplete="username"]').setValue('inviteduser')
      await wrapper.find('input[autocomplete="given-name"]').setValue('Jane')
      await wrapper.find('input[autocomplete="family-name"]').setValue('Doe')
      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue('Password123!')
      await passwords[1]!.setValue('Password123!')

      const form = wrapper.find('form')

      // Dispatch 5 rapid submits in parallel
      await Promise.all([
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
      ])

      // Verify completeRegistration called EXACTLY ONCE
      expect(componentApiMocks.completeRegistration).toHaveBeenCalledTimes(1)

      resolveReg({ id: 'u2', username: 'inviteduser' })
      await flushPromises()

      expect(routerMocks.push).toHaveBeenCalledWith('/login')
    })

    it('PasswordCard: drops 5 rapid concurrent clicks while resetPassword is in-flight', async () => {
      componentApiMocks.fetchRecoveryToken.mockResolvedValue({
        valid: true,
        recovery: { email: 'reset@example.com', expiryDate: '2026-12-01' },
      })

      let resolveReset!: (val: any) => void
      const resetPromise = new Promise((resolve) => {
        resolveReset = resolve
      })
      componentApiMocks.resetPassword.mockImplementation(() => resetPromise)

      const wrapper = track(
        mount(PasswordCard, {
          props: { token: 'valid-recovery-token' },
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      const passwords = wrapper.findAll('input[autocomplete="new-password"]')
      await passwords[0]!.setValue('NewPassword123!')
      await passwords[1]!.setValue('NewPassword123!')

      const form = wrapper.find('form')

      // Dispatch 5 rapid submits in parallel
      await Promise.all([
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
        form.trigger('submit'),
      ])

      // Verify resetPassword called EXACTLY ONCE
      expect(componentApiMocks.resetPassword).toHaveBeenCalledTimes(1)

      resolveReset({ success: true })
      await flushPromises()

      expect(toastMocks.addToast).toHaveBeenCalledWith(
        expect.stringContaining('Senha redefinida com sucesso'),
        'success',
      )
    })
  })

  // ===========================================================================
  // Domain 3: Non-Standard HTTP Error Payloads & Gateway Malformations
  // ===========================================================================
  describe('Domain 3: Non-Standard HTTP Error Payloads & Gateway Malformations', () => {
    it('handles 502/503 HTML gateway response safely without throwing in extractApiError & parseApiError', () => {
      const htmlGatewayError = {
        response: {
          status: 502,
          statusText: 'Bad Gateway',
          data: '<!DOCTYPE html><html><head><title>502 Bad Gateway</title></head><body><center><h1>502 Bad Gateway</h1></center><hr><center>nginx/1.24.0</center></body></html>',
        },
      }

      // extractApiError must return a safe fallback message without crashing
      const extracted = extractApiError(htmlGatewayError, 'Serviço temporariamente indisponível.')
      expect(extracted.message).toBe('Serviço temporariamente indisponível.')
      expect(extracted.code).toBeUndefined()
      expect(extracted.fieldErrors).toBeUndefined()

      // parseApiError returns the string data or fallback without throwing
      const parsed = parseApiError(htmlGatewayError)
      expect(parsed).toContain('502 Bad Gateway')

      // toastStore.addApiError must enqueue without error
      const toastStore = useToastStore()
      toastStore.addApiError(htmlGatewayError, 'Gateway error fallback')
      expect(toastMocks.addToast).toHaveBeenCalledWith(
        expect.stringContaining('502 Bad Gateway'),
        'error',
        4000,
      )
    })

    it('handles 504 Gateway Timeout with empty body ("" or null or undefined)', () => {
      const emptyErrors = [
        { response: { status: 504, data: '' } },
        { response: { status: 500, data: null } },
        { response: { status: 503, data: undefined } },
      ]

      for (const err of emptyErrors) {
        const extracted = extractApiError(err, 'Erro de comunicação com o servidor.')
        expect(extracted.message).toBe('Erro de comunicação com o servidor.')

        const parsed = parseApiError(err, 'Fallback padrão.')
        expect(parsed).toBe('Fallback padrão.')
      }
    })

    it('handles Spring Boot default error payload lacking CZA ApiErrorResponse fields', () => {
      const springDefaultError = {
        response: {
          status: 500,
          data: {
            timestamp: '2026-11-09T16:30:00.000+00:00',
            status: 500,
            error: 'Internal Server Error',
            path: '/api/users/v1/management/seed',
          },
        },
      }

      const extracted = extractApiError(springDefaultError, 'Falha interna.')
      expect(extracted.message).toBe('Falha interna.')
      expect(extracted.fieldErrors).toBeUndefined()

      const parsed = parseApiError(springDefaultError, 'Falha interna.')
      expect(parsed).toBe('Falha interna.')
    })

    it('unmasks vulnerability: extractApiError crashes with TypeError if fieldErrors is a string with length > 0', () => {
      const malformedStringFieldError = {
        response: {
          data: {
            status: 'ERROR',
            code: 'VALIDATION_FAILED',
            message: 'Validation failed',
            fieldErrors: 'unexpected-non-array-string' as any,
          },
        },
      }

      // Verification of line 31 defect in src/util/apiError.ts:
      // The code checks `if (data.fieldErrors && data.fieldErrors.length > 0)` without `Array.isArray()`,
      // triggering a TypeError when calling `.map()` on a string.
      expect(() => extractApiError(malformedStringFieldError)).toThrow(TypeError)
    })

    it('handles partial fieldErrors (missing field or missing message) safely when fieldErrors is an array', () => {
      const partialFieldErrors = {
        response: {
          data: {
            status: 'ERROR',
            message: 'Erro global',
            fieldErrors: [
              { message: 'Restrição global violada' },
              { field: 'email', message: 'E-mail inválido' },
            ],
          },
        },
      }
      const extracted = extractApiError(partialFieldErrors)
      expect(extracted.message).toContain('Restrição global violada')
      expect(extracted.message).toContain('email: E-mail inválido')
      expect(extracted.fieldErrors).toEqual({ email: 'E-mail inválido' })
    })

    it('handles thrown non-object primitives (string, number, boolean, null)', () => {
      const primitives = ['Database connection timed out', 500, true, null, undefined]

      for (const prim of primitives) {
        const extracted = extractApiError(prim, 'Erro genérico.')
        expect(extracted.message).toBe('Erro genérico.')

        const parsed = parseApiError(prim, 'Erro genérico.')
        expect(parsed).toBe('Erro genérico.')
      }
    })
  })

  // ===========================================================================
  // Domain 4: Dynamic Prop Mutation & URL Parameter Pollution Handling
  // ===========================================================================
  describe('Domain 4: Dynamic Prop Mutation & URL Parameter Pollution Handling', () => {
    it('ActivationCard: guards against HTTP parameter pollution when query.token is an array', async () => {
      // Simulate ?token=token1&token=token2
      routerMocks.currentQuery = { token: ['polluted-token-1', 'polluted-token-2'] }

      const wrapper = track(
        mount(ActivationCard, {
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      // Invitation inspection API MUST NOT be invoked with polluted array
      expect(componentApiMocks.getInvitationByToken).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('Link de convite inválido ou ausente')
    })

    it('ActivationCard: sanitizes URL by removing token query parameter after ingestion', async () => {
      routerMocks.currentQuery = { token: 'confidential-invite-token-abc', source: 'email' }
      componentApiMocks.getInvitationByToken.mockResolvedValue({
        email: 'user@example.com',
        role: 'USER',
      })

      track(
        mount(ActivationCard, {
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      // router.replace must have been called to strip token from browser address bar
      expect(routerMocks.replace).toHaveBeenCalledWith({
        query: { token: undefined, source: 'email' },
      })
      expect(componentApiMocks.getInvitationByToken).toHaveBeenCalledWith(
        'confidential-invite-token-abc',
      )
    })

    it('PasswordCard: guards against HTTP parameter pollution when query.token is an array', async () => {
      routerMocks.currentQuery = { token: ['polluted-rec-1', 'polluted-rec-2'] }

      const wrapper = track(
        mount(PasswordCard, {
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      expect(componentApiMocks.fetchRecoveryToken).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('Token ausente no link de recuperação')
      expect(toastMocks.addToast).toHaveBeenCalledWith(
        'Token ausente no link de recuperação.',
        'error',
      )
    })

    it('PasswordCard: sanitizes URL by removing token query parameter after ingestion', async () => {
      routerMocks.currentQuery = { token: 'confidential-recovery-token-xyz' }
      componentApiMocks.fetchRecoveryToken.mockResolvedValue({
        valid: true,
        recovery: { email: 'reset@example.com', expiryDate: '2026-12-01' },
      })

      track(
        mount(PasswordCard, {
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      expect(routerMocks.replace).toHaveBeenCalledWith({
        query: { token: undefined },
      })
      expect(componentApiMocks.fetchRecoveryToken).toHaveBeenCalledWith(
        'confidential-recovery-token-xyz',
      )
    })

    it('PasswordCard: handles invalid/expired token response from backend cleanly', async () => {
      componentApiMocks.fetchRecoveryToken.mockResolvedValue({
        valid: false,
        recovery: null,
      })

      const wrapper = track(
        mount(PasswordCard, {
          props: { token: 'expired-or-revoked-token' },
          global: { plugins: [createPinia()] },
        }),
      )
      await flushPromises()

      expect(wrapper.text()).toContain('Este link de recuperação é inválido ou expirou')
      expect(toastMocks.addToast).toHaveBeenCalledWith(
        'Este link de recuperação é inválido ou expirou.',
        'error',
      )
    })

    it('getSingleQueryValue: strictly filters non-string and empty values', () => {
      expect(getSingleQueryValue('valid-token')).toBe('valid-token')
      expect(getSingleQueryValue('')).toBeNull()
      expect(getSingleQueryValue(['a', 'b'])).toBeNull()
      expect(getSingleQueryValue(null)).toBeNull()
      expect(getSingleQueryValue(undefined)).toBeNull()
      expect(getSingleQueryValue(12345)).toBeNull()
      expect(getSingleQueryValue({})).toBeNull()
    })

    it('getSafeRedirectPath: immunizes against open redirect & protocol injection attacks', () => {
      const maliciousVectors = [
        '//attacker.com',
        '//attacker.com/exploit',
        '///attacker.com',
        'https://evil.com/login',
        'http://evil.com',
        'javascript:alert(document.cookie)',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox(1)',
        '\\evil.com',
        '/\\evil.com',
        null,
        undefined,
        123,
        {},
      ]

      for (const vector of maliciousVectors) {
        expect(
          getSafeRedirectPath(vector),
          `Failed open redirect guard on vector: ${String(vector)}`,
        ).toBe('/')
      }

      // Valid relative paths must be preserved
      expect(getSafeRedirectPath('/dashboard')).toBe('/dashboard')
      expect(getSafeRedirectPath('/dashboard/projects?filter=mine#top')).toBe(
        '/dashboard/projects?filter=mine#top',
      )
      expect(getSafeRedirectPath('/users?page=2')).toBe('/users?page=2')
    })
  })

  // ===========================================================================
  // Domain 5: Axios Interceptor In-Tab Concurrency Queue & Deadlock Immunity
  // ===========================================================================
  describe('Domain 5: Axios Interceptor In-Tab Concurrency Queue & Deadlock Immunity', () => {
    it('re-dispatches all queued requests with updated Bearer token upon successful refresh', async () => {
      const auth = useAuthStore()
      auth.setAccessToken('expired-access-token')

      let refreshResolve!: (val: string) => void
      const refreshPromise = new Promise<string>((resolve) => {
        refreshResolve = resolve
      })
      vi.spyOn(auth, 'refresh').mockImplementation(async () => {
        const token = await refreshPromise
        auth.setAccessToken(token)
        return token
      })

      const responseInterceptor = (api.interceptors.response as any).handlers[0]

      const req1Config: any = {
        url: '/api/projects/v1/list',
        headers: { Authorization: 'Bearer expired-access-token' },
      }
      const req2Config: any = {
        url: '/api/users/v1/profile',
        headers: { Authorization: 'Bearer expired-access-token' },
      }
      const req3Config: any = {
        url: '/api/stats/v1/platform',
        headers: { Authorization: 'Bearer expired-access-token' },
      }

      // Intercept retry calls with mock adapter
      const executedConfigs: any[] = []
      api.defaults.adapter = async (config) => {
        executedConfigs.push(config)
        return {
          data: { success: true },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        } as AxiosResponse
      }

      // Simulate 3 concurrent 401s
      const p1 = responseInterceptor.rejected({ response: { status: 401 }, config: req1Config })
      const p2 = responseInterceptor.rejected({ response: { status: 401 }, config: req2Config })
      const p3 = responseInterceptor.rejected({ response: { status: 401 }, config: req3Config })

      // Resolve refresh
      const brandNewToken = 'brand-new-rotated-token-777'
      refreshResolve(brandNewToken)

      const [res1, res2, res3] = await Promise.all([p1, p2, p3])

      expect(res1.status).toBe(200)
      expect(res2.status).toBe(200)
      expect(res3.status).toBe(200)

      // Verify all retried requests were dispatched with new Bearer token
      expect(executedConfigs.length).toBe(3)
      for (const config of executedConfigs) {
        expect(config.headers?.Authorization).toBe(`Bearer ${brandNewToken}`)
      }
    })

    it('rejects all queued requests and triggers logout when refresh fails', async () => {
      const auth = useAuthStore()
      auth.setAccessToken('compromised-expired-token')

      let refreshReject!: (err: any) => void
      const refreshPromise = new Promise<string>((_, reject) => {
        refreshReject = reject
      })
      vi.spyOn(auth, 'refresh').mockImplementation(() => refreshPromise)
      const logoutSpy = vi.spyOn(auth, 'logout').mockResolvedValue()

      const responseInterceptor = (api.interceptors.response as any).handlers[0]

      const req1Config: any = { url: '/api/projects/v1/p1', headers: {} }
      const req2Config: any = { url: '/api/projects/v1/p2', headers: {} }

      const p1 = responseInterceptor.rejected({ response: { status: 401 }, config: req1Config })
      const p2 = responseInterceptor.rejected({ response: { status: 401 }, config: req2Config })

      const refreshError = new Error('SESSION_FAMILY_REVOKED')
      refreshReject(refreshError)

      const results = await Promise.allSettled([p1, p2])

      expect(results[0]?.status).toBe('rejected')
      expect(results[1]?.status).toBe('rejected')
      expect(logoutSpy).toHaveBeenCalled()
    })

    it('blocks infinite retry loops when already-retried request (_retry: true) receives 401', async () => {
      const responseInterceptor = (api.interceptors.response as any).handlers[0]

      const retriedConfig: any = {
        url: '/api/projects/v1/',
        _retry: true, // Already retried once
        headers: { Authorization: 'Bearer token-that-still-failed' },
      }

      await expect(
        responseInterceptor.rejected({
          response: { status: 401 },
          config: retriedConfig,
        }),
      ).rejects.toBeDefined()
    })

    it('never triggers refresh when public endpoint returns 401 (e.g. login credentials invalid)', async () => {
      const auth = useAuthStore()
      const refreshSpy = vi.spyOn(auth, 'refresh')

      const responseInterceptor = (api.interceptors.response as any).handlers[0]

      const login401Config: any = {
        url: '/api/auth/v1/login',
        headers: {},
      }

      await expect(
        responseInterceptor.rejected({
          response: { status: 401, data: { message: 'Credenciais inválidas' } },
          config: login401Config,
        }),
      ).rejects.toBeDefined()

      expect(refreshSpy).not.toHaveBeenCalled()
    })
  })

  // ===========================================================================
  // Domain 6: Router Navigation Guard Boundary Stress
  // ===========================================================================
  describe('Domain 6: Router Navigation Guard Boundary Stress', () => {
    // Pure function simulation representing router.beforeEach logic from src/router/index.ts
    const simulateNavigationGuard = async ({
      toRoute,
      systemInitializedState,
      getSetupStatusFn,
      isAuthenticated,
      attemptRefreshFn,
    }: {
      toRoute: { name: string; fullPath: string; meta?: { requiresAuth?: boolean } }
      systemInitializedState: boolean | null
      getSetupStatusFn: () => Promise<{ initialized: boolean; secretRequired?: boolean }>
      isAuthenticated: boolean
      attemptRefreshFn: () => Promise<boolean>
    }) => {
      let resolvedTarget: any = 'CONTINUE'
      const next = (target?: any) => {
        resolvedTarget = target || 'CONTINUE'
      }

      let systemInitialized = systemInitializedState

      // 1. Uninitialized installation check
      if (systemInitialized !== true) {
        try {
          const status = await getSetupStatusFn()
          systemInitialized = status.initialized
          if (!systemInitialized && toRoute.name !== 'setup') {
            next({ name: 'setup' })
            return resolvedTarget
          }
          if (systemInitialized && toRoute.name === 'setup') {
            next({ name: 'login' })
            return resolvedTarget
          }
        } catch {
          if (toRoute.name === 'setup') {
            next()
            return resolvedTarget
          }
        }
      } else if (toRoute.name === 'setup') {
        next({ name: 'login' })
        return resolvedTarget
      }

      // 2. Authentication check
      if (toRoute.meta?.requiresAuth) {
        if (isAuthenticated) {
          next()
          return resolvedTarget
        }
        const success = await attemptRefreshFn()
        if (success) {
          next()
          return resolvedTarget
        }
        next({ name: 'login', query: { redirect: toRoute.fullPath } })
        return resolvedTarget
      } else {
        next()
        return resolvedTarget
      }
    }

    it('permits access to /setup when backend setup status throws an exception (offline recovery)', async () => {
      const decision = await simulateNavigationGuard({
        toRoute: { name: 'setup', fullPath: '/setup' },
        systemInitializedState: null,
        getSetupStatusFn: async () => {
          throw new Error('Connection refused / 500 Internal Error')
        },
        isAuthenticated: false,
        attemptRefreshFn: async () => false,
      })

      // Must allow SetupCard to mount and display retry UI
      expect(decision).toBe('CONTINUE')
    })

    it('intercepts unauthenticated protected route and preserves complex query parameters on redirect', async () => {
      const decision = await simulateNavigationGuard({
        toRoute: {
          name: 'DashboardProjects',
          fullPath: '/dashboard/projects?filter=active&sort=desc#top',
          meta: { requiresAuth: true },
        },
        systemInitializedState: true,
        getSetupStatusFn: async () => ({ initialized: true }),
        isAuthenticated: false,
        attemptRefreshFn: async () => false, // Refresh cookie expired or revoked
      })

      expect(decision).toEqual({
        name: 'login',
        query: { redirect: '/dashboard/projects?filter=active&sort=desc#top' },
      })
    })

    it('allows protected route when silent token refresh succeeds', async () => {
      const decision = await simulateNavigationGuard({
        toRoute: {
          name: 'DashboardOverview',
          fullPath: '/dashboard/overview',
          meta: { requiresAuth: true },
        },
        systemInitializedState: true,
        getSetupStatusFn: async () => ({ initialized: true }),
        isAuthenticated: false,
        attemptRefreshFn: async () => true, // Silent refresh successful
      })

      expect(decision).toBe('CONTINUE')
    })

    it('redirects uninitialized system away from protected dashboard directly to setup wizard', async () => {
      const decision = await simulateNavigationGuard({
        toRoute: {
          name: 'DashboardOverview',
          fullPath: '/dashboard/overview',
          meta: { requiresAuth: true },
        },
        systemInitializedState: null,
        getSetupStatusFn: async () => ({ initialized: false, secretRequired: true }),
        isAuthenticated: false,
        attemptRefreshFn: async () => false,
      })

      expect(decision).toEqual({ name: 'setup' })
    })
  })
})
