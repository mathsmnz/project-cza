import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTelemetryStore } from '../stores/telemetry'

const api = vi.hoisted(() => ({
  demo: false,
  createTelemetry: vi.fn(),
  completeTelemetry: vi.fn(),
}))
vi.mock('@cza/api/demo-mode', () => ({
  get DEMO_MODE() { return api.demo },
}))
vi.mock('../api/axios', () => api)
vi.mock('../stores/auth', () => ({ useAuthStore: () => ({ user: { id: 'customer' } }) }))
vi.mock('../stores/projects', () => ({ useProjectsStore: () => ({ currentProject: { id: 'house' } }) }))
vi.mock('../stores/recommendation', () => ({
  useRecommendationStore: () => ({ activeSelections: [] }),
}))

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
})

it('validates the demo selection locally without a timer or telemetry API', async () => {
  api.demo = true
  const store = useTelemetryStore()
  store.initSession()
  store.trackComboSelection('ALC01')
  store.setFinalSelection(['ALC01'])
  expect(await store.submitSession(false)).toBe(true)
  expect(await store.completeSession()).toEqual({ ok: true })
  expect(store.status).toBe('VALIDATED')
  expect(store.finalSelection).toEqual(['ALC01'])
  expect(store.formSubmissions).toBe(1)
  expect(store.pingIntervalId).toBeNull()
  expect(store.isSubmitting).toBe(false)
  expect(api.createTelemetry).not.toHaveBeenCalled()
  expect(api.completeTelemetry).not.toHaveBeenCalled()
})

it('still requires successful server confirmation outside the demo', async () => {
  api.demo = false
  const store = useTelemetryStore()
  api.completeTelemetry.mockRejectedValueOnce(new Error('offline'))
  try {
    expect(await store.completeSession()).toEqual({ ok: false, error: 'offline' })
    expect(await store.completeSession()).toEqual({ ok: true })
    expect(api.completeTelemetry).toHaveBeenCalledTimes(2)
    expect(store.pingIntervalId).toBeNull()
  } finally {
    store.resetStore()
  }
})
