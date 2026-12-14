import { defineStore } from 'pinia'
import { DEMO_MODE } from '@cza/api/demo-mode'
import { createTelemetry, completeTelemetry } from '@/api/axios'
import { useProjectsStore } from '@/stores/projects'
import { useRecommendationStore } from '@/stores/recommendation'
import { useAuthStore } from '@/stores/auth'
import type { CreateTelemetryRequest, TelemetryStatus } from '@/types/types'
import type { AxiosError } from 'axios'

export interface TelemetryState {
  userId: string
  sessionId: string
  projectId: string
  status: TelemetryStatus
  startTime: number
  sessionStart: string
  groupSelections: Record<string, number>
  comboSelections: Record<string, number>
  finalSelection: string[]
  abandonedSelections: string[]
  problemSpace: Record<string, string>
  formSubmissions: number
  formResets: number
  isSubmitting: boolean
  error: string | null
  pingIntervalId: number | null
}

export const useTelemetryStore = defineStore('telemetry', {
  state: (): TelemetryState => ({
    userId: '',
    sessionId: '',
    projectId: '',
    status: 'PROFILE_STARTED',
    startTime: Date.now(),
    sessionStart: new Date().toISOString(),
    groupSelections: {},
    comboSelections: {},
    finalSelection: [],
    abandonedSelections: [],
    problemSpace: {},
    formSubmissions: 0,
    formResets: 0,
    isSubmitting: false,
    error: null,
    pingIntervalId: null,
  }),

  getters: {
    getUserId(): string {
      return this.userId
    },
    currentElapsedTime(): number {
      return Date.now() - this.startTime
    },
  },

  actions: {
    initSession(projectId?: string): void {
      const authStore = useAuthStore()
      const authenticatedUserId = authStore.user?.id
      const storedUserId =
        authenticatedUserId ||
        (DEMO_MODE ? this.userId : sessionStorage.getItem('telemetry_anon_id'))

      if (storedUserId) {
        this.userId = storedUserId
      } else {
        const newId = crypto.randomUUID()
        this.userId = newId
        if (!DEMO_MODE) sessionStorage.setItem('telemetry_anon_id', newId)
      }

      const targetProjectId = projectId || useProjectsStore().currentProject?.id || ''

      // Preserve active session & problemSpace when navigating back/forth within the same project
      if (this.sessionId && (!targetProjectId || this.projectId === targetProjectId)) {
        if (targetProjectId) {
          this.projectId = targetProjectId
          this.problemSpace.projectId = targetProjectId
        }
        this.startPeriodicPings()
        return
      }

      const preservedProblemSpace = { ...this.problemSpace }
      this.sessionId = crypto.randomUUID()
      this.projectId = targetProjectId
      this.status = 'PROFILE_STARTED'
      this.startTime = Date.now()
      this.sessionStart = new Date().toISOString()
      this.groupSelections = {}
      this.comboSelections = {}
      this.finalSelection = []
      this.abandonedSelections = []
      this.problemSpace = preservedProblemSpace
      if (targetProjectId) {
        this.problemSpace.projectId = targetProjectId
      }
      if (DEMO_MODE) {
        this.problemSpace.isDemoOrTest = 'true'
      }
      this.error = null

      this.startPeriodicPings()
    },

    setStatus(newStatus: TelemetryStatus): void {
      if (this.status === 'VALIDATED' && newStatus !== 'VALIDATED') {
        return
      }
      this.status = newStatus
      void this.submitSession(false)
    },

    setProblemSpace(key: string, value: string): void {
      this.problemSpace[key] = value
    },

    trackGroupSelection(groupKey: string): void {
      if (!this.groupSelections[groupKey]) {
        this.groupSelections[groupKey] = 0
      }
      this.groupSelections[groupKey]++
      this.checkStatusUpgrade()
    },

    trackComboSelection(comboKey: string): void {
      if (!this.comboSelections[comboKey]) {
        this.comboSelections[comboKey] = 0
      }
      this.comboSelections[comboKey]++
      this.checkStatusUpgrade()
    },

    trackAbandonedSelection(selection: string): void {
      if (!this.abandonedSelections.includes(selection)) {
        this.abandonedSelections.push(selection)
      }
    },

    checkStatusUpgrade() {
      if (this.status === 'PROFILE_STARTED') {
        this.setStatus('CUSTOMIZING')
      }
    },

    trackReset(): void {
      this.formResets++
      void this.submitSession(false)
    },

    setFinalSelection(selections: string[]): void {
      this.finalSelection = [...selections]
    },

    startPeriodicPings() {
      if (DEMO_MODE) return
      if (this.pingIntervalId !== null) {
        window.clearInterval(this.pingIntervalId)
      }
      this.pingIntervalId = window.setInterval(() => {
        void this.submitSession(false)
      }, 10000)
    },

    stopPeriodicPings() {
      if (this.pingIntervalId !== null) {
        window.clearInterval(this.pingIntervalId)
        this.pingIntervalId = null
      }
    },

    buildPayload(): CreateTelemetryRequest {
      const projectsStore = useProjectsStore()
      const recommendationStore = useRecommendationStore()
      const elapsedTime = Date.now() - this.startTime

      const problemSpace: Record<string, string> = { ...this.problemSpace }
      if (projectsStore.currentProject?.id) {
        problemSpace.projectId = String(projectsStore.currentProject.id)
      }
      if (recommendationStore.recommendationResult?.rankingVersion) {
        problemSpace.rankingVersion = recommendationStore.recommendationResult.rankingVersion
      }

      const activeTagsSet = new Set<string>()
      const activeConstraintsSet = new Set<string>()
      for (const sel of recommendationStore.activeSelections) {
        sel.tags?.forEach((t) => activeTagsSet.add(t))
        if (sel.cost != null) activeConstraintsSet.add(`cost:${sel.cost}`)
        if (sel.area != null) activeConstraintsSet.add(`area:${sel.area}`)
        if (sel.constraints) {
          const c = sel.constraints
          if (c.requiresSpaceFront) activeConstraintsSet.add('requiresSpaceFront:true')
          if (c.requiresSpaceSide) activeConstraintsSet.add('requiresSpaceSide:true')
          if (c.requiresSpaceBack) activeConstraintsSet.add('requiresSpaceBack:true')
          if (c.requiresVehicle) activeConstraintsSet.add('requiresVehicle:true')
          if (c.minResidentsCount) activeConstraintsSet.add(`minResidentsCount:${c.minResidentsCount}`)
        }
      }

      return {
        userId: this.userId,
        sessionId: this.sessionId,
        status: this.status,
        sessionStart: this.sessionStart,
        groupSelections: this.groupSelections,
        comboSelections: this.comboSelections,
        formSubmissions: this.formSubmissions,
        finalSelection: this.finalSelection,
        abandonedSelections: this.abandonedSelections,
        activeTags: [...activeTagsSet],
        abandonedTags: [],
        activeConstraints: [...activeConstraintsSet],
        abandonedConstraints: [],
        problemSpace,
        formResets: this.formResets,
        elapsedTime,
      }
    },

    async submitSession(countSubmission = true): Promise<boolean> {
      if (!this.userId || !this.sessionId) {
        return false
      }
      this.error = null
      if (countSubmission) {
        this.formSubmissions++
      }
      if (DEMO_MODE) return true
      this.isSubmitting = true
      try {
        await createTelemetry(this.buildPayload())
        return true
      } catch (err) {
        const axiosError = err as AxiosError
        this.error = axiosError.message || 'Falha ao enviar telemetria.'
        return false
      } finally {
        this.isSubmitting = false
      }
    },

    async completeSession(): Promise<{ ok: boolean; error?: string }> {
      if (!this.userId || !this.sessionId) {
        this.initSession()
      }
      this.isSubmitting = true
      this.error = null
      this.status = 'VALIDATED'
      this.formSubmissions++
      try {
        // Demo validation is local and must never wait for a telemetry endpoint.
        if (!DEMO_MODE) await completeTelemetry(this.buildPayload())
        this.stopPeriodicPings()
        return { ok: true }
      } catch (err) {
        const axiosError = err as AxiosError
        const msg = axiosError.message || 'Falha ao registrar conclusão no servidor.'
        this.error = msg
        return { ok: false, error: msg }
      } finally {
        this.isSubmitting = false
      }
    },

    resetStore(): void {
      this.stopPeriodicPings()
      this.sessionId = ''
      this.projectId = ''
      this.status = 'PROFILE_STARTED'
      this.startTime = Date.now()
      this.sessionStart = new Date().toISOString()
      this.groupSelections = {}
      this.comboSelections = {}
      this.finalSelection = []
      this.abandonedSelections = []
      this.problemSpace = {}
      this.formSubmissions = 0
      this.formResets = 0
      this.isSubmitting = false
      this.error = null
    },
  },
})
