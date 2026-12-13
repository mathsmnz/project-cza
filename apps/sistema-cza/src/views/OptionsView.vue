<template>
  <!-- On mobile: outer div scrolls. On desktop: overflow is hidden, panels manage their own scroll -->
  <div class="h-full w-full overflow-y-auto md:overflow-hidden bg-white">
    <div class="flex flex-col md:grid md:h-full md:grid-rows-1 md:grid-cols-5">
      <!-- Left Panel (Image): sticky on mobile so it persists while scrolling options -->
      <div
        ref="imagePanelRef"
        class="aspect-[16/9] md:aspect-auto md:h-full md:min-h-0 border-b-2 border-black md:border-b-0 md:border-r-2 flex justify-center items-center md:col-span-2 p-2 bg-white"
      >
        <div class="relative w-full h-full flex items-center justify-center overflow-hidden">
          <!-- Hidden image used to draw on canvas -->
          <img
            ref="rawImage"
            alt="casa"
            :src="imagePath"
            @error="handleImageError"
            @load="rotateImage"
            class="hidden"
          />

          <!-- Skeleton shimmer shown while image is fetching/loading -->
          <div v-if="isLoading" class="absolute inset-0 flex items-center justify-center">
            <div class="w-full h-full bg-gray-100 animate-pulse"></div>
          </div>

          <!-- Canvas -->
          <canvas
            ref="canvas"
            class="w-full h-full object-contain"
            :class="isLoading ? 'opacity-0' : 'opacity-100'"
          ></canvas>

          <!-- Invalid combination state: icon + two-line message (readable at any size) -->
          <div
            v-if="isInvalidCombination && !isLoading"
            class="absolute inset-0 bg-black/60 flex flex-col items-center justify-center text-white text-center p-4 z-10 gap-2"
          >
            <svg
              class="w-8 h-8 md:w-12 md:h-12 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
              />
            </svg>
            <p class="text-sm md:text-lg font-semibold leading-snug">Combinação inválida</p>
            <p class="text-xs md:text-sm opacity-70">Experimente outras opções.</p>
          </div>

          <!-- Fullscreen expand button (mobile only) -->
          <button
            v-if="!isLoading && !isInvalidCombination"
            @click="showFullscreen = true"
            class="absolute bottom-3 right-3 z-10 md:hidden flex items-center gap-1.5 px-3 py-2 cza-button cza-button--primary"
            aria-label="Ampliar imagem"
          >
            <svg
              class="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9m11.25-5.25v4.5m0-4.5h-4.5m4.5 0L15 9m-11.25 11.25v-4.5m0 4.5h4.5m-4.5 0L9 15m11.25 5.25v-4.5m0 4.5h-4.5m4.5 0L15 15"
              />
            </svg>
            Ampliar
          </button>
        </div>
      </div>

      <!-- Right Panel (Options): scrollable on desktop, flows naturally on mobile -->
      <div class="md:col-span-3 md:h-full md:overflow-y-auto md:min-h-0 flex flex-col">
        <!-- Discreet autosave status indicator -->
        <div
          v-if="currentProject && autosaveStatusText"
          aria-live="polite"
          class="flex items-center justify-end gap-1.5 px-6 pt-2 pb-1 text-[11px] text-gray-500 select-none"
        >
          <span
            class="inline-block w-1.5 h-1.5 rounded-full"
            :class="
              savedDesignStore.isSaving
                ? 'bg-amber-400 animate-pulse'
                : savedDesignStore.syncStatus === 'CONFLICT'
                  ? 'bg-red-500'
                  : savedDesignStore.syncStatus === 'SYNCED'
                    ? 'bg-emerald-500'
                    : 'bg-gray-400'
            "
          />
          <span>{{ autosaveStatusText }}</span>
        </div>

        <!-- Top 3 Recommended Projects (CBR) -->
        <section
          v-if="topRecommended.length > 0"
          aria-label="Projetos Recomendados"
          class="px-6 py-4 border-b-2 border-black bg-gray-50 space-y-3"
        >
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-bold uppercase tracking-wider text-gray-900">
                Projetos Recomendados (Top {{ topRecommended.length }})
              </h2>
              <p class="text-xs text-gray-600">
                Passe o mouse para destacar as opções no formulário ou clique para aplicar.
              </p>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              v-for="rec in topRecommended"
              :key="rec.selectionId"
              type="button"
              class="text-left p-3 border-2 border-black bg-white hover:bg-amber-50 transition-colors flex flex-col justify-between gap-2"
              :class="displayId === rec.selectionId ? 'ring-2 ring-black bg-amber-50' : ''"
              @mouseenter="hoveredRec = rec"
              @mouseleave="hoveredRec = null"
              @focus="hoveredRec = rec"
              @blur="hoveredRec = null"
              @click="applyRecommendation(rec)"
            >
              <div>
                <div class="flex items-center justify-between gap-1 mb-1">
                  <span class="text-xs font-bold uppercase px-1.5 py-0.5 bg-black text-white">
                    #{{ rec.rank }}
                  </span>
                  <span class="text-xs font-semibold text-gray-700">
                    {{ Math.round(Math.max(0, rec.score.finalScore) * 100) }}%
                  </span>
                </div>
                <p class="text-sm font-semibold text-gray-900 leading-snug">{{ rec.label }}</p>
                <p class="text-xs text-gray-600 mt-1 line-clamp-2">{{ rec.explanation }}</p>
              </div>
              <div class="text-xs font-medium text-gray-800 pt-1 border-t border-gray-200">
                R$ {{ rec.totalCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) }} ·
                {{ rec.totalArea.toFixed(1) }} m²
              </div>
            </button>
          </div>
        </section>

        <!-- No-solution KBRS recovery banner -->
        <div
          v-else-if="recommendationResult?.noSolution"
          class="mx-6 mt-4 p-4 border-2 border-amber-700 bg-amber-50 text-sm text-amber-950 space-y-2"
        >
          <p class="font-semibold">Nenhuma alternativa atende a todos os limites atuais.</p>
          <ul class="list-disc pl-5 text-xs space-y-1">
            <li v-for="(hint, idx) in recommendationResult.recoveryHints" :key="idx">{{ hint }}</li>
          </ul>
          <UiButton size="sm" variant="secondary" @click="relaxAdjustableLimits">
            Remover limites ajustáveis (orçamento/área)
          </UiButton>
        </div>

        <OptionSelector
          :optionsData="option"
          :selectionsData="selections"
          :highlightedGroups="hoveredRec?.relatedGroups ?? []"
          :highlightedCombos="hoveredRec?.relatedCombos ?? []"
          v-model="selectedInfo"
          class="flex-1 w-full"
        />
      </div>

      <!-- Conflict Reconciliation Modal -->
      <div
        v-if="savedDesignStore.syncStatus === 'CONFLICT' && savedDesignStore.conflictOnlineDesign"
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      >
        <div class="bg-white border-2 border-black max-w-2xl w-full p-6 space-y-4 shadow-xl">
          <h2 class="text-lg font-bold text-gray-900">
            Versão online mais recente detectada
          </h2>
          <p class="text-sm text-gray-700">
            Existe uma versão mais recente salva online (v{{
              savedDesignStore.conflictOnlineDesign.version
            }}). Compare abaixo e escolha como conciliar:
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div class="border border-gray-300 p-3 bg-gray-50 space-y-1">
              <p class="font-bold uppercase text-gray-900">Sua cópia local</p>
              <p>Opções: {{ selectedInfo.join(', ') || 'Nenhuma' }}</p>
              <p>Atualizado: {{ savedDesignStore.localSnapshot?.updatedAt }}</p>
            </div>
            <div class="border border-black p-3 bg-amber-50 space-y-1">
              <p class="font-bold uppercase text-gray-900">
                Versão online (v{{ savedDesignStore.conflictOnlineDesign.version }})
              </p>
              <p>
                Opções:
                {{ savedDesignStore.conflictOnlineDesign.selectedCombos.join(', ') || 'Nenhuma' }}
              </p>
              <p>Atualizado: {{ savedDesignStore.conflictOnlineDesign.updatedAt }}</p>
            </div>
          </div>
          <div class="flex flex-wrap justify-end gap-2 pt-2">
            <UiButton variant="secondary" @click="useOnlineConflictVersion">
              Usar versão online
            </UiButton>
            <UiButton variant="secondary" @click="saveConflictAsCopy">
              Salvar local como cópia
            </UiButton>
            <UiButton @click="forceKeepLocalVersion">
              Manter minha versão (sobrescrever)
            </UiButton>
          </div>
        </div>
      </div>

      <!-- Fullscreen image viewer (mobile) -->
      <ImageFullscreenViewer
        :visible="showFullscreen"
        :src="imagePath"
        @close="showFullscreen = false"
      />

      <!-- Floating "Ver planta" pill (appears when image scrolls out of view, mobile only) -->
      <Transition name="fab-slide">
        <button
          v-if="!isMdOrLarger && isImageOutOfView && !showFullscreen"
          class="fixed bottom-24 right-4 z-30 flex items-center gap-2 pl-3.5 pr-4 py-2.5 cza-button cza-button--primary shadow-lg"
          @click="showFullscreen = true"
        >
          <svg
            class="w-4 h-4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0 0 22.5 18.75V5.25A2.25 2.25 0 0 0 20.25 3H3.75A2.25 2.25 0 0 0 1.5 5.25v13.5A2.25 2.25 0 0 0 3.75 21Z"
            />
          </svg>
          Ver planta
        </button>
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { UiButton } from '@cza/ui'
import OptionSelector from '@/components/OptionSelector.vue'
import ImageFullscreenViewer from '@/components/ImageFullscreenViewer.vue'
import { useProjectsStore } from '@/stores/projects.ts'
import { storeToRefs } from 'pinia'
import { useDataStore } from '@/stores/data.ts'
import { fetchProtectedFileUrl } from '@/api/axios.ts'
import { useTelemetryStore } from '@/stores/telemetry.ts'
import { useRecommendationStore } from '@/stores/recommendation.ts'
import { useSavedDesignStore } from '@/stores/savedDesign.ts'
import type { RankedSelection } from '@cza/api/recommendations'

