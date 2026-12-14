import { DEMO_MODE } from '@cza/api/demo-mode'
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useProjectsStore } from '@/stores/projects'
import { evaluateProjectRecommendations } from '@/api/axios'
import type { RecommendationRequest, RecommendationResponse } from '@cza/api/recommendations'

const STORAGE_PREFIX = (DEMO_MODE ? 'demo_' : '') + 'cza_customer_profile_'

export const useRecommendationStore = defineStore('recommendation', () => {
  const projectsStore = useProjectsStore()

  // Customer Profile (Constraints & Adjustable Limits)
  const budgetLimit = ref<number>(0)
  const maxDeltaCost = ref<number | null>(null)
  const areaLimit = ref<number>(0)
  const residentsCount = ref<number>(2)
  const hasVehicle = ref<boolean>(false)
  const spaceFront = ref<boolean>(true)
  const spaceSide = ref<boolean>(true)
  const spaceBack = ref<boolean>(true)

  // Categorized Semantic Preferences (CBR)
  const preferredAestheticTagIds = ref<string[]>([])
  const preferredFunctionalTagIds = ref<string[]>([])
  const acceptedInterventionTagIds = ref<string[]>([])

  // Current selection tracking
  const activeSelectionIds = ref<string[]>([])

  // Backend KBRS + CBR evaluation result
  const recommendationResult = ref<RecommendationResponse | null>(null)
  const isLoadingRecommendations = ref<boolean>(false)
  const recommendationError = ref<string | null>(null)

  const activeSelections = computed(() => {
    const allSelections = projectsStore.currentProjectCustomization?.selections || []
    return allSelections.filter((s) => activeSelectionIds.value.includes(s.id))
  })

  // Canonical total-configuration pricing & area
  const currentTotalCost = computed(() => {
    const baseCost = projectsStore.currentProject?.baseCost || 0
    const matched = activeSelections.value[0]
    return matched?.cost ?? baseCost
  })

  const currentTotalArea = computed(() => {
    const baseArea = projectsStore.currentProject?.baseArea || 0
    const matched = activeSelections.value[0]
    return matched?.area ?? baseArea
  })

  const topRecommended = computed(() => recommendationResult.value?.recommended ?? [])

  const ineligibleBySelectionId = computed(() => {
    const map = new Map<string, { reasons: string[] }>()
    for (const item of recommendationResult.value?.ineligible ?? []) {
      map.set(item.selectionId, {
        reasons: item.blockingReasons.map((r) => r.message),
      })
    }
    return map
  })

  const persistProfile = (projectId?: string) => {
    const pid = projectId ?? projectsStore.currentProject?.id
    if (!pid || typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(
        `${STORAGE_PREFIX}${pid}`,
        JSON.stringify({
          budgetLimit: budgetLimit.value,
          maxDeltaCost: maxDeltaCost.value,
          areaLimit: areaLimit.value,
          residentsCount: residentsCount.value,
          hasVehicle: hasVehicle.value,
          spaceFront: spaceFront.value,
          spaceSide: spaceSide.value,
          spaceBack: spaceBack.value,
          preferredAestheticTagIds: preferredAestheticTagIds.value,
          preferredFunctionalTagIds: preferredFunctionalTagIds.value,
          acceptedInterventionTagIds: acceptedInterventionTagIds.value,
        }),
      )
    } catch {
      // ignore storage quota errors
    }
  }

  const restoreProfile = (projectId?: string) => {
    const pid = projectId ?? projectsStore.currentProject?.id
    if (!pid || typeof localStorage === 'undefined') return false
    try {
      const raw = localStorage.getItem(`${STORAGE_PREFIX}${pid}`)
      if (!raw) return false
      const parsed = JSON.parse(raw)
      if (typeof parsed.budgetLimit === 'number') budgetLimit.value = parsed.budgetLimit
      if (parsed.maxDeltaCost === null || typeof parsed.maxDeltaCost === 'number') {
        maxDeltaCost.value = parsed.maxDeltaCost
      }
      if (typeof parsed.areaLimit === 'number') areaLimit.value = parsed.areaLimit
      if (typeof parsed.residentsCount === 'number') residentsCount.value = parsed.residentsCount
      if (typeof parsed.hasVehicle === 'boolean') hasVehicle.value = parsed.hasVehicle
      if (typeof parsed.spaceFront === 'boolean') spaceFront.value = parsed.spaceFront
      if (typeof parsed.spaceSide === 'boolean') spaceSide.value = parsed.spaceSide
      if (typeof parsed.spaceBack === 'boolean') spaceBack.value = parsed.spaceBack
      if (Array.isArray(parsed.preferredAestheticTagIds)) {
        preferredAestheticTagIds.value = parsed.preferredAestheticTagIds
      }
      if (Array.isArray(parsed.preferredFunctionalTagIds)) {
        preferredFunctionalTagIds.value = parsed.preferredFunctionalTagIds
      }
      if (Array.isArray(parsed.acceptedInterventionTagIds)) {
        acceptedInterventionTagIds.value = parsed.acceptedInterventionTagIds
      }
      return true
    } catch {
      return false
    }
  }

  const buildRequest = (): RecommendationRequest => ({
    maxTotalCost: budgetLimit.value > 0 ? budgetLimit.value : null,
    maxDeltaCost: maxDeltaCost.value != null && maxDeltaCost.value > 0 ? maxDeltaCost.value : null,
    maxTotalArea: areaLimit.value > 0 ? areaLimit.value : null,
    residentsCount: residentsCount.value,
    hasVehicle: hasVehicle.value,
    spaceFront: spaceFront.value,
    spaceSide: spaceSide.value,
    spaceBack: spaceBack.value,
    preferredAestheticTagIds: [...preferredAestheticTagIds.value],
    preferredFunctionalTagIds: [...preferredFunctionalTagIds.value],
    acceptedInterventionTagIds: [...acceptedInterventionTagIds.value],
  })

  const fetchRecommendations = async (projectId?: string): Promise<RecommendationResponse | null> => {
    const pid = projectId ?? projectsStore.currentProject?.id
    if (!pid) return null
    isLoadingRecommendations.value = true
    recommendationError.value = null
    try {
      const response = await evaluateProjectRecommendations(pid, buildRequest())
      recommendationResult.value = response
      return response
    } catch (err) {
      recommendationError.value = 'Não foi possível calcular as recomendações no servidor.'
      console.error('Failed to evaluate recommendations:', err)
      return null
    } finally {
      isLoadingRecommendations.value = false
    }
  }

  const resetAdjustableLimits = () => {
    budgetLimit.value = 0
    maxDeltaCost.value = null
    areaLimit.value = 0
    persistProfile()
  }

  const isSelectionValid = (selectionId: string): { valid: boolean; reason?: string } => {
    const blocked = ineligibleBySelectionId.value.get(selectionId)
    if (blocked) {
      return { valid: false, reason: blocked.reasons[0] }
    }
    const allSelections = projectsStore.currentProjectCustomization?.selections || []
    const selection = allSelections.find((s) => s.id === selectionId)
    if (!selection) return { valid: false, reason: 'Seleção não encontrada' }

    if (selection.constraints?.requiresSpaceFront && !spaceFront.value) {
      return { valid: false, reason: 'Exige recuo frontal' }
    }
    if (selection.constraints?.requiresSpaceSide && !spaceSide.value) {
      return { valid: false, reason: 'Exige recuo lateral' }
    }
    if (selection.constraints?.requiresSpaceBack && !spaceBack.value) {
      return { valid: false, reason: 'Exige recuo no fundo' }
    }
    if (selection.constraints?.requiresVehicle && !hasVehicle.value) {
      return { valid: false, reason: 'Exige garagem' }
    }
    if (
      selection.constraints?.minResidentsCount &&
      residentsCount.value < selection.constraints.minResidentsCount
    ) {
      return {
        valid: false,
        reason: `Exige família com ${selection.constraints.minResidentsCount}+ pessoas`,
      }
    }
    const baseCost = projectsStore.currentProject?.baseCost || 0
    const totalCost = selection.cost ?? baseCost
    const deltaCost = totalCost - baseCost
    if (budgetLimit.value > 0 && totalCost > budgetLimit.value) {
      return { valid: false, reason: 'Ultrapassa o orçamento' }
    }
    if (maxDeltaCost.value != null && maxDeltaCost.value > 0 && deltaCost > maxDeltaCost.value) {
      return { valid: false, reason: 'Ultrapassa o limite de acréscimo' }
    }
    if (areaLimit.value > 0 && (selection.area ?? 0) > areaLimit.value) {
      return { valid: false, reason: 'Ultrapassa a área máxima' }
    }
    return { valid: true }
  }

  return {
    budgetLimit,
    maxDeltaCost,
    areaLimit,
    residentsCount,
    hasVehicle,
    spaceFront,
    spaceSide,
    spaceBack,
    preferredAestheticTagIds,
    preferredFunctionalTagIds,
    acceptedInterventionTagIds,
    activeSelectionIds,
    activeSelections,
    currentTotalCost,
    currentTotalArea,
    recommendationResult,
    topRecommended,
    ineligibleBySelectionId,
    isLoadingRecommendations,
    recommendationError,
    persistProfile,
    restoreProfile,
    buildRequest,
    fetchRecommendations,
    resetAdjustableLimits,
    isSelectionValid,
  }
})
