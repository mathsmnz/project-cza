<template>
  <main class="h-full w-full bg-white overflow-y-auto md:overflow-hidden">
    <div class="w-full flex flex-col md:flex-row md:h-full">
      <!-- Left side: Image of the house -->
      <div
        ref="imagePanelRef"
        class="w-full md:w-1/2 h-64 shrink-0 md:h-full relative border-b-2 md:border-b-0 md:border-r-2 border-black flex items-center justify-center bg-gray-50"
      >
        <img
          v-if="imagePath"
          :src="imagePath"
          @error="handlePreviewError"
          alt="Combinação Selecionada"
          class="max-w-full max-h-full object-contain"
        />
        <UiFeedback
          v-else-if="imageError"
          mode="error"
          title="Não foi possível carregar a planta"
          description="Você pode voltar às opções e tentar novamente."
        />
        <UiFeedback v-else mode="loading" title="Gerando visualização..." />

        <!-- Fullscreen expand button (mobile only) -->
        <button
          v-if="imagePath"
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

      <!-- Right side: Info and actions -->
      <div class="w-full md:w-1/2 flex items-start justify-start p-6 md:p-8 md:overflow-y-auto">
        <div class="max-w-2xl w-full">
          <h1 class="cza-page-heading">Validação do Projeto</h1>

          <div class="space-y-6">
            <div class="cza-card p-6">
              <h2 class="text-xl font-semibold mb-4">Resumo Financeiro</h2>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <!-- Delta: the headline number -->
                <div>
                  <p
                    class="text-sm uppercase font-bold tracking-wider mb-1"
                    :class="
                      costDelta > 0
                        ? 'text-red-500'
                        : costDelta < 0
                          ? 'text-green-600'
                          : 'text-gray-500'
                    "
                  >
                    {{ costDelta > 0 ? 'Acréscimo' : costDelta < 0 ? 'Economia' : 'Sem alteração' }}
                  </p>
                  <p
                    class="text-2xl font-semibold break-words"
                    :class="
                      costDelta > 0
                        ? 'text-red-500'
                        : costDelta < 0
                          ? 'text-green-600'
                          : 'text-gray-400'
                    "
                  >
                    {{ costDelta > 0 ? '+' : '' }}R$
                    {{
                      costDelta.toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    }}
                  </p>
                </div>

                <!-- Area -->
                <div>
                  <p class="text-sm text-gray-600 uppercase font-bold tracking-wider mb-1">
                    Área Total
                  </p>
                  <p class="text-2xl font-semibold break-words text-gray-900">
                    {{ totalArea.toFixed(2) }} m²
                  </p>
                </div>
              </div>
            </div>

            <div v-if="selectionDescription" class="cza-card p-6">
              <h2 class="text-xl font-semibold mb-4">Descrição do Projeto</h2>
              <p class="text-gray-800 whitespace-pre-line">{{ selectionDescription }}</p>
            </div>

            <div class="cza-card p-6">
              <h2 class="text-xl font-semibold mb-4">Módulos Selecionados</h2>
              <ul class="list-disc pl-5 space-y-2">
                <li
                  v-for="selection in telemetryStore.finalSelection"
                  :key="selection"
                  class="text-gray-800"
                >
                  {{ formatSelectionName(selection) }}
                </li>
              </ul>
              <p v-if="telemetryStore.finalSelection.length === 0" class="text-gray-500 italic">
                Nenhum módulo selecionado.
              </p>
            </div>

            <UiFeedback
              v-if="!hasValidMatch"
              mode="error"
              title="Combinação inválida ou não publicada"
              description="Volte à tela de opções e selecione uma combinação válida antes de visualizar o modelo 3D."
            />

            <UiFeedback
              v-if="completionError"
              mode="error"
              title="Não foi possível confirmar no servidor"
              :description="completionError"
            />

            <div class="cza-actions pt-6">
              <UiButton variant="secondary" @click="goBack">Voltar</UiButton>
              <UiButton
                :disabled="!hasValidMatch || imageError || isCompleting"
                @click="confirmAndProceed"
              >
                {{ isCompleting ? 'Salvando...' : completionError ? 'Tentar novamente' : 'Validar e Ver 3D' }}
              </UiButton>
            </div>
          </div>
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
  </main>
</template>

