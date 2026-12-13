<template>
  <UiDialog
    :title="displayName ? `Visualizador IFC — ${displayName}` : 'Visualizador IFC'"
    size="viewer"
    @close="handleClose"
  >
    <UiViewerLayout :loading="!isEditorReady">
      <template #viewport><div ref="viewerContainer" class="cza-viewer-canvas" /></template>
      <template #controls>
        <UiToast
          inline
          :show="toastState.show"
          :message="toastState.message"
          :mode="toastState.mode"
          :duration="toastState.duration"
          @close="hideToast"
        />
        <UiViewerControls
          :plans="plans"
          :model-value="selectedLevelId"
          :disabled="operationBusy || !isEditorReady"
          @update:model-value="handleLevelChange"
        >
          <template #actions>
            <UiButton :disabled="operationBusy || !isEditorReady" @click="loadIfcFile"
              >Carregar IFC</UiButton
            >
            <UiButton :disabled="operationBusy || !isEditorReady" @click="uploadIfcFile"
              >Salvar IFC</UiButton
            >
            <UiButton
              variant="primary"
              :disabled="!plans.length || operationBusy || !isEditorReady"
              @click="captureImage"
              >Gerar Imagem</UiButton
            >
          </template>
          <template v-if="canToggleElements">
            <SpacePanel
              architect :explorer="spaces" :plans="plans" :level-id="selectedLevelId"
              :in-plan="isOrtho" :disabled="operationBusy" :can-go-back="canGoBack"
              :focus="focusTarget" :back="goBack" :change-plan="changeSpacePlan"
            />
            <div class="cza-viewer-actions">
              <UiButton
                :disabled="operationBusy || !plans.length"
                :aria-pressed="isOrtho"
                @click="handleToggleOrtho"
                >{{ isOrtho ? 'Voltar para Visão 3D' : 'Visão Topo (2D)' }}</UiButton
              >
            </div>
            <label class="cza-check-row"
              ><input v-model="hideElements" type="checkbox" :disabled="operationBusy" />Ocultar
              telhados e/ou Slabs</label
            >
            <fieldset v-if="hideElements" class="cza-viewer-elements" :disabled="operationBusy">
              <legend>
                Elementos para ocultar ({{ selectedHiddenElementIds.length }}/{{
                  toggleableElements.length
                }})
              </legend>
              <label v-for="element in toggleableElements" :key="element.id" class="cza-check-row">
                <input v-model="selectedHiddenElementIds" :value="element.id" type="checkbox" />
                <span>{{ element.entity }} — {{ element.name }}</span>
              </label>
              <p v-if="!toggleableElements.length" class="cza-help">
                Nenhum IFCROOF ou IFCSLAB encontrado no modelo carregado.
              </p>
              <UiButton :disabled="operationBusy" @click="recalculateVisibleArea"
                >Recalcular Área</UiButton
              >
            </fieldset>
          </template>
        </UiViewerControls>
      </template>
    </UiViewerLayout>
  </UiDialog>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch, reactive } from 'vue'
import { useConfigurationIfc, downloadIfcImage } from '@/composables/useConfigurationIfc'
import SpacePanel from '@cza/ifc/spaces/SpacePanel.vue'
import { uploadProjectFile, fetchProtectedFileUrl } from '@/api/axios.ts'
import { UiDialog, UiButton, UiToast, UiViewerLayout, UiViewerControls } from '@cza/ui'

const props = defineProps<{
  mode: string
  ifcFile: string | null
  projectId: string | null
  hasFile: boolean
  displayName?: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'area-calculated', area: number): void
}>()

const viewerContainer = ref<HTMLDivElement | null>(null)
const loadedIfc = ref<ArrayBuffer | null>(null)
const operationBusy = ref(false)
const {
  state,
  plans,
  toggleableElements,
  spaces,
  focusTarget,
  goBack,
  canGoBack,
  isEditorReady,
  setupEditor,
  loadFromFile,
  selectPlan,
  resetPlanView,
  captureView,
  disposeEditor,
  setElementsVisibility,
  resetCamera,
  calculateModelArea,
} = useConfigurationIfc(viewerContainer)