const selectedInfo = ref<string[]>([])
const displayId = ref<string>('')
const rawImage = ref<HTMLImageElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const isMdOrLarger = ref<boolean>(window.matchMedia('(min-width: 768px)').matches)
const isInvalidCombination = ref<boolean>(false)
const isLoading = ref<boolean>(false)
const showFullscreen = ref<boolean>(false)
const imagePanelRef = ref<HTMLElement | null>(null)
const isImageOutOfView = ref(false)
let imageObserver: IntersectionObserver | null = null

const projectStore = useProjectsStore()
const { currentProjectCustomization, currentProject } = storeToRefs(projectStore)

const dataStore = useDataStore()
const telemetryStore = useTelemetryStore()
const recommendationStore = useRecommendationStore()
const savedDesignStore = useSavedDesignStore()
const { topRecommended, recommendationResult } = storeToRefs(recommendationStore)
const hoveredRec = ref<RankedSelection | null>(null)

const applyRecommendation = (rec: RankedSelection) => {
  selectedInfo.value = [...rec.relatedCombos]
}

const relaxAdjustableLimits = async () => {
  recommendationStore.resetAdjustableLimits()
  if (currentProject.value) {
    await recommendationStore.fetchRecommendations(currentProject.value.id)
  }
}

const buildCurrentDesignSnapshot = () => {
  if (!currentProject.value) return null
  const matched = selections.value.find((s) => s.id === displayId.value)
  const selectedGroups = option.value
    .filter((g) => g.combos.some((c) => selectedInfo.value.includes(c.associated)))
    .map((g) => g.id)
  return {
    onlineDesignId: savedDesignStore.localSnapshot?.onlineDesignId ?? null,
    projectId: currentProject.value.id,
    name: `${currentProject.value.name} - Minha Customização`,
    status: 'DRAFT',
    version: savedDesignStore.localSnapshot?.version ?? 0,
    selectionId: displayId.value || null,
    selectedGroups,
    selectedCombos: [...selectedInfo.value],
    profileData: recommendationStore.buildRequest() as unknown as Record<string, unknown>,
    totalCost: matched?.cost ?? currentProject.value.baseCost ?? null,
    totalArea: matched?.area ?? currentProject.value.baseArea ?? null,
  }
}