<script setup lang="ts">
import { UiButton, UiFeedback } from '@cza/ui'
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useProjectsStore } from '@/stores/projects'
import { useTelemetryStore } from '@/stores/telemetry'
import { useDataStore } from '@/stores/data'
import { fetchProtectedFileUrl } from '@/api/axios'
import ImageFullscreenViewer from '@/components/ImageFullscreenViewer.vue'

const router = useRouter()
const projectStore = useProjectsStore()
const telemetryStore = useTelemetryStore()
const dataStore = useDataStore()

const showFullscreen = ref(false)
const imagePath = ref<string>('')
const imageError = ref(false)
function handlePreviewError() {
  imagePath.value = ''
  imageError.value = true
}
const totalArea = ref<number>(0)
const totalCost = ref<number>(0)
const baseCost = ref<number>(0)
const costDelta = ref<number>(0)
const selectionDescription = ref<string>('')
const hasValidMatch = ref<boolean>(false)
const isCompleting = ref<boolean>(false)
const completionError = ref<string | null>(null)

const isMdOrLarger = ref<boolean>(window.matchMedia('(min-width: 768px)').matches)
const isImageOutOfView = ref(false)
const imagePanelRef = ref<HTMLElement | null>(null)
let imageObserver: IntersectionObserver | null = null

function debounce<T extends (...args: unknown[]) => void>(fn: T, delay: number): T {
  let timer: ReturnType<typeof setTimeout>
  return ((...args: unknown[]) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), delay)
  }) as T
}

const handleResize = debounce((): void => {
  isMdOrLarger.value = window.matchMedia('(min-width: 768px)').matches
}, 150)

const calculateTotals = () => {
  const displayId = dataStore.selectionId
  const base = projectStore.currentProject?.baseCost ?? 0
  baseCost.value = base
  console.log('Base Cost: ', baseCost.value)
  console.log('Display ID: ', displayId)

  if (projectStore.currentProjectCustomization && displayId) {
    const match = projectStore.currentProjectCustomization.selections.find(
      (s) => s.id === displayId,
    )
    if (match) {
      hasValidMatch.value = true
      totalArea.value = match.area || 0
      totalCost.value = match.cost || 0
      costDelta.value = (match.cost || 0) - base
      selectionDescription.value = match.description || ''
      return
    }
  }

  hasValidMatch.value = false
  totalArea.value = 0
  totalCost.value = base
  costDelta.value = 0
  selectionDescription.value = ''
}

onMounted(async () => {
  window.addEventListener('resize', handleResize)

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

  if (!projectStore.currentProject) {
    router.push('/preflight')
    return
  }

  // Calculate area and cost based on the exact Selection ID
  calculateTotals()

  // Load Image using the hash ID from dataStore
  try {
    const displayId = dataStore.selectionId
    if (!displayId) {
      imagePath.value = await fetchProtectedFileUrl(projectStore.currentProject.id, 'base.png')
    } else {
      imagePath.value = await fetchProtectedFileUrl(
        projectStore.currentProject.id,
        `${displayId}.png`,
      )
    }
  } catch (error) {
    imageError.value = true
    console.error('Failed to load validation image:', error)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  if (imageObserver && imagePanelRef.value) {
    imageObserver.unobserve(imagePanelRef.value)
    imageObserver.disconnect()
  }

  if (imagePath.value && imagePath.value.startsWith('blob:')) {
    URL.revokeObjectURL(imagePath.value)
  }
})

const formatSelectionName = (comboId: string) => {
  if (projectStore.currentProjectCustomization) {
    for (const group of projectStore.currentProjectCustomization.groups) {
      const combo = group.combos.find((c) => c.associated === comboId)
      if (combo) return combo.label
    }
  }
  return comboId
}

const goBack = () => {
  router.push('/options')
}

const confirmAndProceed = async () => {
  isCompleting.value = true
  completionError.value = null
  try {
    if (typeof telemetryStore.completeSession === 'function') {
      const result = await telemetryStore.completeSession()
      if (!result.ok) {
        completionError.value = result.error || 'Tente novamente para confirmar sua escolha.'
        return
      }
    } else {
      telemetryStore.setStatus('VALIDATED')
    }
    router.push('/editor')
  } finally {
    isCompleting.value = false
  }
}
</script>