const isOrtho = ref(false)

const handleToggleOrtho = () => {
  isOrtho.value = !isOrtho.value
  if (isOrtho.value) {
    if (selectedLevelId.value) {
      selectPlan(selectedLevelId.value)
    }
  } else {
    resetPlanView()
    resetCamera()
  }
}

const recalculateVisibleArea = async () => {
  const calculatedArea = await calculateModelArea(true)
  if (closed) return
  emit('area-calculated', calculatedArea)
  showToast(`Área recalculada: ${calculatedArea} m²`, 'success')
}

const selectedLevelId = ref<string>('')
async function changeSpacePlan(id: string) {
  if (id) {
    await selectPlan(id)
    selectedLevelId.value = id
  } else {
    await resetPlanView()
  }
  isOrtho.value = !!id
}

const handleLevelChange = (id: string) => {
  selectedLevelId.value = id
  if (isOrtho.value && selectedLevelId.value) {
    selectPlan(selectedLevelId.value)
  }
}
const hideElements = ref<boolean>(false)
const selectedHiddenElementIds = ref<number[]>([])
const canToggleElements = computed(() => state.value.status === 'ready')
const autoLoadedUrl = ref<string | null>(null)
let closed = false

const toastState = reactive({
  show: false,
  message: '',
  mode: 'success' as 'success' | 'error' | 'alert',
  duration: 3000,
})

const showToast = (
  message: string,
  mode: 'success' | 'error' | 'alert' = 'success',
  duration = 3000,
) => {
  toastState.message = message
  toastState.mode = mode
  toastState.duration = duration
  toastState.show = true
}

const hideToast = () => {
  toastState.show = false
}

watch(
  () => plans.value,
  (newPlans) => {
    console.log('Detected levels/plans in IFC:', newPlans)
    if (newPlans && newPlans.length > 0) {
      if (!selectedLevelId.value || !newPlans.some((p) => p.id === selectedLevelId.value)) {
        selectedLevelId.value = newPlans[0]?.id ?? ''
      }
    } else {
      selectedLevelId.value = ''
      isOrtho.value = false
    }
  },
  { immediate: true, deep: true },
)

watch(
  () => toggleableElements.value,
  (newElements) => {
    const availableIds = new Set(newElements.map((element) => element.id))
    selectedHiddenElementIds.value = selectedHiddenElementIds.value.filter((id) =>
      availableIds.has(id),
    )
  },
  { deep: true },
)

watch(
  () => [hideElements.value, selectedHiddenElementIds.value],
  ([isHidingEnabled, hiddenIds]) => {
    const allIds = toggleableElements.value.map((e) => e.id)
    if (!isHidingEnabled) {
      if (allIds.length > 0) setElementsVisibility(allIds, true)
    } else {
      if (allIds.length > 0) setElementsVisibility(allIds, true)
      if (Array.isArray(hiddenIds) && hiddenIds.length > 0) {
        setElementsVisibility(hiddenIds as number[], false)
      }
    }
  },
  { deep: true },
)

function releaseResources() {
  closed = true
  if (autoLoadedUrl.value) {
    URL.revokeObjectURL(autoLoadedUrl.value)
    autoLoadedUrl.value = null
  }
  void disposeEditor()
}
onBeforeUnmount(releaseResources)

function handleClose() {
  releaseResources()
  emit('close')
}

async function loadIfcFile() {
  if (operationBusy.value) return
  operationBusy.value = true
  try {
    const buffer = await loadFromFile()
    if (!buffer || closed) return
    loadedIfc.value = buffer
    console.log(buffer)

    // Calculate and emit the area
    const calculatedArea = await calculateModelArea()
    if (closed) return
    console.log(`Calculated area: ${calculatedArea} m²`)
    emit('area-calculated', calculatedArea)

    showToast('Arquivo IFC carregado com sucesso.', 'success')
  } catch (error) {
    console.log(error)
    showToast('Falha ao carregar arquivo IFC.', 'error')
  } finally {
    operationBusy.value = false
  }
}

