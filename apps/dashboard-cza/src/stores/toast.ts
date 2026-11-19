import { defineStore } from 'pinia'
import type { ApiErrorResponse } from '@/types/types'

export type ToastMode = 'success' | 'error' | 'alert'

export function parseApiError(error: unknown, fallback = 'Ocorreu um erro inesperado.'): string {
  if (!error) return fallback

  const maybeAxios = error as { response?: { data?: ApiErrorResponse | string } }
  const data = maybeAxios?.response?.data

  if (data && typeof data === 'object') {
    if (data.fieldErrors && Array.isArray(data.fieldErrors) && data.fieldErrors.length > 0) {
      const fieldMessages = data.fieldErrors
        .map((fe) => (fe.field ? `${fe.field}: ${fe.message}` : fe.message))
        .join('; ')
      return data.message ? `${data.message} (${fieldMessages})` : fieldMessages
    }
    if (data.message) {
      return data.message
    }
  } else if (typeof data === 'string' && data.trim()) {
    return data
  }

  if (error instanceof Error && error.message) {
    return error.message
  }

  return fallback
}

export interface ToastItem {
  id: string
  message: string
  mode: ToastMode
  duration: number
}

export interface ToastState {
  queue: ToastItem[]
  activeToast: ToastItem | null
  isVisible: boolean
}

export const useToastStore = defineStore('toast', {
  state: (): ToastState => ({
    queue: [],
    activeToast: null,
    isVisible: false,
  }),

  getters: {
    hasActiveToast: (state) => !!state.activeToast,
  },

  actions: {
    addToast(message: string, mode: ToastMode = 'success', duration: number = 3000) {
      const id = Date.now().toString() + Math.random().toString()
      const newItem: ToastItem = { id, message, mode, duration }

      this.queue.push(newItem)
      this.processQueue()
    },

    addApiError(error: unknown, fallback = 'Ocorreu um erro inesperado.', duration: number = 4000) {
      const message = parseApiError(error, fallback)
      this.addToast(message, 'error', duration)
    },

    processQueue() {
      if (this.isVisible || this.activeToast) return

      if (this.queue.length === 0) return

      const nextToast = this.queue.shift()

      if (nextToast) {
        this.activeToast = nextToast
        this.isVisible = true
      }
    },

    onToastClosed() {
      // 1. Reset visibility
      this.isVisible = false

      // 2. Clear the active data
      this.activeToast = null

      // 3. Small buffer to ensure the DOM updates before the next one starts
      setTimeout(() => {
        this.processQueue()
      }, 100)
    },

    dismissCurrent() {
      this.isVisible = false
    },
  },
})
