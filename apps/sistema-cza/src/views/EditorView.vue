<template>
  <UiViewerLayout :loading="!isEditorReady">
    <template #viewport>
      <div ref="viewerContainer" class="cza-viewer-canvas" :class="{ 'is-measuring': measuring }" />
      <IfcDimensionOverlay v-if="overlay" :overlay="overlay" />
    </template>
    <template #controls>
      <div class="viewer-header">
        <h1 class="cza-viewer-title">Visualizador IFC</h1>
        <button
          type="button"
          class="theme-toggle"
          :class="{ 'is-dark': theme === 'dark' }"
          :disabled="!canCapture || !!selectedLevelId"
          :aria-pressed="theme === 'dark'"
          :aria-label="theme === 'dark' ? 'Ativar estúdio claro' : 'Ativar estúdio grafite (modo escuro)'"
          :title="theme === 'dark' ? 'Estúdio claro' : 'Estúdio grafite'"
          @click="setTheme?.(theme === 'dark' ? 'light' : 'dark')"
        >
          <svg v-if="theme === 'dark'" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
          <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        </button>
      </div>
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
        <SpacePanel
          :explorer="spaces" :plans="plans" :level-id="selectedLevelId"
          :global-xray="xray" :theme="theme" :measuring="measuring"
          :in-plan="!!selectedLevelId" :disabled="!canCapture" :can-go-back="canGoBack"
          :focus="focusTarget" :back="goBack" :change-plan="changeLevel"
        />
        <UiButton v-if="selectedLevelId" :disabled="busy || !plans.length" @click="resetView"
          >Resetar Visualização</UiButton
        >
        <UiButton v-if="hasRoof" :disabled="!canCapture" :aria-pressed="roofHidden" @click="toggleRoof">
          {{ roofHidden ? 'Restaurar cobertura' : 'Ocultar cobertura' }}
        </UiButton>
        <UiButton :disabled="!canCapture || !!selectedLevelId" :aria-pressed="xray" @click="toggleXray?.()">
          {{ xray ? 'Desativar raio X' : 'Raio X' }}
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
          <span v-if="overlay.selection.area" class="selection-meta">
            {{ overlay.selection.area.approximate ? '≈ ' : '' }}{{ meters.format(overlay.selection.area.value) }} m²
          </span>
          <span v-if="overlay.selection.irregular" class="selection-meta">forma irregular</span>
          <ul class="accessible-dimensions">
            <li v-for="value in overlay.selection.values" :key="value.axis">
              {{ value.name }} · {{ value.approximate ? 'aproximadamente ' : '' }}{{ meters.format(value.value) }} m
            </li>
          </ul>
          <UiButton v-if="selectedTarget && !selectedLevelId" @click="focusSelection">Focar seleção</UiButton>
          <UiButton v-if="selectedTarget?.wallNormal && !selectedLevelId" @click="alignPerpendicularToSelection">
            Vista perpendicular
          </UiButton>
          <UiButton @click="clearSelection">Limpar seleção</UiButton>
        </div>
        <p class="cza-help">
          Use o cubo no canto superior direito para girar, alternar projeção e vistas rápidas.
        </p>
      </UiViewerControls>
    </template>
  </UiViewerLayout>
</template>

<script setup lang="ts">
import { DEMO_MODE } from '@cza/api/demo-mode'
import { computed, ref, onMounted, watch } from 'vue'
import { useDataStore } from '@/stores/data.js'
import { useCustomerIfc } from '@/composables/useCustomerIfc'
import SpacePanel from '@cza/ifc/spaces/SpacePanel.vue'
import { useProjectsStore } from '@/stores/projects.ts'
import { storeToRefs } from 'pinia'
import { UiButton, UiFeedback, UiViewerLayout, UiViewerControls } from '@cza/ui'
import IfcDimensionOverlay from '@cza/ifc/dimensions/IfcDimensionOverlay.vue'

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
  spaces,
  focusTarget,
  goBack,
  canGoBack,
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
  xray,
  overlay,
  selectedTarget,
  measuring,
  snapping,
  setTheme,
  toggleXray,
  focusSelection,
  alignPerpendicularToSelection,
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
async function changeLevel(id: string) {
  if (!id) return resetView()
  selectedLevelId.value = id
  await selectPlan(id)
}
async function resetView() {
  selectedLevelId.value = ''
  await resetPlanView()
}

// Setup scene on mount
const retryProject = () => {
  const project = currentProject.value
  const baseId = DEMO_MODE ? project?.baseIfcFileId?.replace(/\.ifc$/i, '') : undefined
  return loadProject(project?.id, selectionId || baseId || '')
}
onMounted(() => {
  // A direct demo URL can mount before silent sign-in populates the project.
  if (DEMO_MODE && !currentProject.value) {
    watch(currentProject, retryProject, { once: true })
    return
  }
  return retryProject()
})
</script>

<style scoped>
.viewer-header { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.viewer-header .cza-viewer-title { margin-bottom: 0; }
.theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border: 1.5px solid #111;
  background: #fff;
  color: #111;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 140ms ease, color 140ms ease, opacity 140ms ease;
}
.theme-toggle:hover:not(:disabled) { background: #eef3f7; }
.theme-toggle.is-dark { background: #151e29; color: #f2f7fc; border-color: #151e29; }
.theme-toggle.is-dark:hover:not(:disabled) { background: #223041; }
.theme-toggle:disabled { opacity: .4; cursor: not-allowed; }
.project-area { margin: .5rem 0 .75rem; }
.project-area dt { font-size: .85rem; }
.project-area dd { margin: .15rem 0 0; font-size: 1.3rem; font-weight: 650; }
.selected-element { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.selection-meta { font-size: .8rem; color: #475569; }
.snap-setting { display: flex; align-items: center; gap: .4rem; font-size: .85rem; }
.accessible-dimensions { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.is-measuring :deep(canvas) { cursor: crosshair; }
</style>
