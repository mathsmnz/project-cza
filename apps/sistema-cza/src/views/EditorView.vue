<template>
  <UiViewerLayout :loading="!isEditorReady">
    <template #viewport><div ref="viewerContainer" class="cza-viewer-canvas" /></template>
    <template #controls>
      <h1 class="cza-viewer-title">Visualizador IFC</h1>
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
        <p class="cza-help">
          Importe um arquivo IFC para visualizar. A exportação baixa o IFC original do projeto.
        </p>
      </UiViewerControls>
    </template>
  </UiViewerLayout>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useDataStore } from '@/stores/data.js'
import { useCustomerIfc } from '@/composables/useCustomerIfc'
import { useProjectsStore } from '@/stores/projects.ts'
import { storeToRefs } from 'pinia'
import { UiButton, UiFeedback, UiViewerLayout, UiViewerControls } from '@cza/ui'

const store = useDataStore()
const selectionId = store.getSelectionId

const projectStore = useProjectsStore()
const { currentProject } = storeToRefs(projectStore)

// 3D container reference
const viewerContainer = ref<HTMLDivElement | null>(null)

const selectedLevelId = ref('')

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
} = useCustomerIfc(viewerContainer)

watch(plans, () => {
  selectedLevelId.value = ''
})
function changeLevel(id: string) {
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