const autosaveStatusText = computed(() => {
  if (savedDesignStore.isSaving) return 'Salvando...'
  if (savedDesignStore.syncStatus === 'CONFLICT') return 'Conflito de versão detectado'
  if (savedDesignStore.syncStatus === 'SYNCED') {
    const version = savedDesignStore.localSnapshot?.version
    return version ? `Salvo automaticamente (v${version})` : 'Salvo automaticamente'
  }
  if (savedDesignStore.lastSavedAt) return 'Salvo localmente'
  return ''
})

const autoSyncDesign = debounce(async () => {
  const snap = buildCurrentDesignSnapshot()
  if (!snap || !currentProject.value) return
  savedDesignStore.saveLocal(snap)
  if (savedDesignStore.syncStatus !== 'CONFLICT') {
    await savedDesignStore.syncOnline(currentProject.value.id, snap, false)
  }
}, 1500)

const forceKeepLocalVersion = async () => {
  if (currentProject.value) {
    await savedDesignStore.resolveKeepLocalForce(currentProject.value.id)
  }
}

const useOnlineConflictVersion = () => {
  const online = savedDesignStore.resolveUseOnline()
  if (online) {
    selectedInfo.value = [...online.selectedCombos]
  }
}

const saveConflictAsCopy = async () => {
  if (currentProject.value) {
    await savedDesignStore.resolveSaveAsCopy(
      currentProject.value.id,
      `${currentProject.value.name} (Cópia Local)`,
    )
  }
}

