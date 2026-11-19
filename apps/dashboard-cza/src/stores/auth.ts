import { coordinatedRefresh } from '@/util/refreshCoordinator'
import { defineStore } from 'pinia'
import { createHttpClient } from '@cza/api/client'
import { apiLogin, apiLogout, apiRefresh } from '@cza/api/auth'
import router from '@/router'

// ======================
// Types
// ======================

export const authApi = createHttpClient(import.meta.env.VITE_BASE_API_PATH)

export type { UserInfo as User, LoginResponse, RefreshResponse } from '@cza/api/types'
import type { UserInfo as User, LoginResponse, AuthState } from '@cza/api/types'

export type { AuthState } from '@cza/api/types'

// ======================
// Axios instance
// ======================
const api = authApi

// ======================
// Store
// ======================

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    accessToken: null,
    user: null,
  }),

  getters: {
    isAuthenticated: (state) => !!state.accessToken,
  },

  actions: {
    setAccessToken(token: string | null) {
      this.accessToken = token
    },

    setUser(user: User | null) {
      this.user = user
    },

    /**
     * Logs in and retrieves access token + user.
     * Refresh token is set in a secure HttpOnly cookie by the server.
     */
    async login(email: string, password: string): Promise<LoginResponse> {
      try {
        const response = await apiLogin(api, {
          email,
          password,
        })

        this.setAccessToken(response.accessToken)
        this.setUser(response.user)
        return response
      } catch (error: any) {
        console.error('Login failed')
        throw new Error(error.response?.data?.message || 'Login failed')
      }
    },

    /**
     * Logs the user out and clears local state.
     * Also requests backend to revoke the refresh token cookie.
     */
    async logout(): Promise<void> {
      try {
        await apiLogout(api)
        await router.push('/')
      } catch (error) {
        console.error('Logout failed')
      } finally {
        this.setAccessToken(null)
        this.setUser(null)
      }
    },

    /**
     * Requests a new access token using the refresh cookie.
     */
    async refresh(): Promise<string> {
      try {
        const response = await coordinatedRefresh(() => apiRefresh(authApi))

        this.setAccessToken(response.accessToken)

        if (response.user) {
          this.setUser(response.user)
        }

        return response.accessToken
      } catch (error) {
        this.setAccessToken(null)
        this.setUser(null)
        throw error
      }
    },

    /**
     * Tries a silent refresh (used on app startup or route navigation).
     * Returns true if successful, false if user must log in again.
     */
    async attemptRefresh(): Promise<boolean> {
      try {
        await this.refresh()
        return true
      } catch (error) {
        this.setAccessToken(null)
        this.setUser(null)
        console.error('Silent authentication failed')
        return false
      }
    },
  },
})