async function uploadIfcFile() {
  if (operationBusy.value) return
  operationBusy.value = true
  console.log('uploadIfcFile()')
  try {
    if (loadedIfc.value && props.ifcFile && props.projectId) {
      const blob = new Blob([loadedIfc.value], { type: 'application/octet-stream' })
      const file = new File([blob], props.ifcFile, {
        type: 'application/octet-stream',
      })

      const newName = file.name.endsWith('.ifc') ? file.name : file.name + '.ifc'

      const fileWithIFC = new File([file], newName, {
        type: file.type,
      })

      const response = await uploadProjectFile(fileWithIFC, props.projectId)
      console.log(response)
      showToast('Arquivo IFC salvo com sucesso.', 'success')
    } else {
      showToast('Nenhum arquivo IFC carregado ou projeto inválido.', 'error')
    }
  } catch (error) {
    console.log(error)
    showToast('Falha ao salvar arquivo IFC.', 'error')
  } finally {
    operationBusy.value = false
  }
}

async function captureImage() {
  if (operationBusy.value) return
  console.log(plans.value)

  const currentPlan = selectedLevelId.value
  if (!currentPlan) {
    console.warn('No level selected to capture.')
    showToast('Nenhum nível selecionado para captura.', 'error')
    return
  }

  // Capture screenshot
  if (!props.ifcFile) {
    console.warn('No IFC file provided to capture.')
    showToast('Nenhum arquivo IFC fornecido para captura.', 'error')
    return
  }
  operationBusy.value = true
  try {
    if (!isOrtho.value) await selectPlan(currentPlan)
    const file = await captureView(props.ifcFile, { hiddenElementIds: [] })
    if (closed) return
    downloadIfcImage(file)
    if (file && props.projectId) {
      const response = await uploadProjectFile(file, props.projectId)
      console.log(response)
      showToast('Imagem gerada e salva com sucesso.', 'success')
    }
  } catch (error) {
    console.error(error)
    showToast('Falha ao fazer upload da imagem.', 'error')
  } finally {
    // Reset plan view
    try {
      if (!closed && !isOrtho.value) await resetPlanView()
    } finally {
      operationBusy.value = false
    }
  }
}

onMounted(async () => {
  operationBusy.value = true
  try {
    // Derive the server filename: 'base.ifc' already has the extension,
    // selection IDs don't — append '.ifc' if missing
    const ifcFileName = props.ifcFile
      ? props.ifcFile.endsWith('.ifc')
        ? props.ifcFile
        : `${props.ifcFile}.ifc`
      : null

    // Try to load the associated IFC from the server if we have both project and file
    if (props.hasFile && ifcFileName && props.projectId) {
      try {
        const fileUrl = await fetchProtectedFileUrl(props.projectId, ifcFileName)
        if (closed) {
          URL.revokeObjectURL(fileUrl)
          return
        }
        autoLoadedUrl.value = fileUrl
        loadedIfc.value = await setupEditor({ fileName: ifcFileName, fileSource: fileUrl })
        if (closed || !loadedIfc.value) return

        // Calculate and emit area from the loaded model
        const calculatedArea = await calculateModelArea()
        if (closed) return
        if (calculatedArea > 0) {
          emit('area-calculated', calculatedArea)
        }

        console.log(`Auto-loaded IFC: ${ifcFileName}`)
        return
      } catch (e) {
        if (closed) return
        console.log(`No existing IFC found for "${ifcFileName}", opening empty editor.`)
      }
    }

    // Fallback: empty scene
    try {
      await setupEditor({ fileName: 'base' })
    } catch {
      if (!closed) showToast('Falha ao iniciar o ambiente IFC.', 'error')
    }
  } finally {
    operationBusy.value = false
  }
})
</script>