const option = computed(() => currentProjectCustomization.value?.groups ?? [])
const selections = computed(() => currentProjectCustomization.value?.selections ?? [])

const imagePath = ref<string>('')

// ─── Debounce helper ──────────────────────────────────────────────────────────
// Prevents resize events from firing rotateImage dozens of times while the
// mobile browser's address bar animates in/out during scroll.
function debounce<T extends (...args: unknown[]) => void>(fn: T, delay: number): T {
  let timer: ReturnType<typeof setTimeout>
  return ((...args: unknown[]) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), delay)
  }) as T
}

// ─── Image path watcher ───────────────────────────────────────────────────────
// Whenever the project or the selected combo hash changes, fetch a new image
// URL and enter the loading state so the skeleton is shown.
watch(
  [currentProject, displayId],
  async ([project, displayIdValue]) => {
    if (imagePath.value) {
      URL.revokeObjectURL(imagePath.value)
    }
    if (!project) {
      imagePath.value = ''
      return
    }

    isLoading.value = true
    isInvalidCombination.value = false

    try {
      if (!displayIdValue) {
        imagePath.value = await fetchProtectedFileUrl(project.id, `base.png`)
      } else {
        imagePath.value = await fetchProtectedFileUrl(project.id, `${displayIdValue}.png`)
      }
    } catch (error) {
      console.error('Failed to load image for OptionsView:', error)
      isLoading.value = false
      isInvalidCombination.value = true
    }
  },
  { immediate: true },
)

