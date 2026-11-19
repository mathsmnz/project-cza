import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '../src/stores/auth'
import {
  isPublicEndpoint,
  synchronizedTokenRefresh,
  SYNC_STORAGE_KEY,
} from '../src/api/axios'
import { parseApiError, useToastStore } from '../src/stores/toast'

describe('Feature 40: Public Endpoints Identification', () => {
  it('correctly identifies public endpoints', () => {
    expect(isPublicEndpoint('/api/auth/v1/login')).toBe(true)
    expect(isPublicEndpoint('/api/auth/v1/refresh')).toBe(true)
    expect(isPublicEndpoint('/api/auth/v1/logout')).toBe(true)
    expect(isPublicEndpoint('/api/users/v1/management/setup/status')).toBe(true)
    expect(isPublicEndpoint('/api/users/v1/management/seed')).toBe(true)
    expect(isPublicEndpoint('/api/recovery/v1/validate')).toBe(true)
    expect(isPublicEndpoint('/api/recovery/v1/reset')).toBe(true)
    expect(isPublicEndpoint('/api/users/v1/registration/invitations/invite')).toBe(true)
    expect(isPublicEndpoint('/api/users/v1/registration/some-token-abc')).toBe(true)
  })

  it('correctly identifies protected endpoints', () => {
    expect(isPublicEndpoint('api/stats/v1/platform')).toBe(false)
    expect(isPublicEndpoint('/api/projects/v1/')).toBe(false)
    expect(isPublicEndpoint('/api/users/v1/profile')).toBe(false)
    expect(isPublicEndpoint('/api/users/v1/registration/invitations')).toBe(false)
    expect(isPublicEndpoint('/api/recovery/v1/request')).toBe(false)
  })
})

describe('Feature 41: Web Locks & Synchronized Token Refresh', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('uses navigator.locks when available to acquire cza_token_refresh lock', async () => {
    const auth = useAuthStore()
    const refreshSpy = vi.spyOn(auth, 'refresh').mockResolvedValue('new-token-123')

    let lockRequestedName = ''
    const mockRequest = vi.fn(async (name: string, callback: () => Promise<string>) => {
      lockRequestedName = name
      return await callback()
    })

    Object.defineProperty(navigator, 'locks', {
      value: { request: mockRequest },
      configurable: true,
      writable: true,
    })

    const token = await synchronizedTokenRefresh('old-failed-token')

    expect(mockRequest).toHaveBeenCalled()
    expect(lockRequestedName).toBe('cza_token_refresh')
    expect(refreshSpy).toHaveBeenCalledTimes(1)
    expect(token).toBe('new-token-123')
    expect(localStorage.getItem(SYNC_STORAGE_KEY)).toContain('new-token-123')
  })

  it('reuses freshly synced token from localStorage when already refreshed by another tab', async () => {
    const auth = useAuthStore()
    const refreshSpy = vi.spyOn(auth, 'refresh')

    // Simulate another tab refreshing 500ms ago
    localStorage.setItem(
      SYNC_STORAGE_KEY,
      JSON.stringify({
        token: 'already-refreshed-token',
        user: { id: 'u1', username: 'admin' },
        timestamp: Date.now() - 500,
      }),
    )

    const token = await synchronizedTokenRefresh('stale-token')

    expect(token).toBe('already-refreshed-token')
    expect(refreshSpy).not.toHaveBeenCalled()
    expect(auth.accessToken).toBe('already-refreshed-token')
  })

  it('falls back cleanly when navigator.locks is unavailable', async () => {
    const auth = useAuthStore()
    const refreshSpy = vi.spyOn(auth, 'refresh').mockResolvedValue('fallback-token')

    Object.defineProperty(navigator, 'locks', {
      value: undefined,
      configurable: true,
      writable: true,
    })

    const token = await synchronizedTokenRefresh('failed-token')

    expect(refreshSpy).toHaveBeenCalledTimes(1)
    expect(token).toBe('fallback-token')
  })
})

describe('Feature 42: Structured Error Parsing in Toast Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('parses structured ApiErrorResponse with field errors', () => {
    const error = {
      response: {
        data: {
          status: 'ERROR',
          code: 'VALIDATION_FAILED',
          message: 'Invalid user registration input',
          fieldErrors: [
            { field: 'email', message: 'must be a well-formed email address' },
            { field: 'username', message: 'size must be between 3 and 50' },
          ],
        },
      },
    }

    const message = parseApiError(error)
    expect(message).toContain('Invalid user registration input')
    expect(message).toContain('email: must be a well-formed email address')
    expect(message).toContain('username: size must be between 3 and 50')
  })

  it('parses flat message when no fieldErrors are present', () => {
    const error = {
      response: {
        data: {
          status: 'ERROR',
          code: 'CONFLICT',
          message: 'Email already exists',
        },
      },
    }

    const message = parseApiError(error)
    expect(message).toBe('Email already exists')
  })

  it('falls back to default fallback message on unknown error shapes', () => {
    expect(parseApiError(null, 'Custom fallback')).toBe('Custom fallback')
    expect(parseApiError(undefined)).toBe('Ocorreu um erro inesperado.')
  })

  it('adds structured error to toast queue via addApiError', () => {
    const toastStore = useToastStore()
    const error = {
      response: {
        data: {
          message: 'Setup failed',
        },
      },
    }

    toastStore.addApiError(error)
    expect(toastStore.activeToast).not.toBeNull()
    expect(toastStore.activeToast?.message).toBe('Setup failed')
    expect(toastStore.activeToast?.mode).toBe('error')
  })
})
