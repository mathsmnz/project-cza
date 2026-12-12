<template>
  <UiViewerLayout :loading="!isEditorReady">
    <template #viewport>
      <div ref="viewerContainer" class="cza-viewer-canvas" :class="{ 'is-measuring': measuring }" />
      <IfcDimensionOverlay v-if="overlay" :overlay="overlay" />
    </template>
    <template #controls>
      <h1 class="cza-viewer-title">Visualizador IFC</h1>
      <dl v-if="projectArea !== null" class="project-area">
        <dt>Área do projeto</dt><dd>{{ meters.format(projectArea) }} m²</dd>
      </dl>
      <UiFeedback v-if="error" mode="error" :title="error">
        <UiButton :disabled="busy" @click="retryProject">Tentar novamente</UiButton>
      </UiFeedback>
      <UiViewerControls
        :plans="plans"
        :model-value="selectedLevelId"
        :disabled="busy"
        @update:model-value="changeLevel"
      >
        <template #actions>
          <UiButton :disabled="busy" @click="loadFromFile">Importar Arquivo IFC</UiButton>
          <UiButton :disabled="!canDownload || busy" @click="downloadFile"
            >Exportar Modelo</UiButton
          >
          <UiButton variant="primary" :disabled="!canCapture" @click="captureView"
            >Gerar Imagem</UiButton
          >
        </template>
        <UiButton :disabled="busy || !plans.length" @click="resetView"
          >Resetar Visualização</UiButton
        >
        <UiButton :disabled="!canCapture" @click="fitToScreen">Enquadrar modelo</UiButton>
        <UiButton :disabled="!canCapture || !!selectedLevelId" :aria-pressed="theme === 'dark'" @click="setTheme(theme === 'dark' ? 'light' : 'dark')">
          Estúdio grafite
        </UiButton>
        <UiButton v-if="hasRoof" :disabled="!canCapture" :aria-pressed="roofHidden" @click="toggleRoof">
          {{ roofHidden ? 'Restaurar cobertura' : 'Ocultar cobertura' }}
        </UiButton>
        <UiButton :disabled="!canCapture" :aria-pressed="measuring" @click="toggleMeasurement">
          {{ measuring ? 'Cancelar medição' : 'Medir distância' }}
        </UiButton>
        <label v-if="measuring" class="snap-setting">
          <input :checked="snapping" type="checkbox" @change="setSnapping(($event.target as HTMLInputElement).checked)" />
          Encaixar em vértices
        </label>
        <p v-if="measuring" class="cza-help" role="status">
          {{ overlay?.endpoints.length ? 'Marque o segundo ponto.' : 'Marque o primeiro ponto no modelo.' }}
          <span v-if="snapping">Aproxime dos vértices de paredes e lajes para encaixar.</span>
        </p>
        <p v-if="overlay?.distance" class="cza-help" role="status">
          {{ meters.format(overlay.distance.value) }} m · {{ overlay.distance.horizontal ? 'horizontal' : 'espacial' }}
          <span v-if="overlay.distance.snapped"> · 2 vértices</span>
        </p>
        <UiButton v-if="overlay?.endpoints.length" @click="clearMeasurement">Limpar medida</UiButton>
        <div v-if="overlay?.selection" class="selected-element" aria-live="polite">
          <strong>{{ overlay.selection.kind }}</strong>
          <ul class="accessible-dimensions">
            <li v-for="value in overlay.selection.values" :key="value.axis">
              {{ value.name }} · {{ value.approximate ? 'aproximadamente ' : '' }}{{ meters.format(value.value) }} m
            </li>
          </ul>
          <UiButton @click="clearSelection">Limpar seleção</UiButton>
        </div>
        <p class="cza-help">
          Importe um arquivo IFC para visualizar. A exportação baixa o IFC original do projeto.
        </p>
      </UiViewerControls>
    </template>
  </UiViewerLayout>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { useDataStore } from '@/stores/data.js'
import { useCustomerIfc } from '@/composables/useCustomerIfc'
import { useProjectsStore } from '@/stores/projects.ts'
import { storeToRefs } from 'pinia'
import { UiButton, UiFeedback, UiViewerLayout, UiViewerControls } from '@cza/ui'
import IfcDimensionOverlay from '@/components/IfcDimensionOverlay.vue'

const store = useDataStore()
const selectionId = store.getSelectionId

const projectStore = useProjectsStore()
const { currentProject } = storeToRefs(projectStore)

// 3D container reference
const viewerContainer = ref<HTMLDivElement | null>(null)

const selectedLevelId = ref('')
const meters = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: 2 })

// Get controller functions
const {
  plans,
  loadProject,
  loadFromFile,
  downloadFile,
  busy,
  error,
  canCapture,
  canDownload,
  isEditorReady,
  selectPlan,
  resetPlanView,
  captureView,
  displayedProjectSelection,
  theme,
  hasRoof,
  roofHidden,
  overlay,
  measuring,
  snapping,
  setTheme,
  fitToScreen,
  toggleRoof,
  toggleMeasurement,
  setSnapping,
  clearMeasurement,
  clearSelection,
} = useCustomerIfc(viewerContainer)

const projectArea = computed(() => {
  const displayed = displayedProjectSelection?.value
  const project = currentProject.value
  if (!displayed || !project || project.id !== displayed.projectId) return null
  const selection = projectStore.currentProjectCustomization?.selections.find(({ id }) => id === displayed.selectionId)
  const baseId = (project.baseIfcFileId ?? 'base.ifc').replace(/\.ifc$/i, '')
  const value = selection?.area ?? (displayed.selectionId === baseId ? project.baseArea : undefined)
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
})

watch(plans, () => {
  selectedLevelId.value = ''
})
function changeLevel(id: string) {
  if (!id) return resetView()
  selectedLevelId.value = id
  void selectPlan(id)
}
function resetView() {
  selectedLevelId.value = ''
  void resetPlanView()
}

// Setup scene on mount
const retryProject = () => loadProject(currentProject.value?.id, selectionId)
onMounted(retryProject)
</script>

<style scoped>
.project-area { margin: 0 0 .75rem; }
.project-area dt { font-size: .85rem; }
.project-area dd { margin: .15rem 0 0; font-size: 1.3rem; font-weight: 650; }
.selected-element { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.snap-setting { display: flex; align-items: center; gap: .4rem; font-size: .85rem; }
.accessible-dimensions { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.is-measuring :deep(canvas) { cursor: crosshair; }
</style>