// ─── Canvas draw ─────────────────────────────────────────────────────────────
const rotateImage = (): void => {
  const img = rawImage.value
  const canvasEl = canvas.value
  if (!img || !canvasEl) return
  if (!img.complete || img.naturalWidth === 0) return

  isInvalidCombination.value = false

  const ctx = canvasEl.getContext('2d')
  if (!ctx) return

  const shouldRotate = isMdOrLarger.value
  canvasEl.width = shouldRotate ? img.naturalHeight : img.naturalWidth
  canvasEl.height = shouldRotate ? img.naturalWidth : img.naturalHeight

  // High-quality downscaling on small screens
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  if (shouldRotate) {
    ctx.save()
    ctx.translate(canvasEl.width / 2, canvasEl.height / 2)
    ctx.rotate(Math.PI / 2)
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
    ctx.restore()
  } else {
    ctx.drawImage(img, 0, 0)
  }

  isLoading.value = false
}

const handleImageError = (): void => {
  isInvalidCombination.value = true
  isLoading.value = false
  console.log('NO VALID COMBINATION FOUND')
}

// Debounced so mobile browser viewport jitter during scroll doesn't flood redraws
const handleResize = debounce((): void => {
  isMdOrLarger.value = window.matchMedia('(min-width: 768px)').matches
  rotateImage()
}, 150)

// ─── Selection watcher ───────────────────────────────────────────────────────
let isRestoringSavedSelection = false
watch(selectedInfo, (newVal: string[]) => {
  if (newVal.length !== 0) {
    const sortedCombos = [...newVal].sort()
    dataStore.computeSelectionId(sortedCombos.join(',')).then((uniqueId: string) => {
      displayId.value = uniqueId
      if (!isRestoringSavedSelection) {
        const snap = buildCurrentDesignSnapshot()
        if (snap) savedDesignStore.saveLocal(snap)
        autoSyncDesign()
      }
    })
  } else {
    displayId.value = ''
    if (!isRestoringSavedSelection) {
      const snap = buildCurrentDesignSnapshot()
      if (snap) savedDesignStore.saveLocal(snap)
      autoSyncDesign()
    }
  }
})

onMounted(() => {
  telemetryStore.initSession(currentProject.value?.id)
  if (currentProject.value) {
    recommendationStore.restoreProfile(currentProject.value.id)
    void recommendationStore.fetchRecommendations(currentProject.value.id)
    const restored = savedDesignStore.loadLocal(currentProject.value.id)
    if (restored && restored.selectedCombos.length > 0 && selectedInfo.value.length === 0) {
      isRestoringSavedSelection = true
      selectedInfo.value = [...restored.selectedCombos]
      nextTick(() => {
        isRestoringSavedSelection = false
      })
    }
    savedDesignStore.startPeriodicSnapshot(buildCurrentDesignSnapshot, 60000)
  }
  window.addEventListener('resize', handleResize)

  // Watch for image panel going out of view to show floating pill (mobile)
  nextTick(() => {
    if (imagePanelRef.value) {
      imageObserver = new IntersectionObserver(
        ([entry]) => {
          if (!isMdOrLarger.value && entry) {
            isImageOutOfView.value = !entry.isIntersecting
          } else {
            isImageOutOfView.value = false
          }
        },
        { threshold: 0.1 },
      )
      imageObserver.observe(imagePanelRef.value)
    }
  })
})

onBeforeUnmount(() => {
  void telemetryStore.submitSession(false)
  telemetryStore.stopPeriodicPings()
  savedDesignStore.stopPeriodicSnapshot()
  window.removeEventListener('resize', handleResize)
  imageObserver?.disconnect()
  if (imagePath.value) {
    URL.revokeObjectURL(imagePath.value)
  }
})
</script>

<style scoped>
/* Shimmer animation for the skeleton loader */
@keyframes shimmer {
  0% {
    background-position: -200% 0;
  }
  100% {
    background-position: 200% 0;
  }
}

.animate-shimmer {
  background-size: 200% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

/* Floating pill slide-in transition */
.fab-slide-enter-active,
.fab-slide-leave-active {
  transition:
    transform 0.3s ease,
    opacity 0.3s ease;
}
.fab-slide-enter-from,
.fab-slide-leave-to {
  transform: translateY(1rem);
  opacity: 0;
}
</style>
