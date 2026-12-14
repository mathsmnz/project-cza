<template>
  <UiDialog
    :title="displayName ? `Visualizador IFC — ${displayName}` : 'Visualizador IFC'"
    size="viewer"
    :busy="savingSpaces"
    :class="{ 'maximized-viewer': maximized }"
    @close="handleClose"
  >
    <template #header-actions>
      <UiButton
        variant="quiet"
        :aria-label="windowAction"
        :title="windowAction"
        @click="maximized = !maximized"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <template v-if="maximized">
            <path d="M6.5 6.5v-3h10v10h-3" />
            <rect x="3.5" y="6.5" width="10" height="10" />
          </template>
          <rect v-else x="3.5" y="3.5" width="13" height="13" />
        </svg>
      </UiButton>
    </template>
    <UiViewerLayout :loading="!isEditorReady">
      <template #viewport>
        <div
          ref="viewerContainer"
          class="cza-viewer-canvas"
          :class="{ 'is-measuring': measuring }"
        />
        <IfcDimensionOverlay v-if="overlay" :overlay="overlay" />
      </template>
      <template #controls>
        <UiToast inline v-bind="toastState" @close="toastState.show = false" />
        <UiFeedback v-if="loadError" mode="error" :title="loadError">
          <UiButton :disabled="operationBusy" @click="loadAssociated">Tentar novamente</UiButton>
        </UiFeedback>
        <UiButton
          class="theme-toggle"
          variant="quiet"
          role="switch"
          :aria-checked="theme === 'dark'"
          :disabled="!ready || operationBusy || inPlan"
          @click="setTheme(theme === 'dark' ? 'light' : 'dark')"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M21 13a9 9 0 0 1-10-10 9.1 9.1 0 1 0 10 10Z" />
          </svg>
          Tema escuro
          <span class="switch-track" aria-hidden="true" />
        </UiButton>
        <IfcAreaReview
          v-if="ready && areaChecked"
          :current="currentArea"
          :measured="measured"
          :applied="areaApplied && currentArea === measured"
          :visible-only="visibleOnly"
          :base="ifcFile === 'base.ifc'"
          :busy="operationBusy"
          @replace="applyArea"
          @recalculate="run(() => measure(true))"
        />
        <UiViewerControls
          :plans="plans"
          :model-value="activePlan"
          :disabled="operationBusy || !ready"
          @update:model-value="(id) => run(() => changePlan(id))"
        >
          <template #actions>
            <div class="file-actions">
              <UiButton :disabled="operationBusy || !isEditorReady" @click="loadIfcFile"
                >Carregar IFC</UiButton
              >
              <UiButton
                :disabled="operationBusy || !ready || !projectId || !ifcFile"
                @click="saveIfc"
                >Salvar IFC</UiButton
              >
            </div>
            <UiButton :disabled="operationBusy || !ready" @click="downloadView"
              >Baixar vista em PNG</UiButton
            >
            <UiButton
              variant="primary"
              :disabled="operationBusy || !ready || !capturePlan || !projectId || !ifcFile"
              @click="savePlan"
              >Salvar planta no projeto</UiButton
            >
            <p v-if="capturePlan" class="cza-help">
              Planta para o projeto · {{ capturePlan.name }}
            </p>
          </template>
          <template v-if="ready">
            <UiButton v-if="inPlan" :disabled="operationBusy" @click="run(() => changePlan(''))"
              >Voltar para visão 3D</UiButton
            >
            <SpacePanel
              architect
              :can-save="associated && !!projectId"
              :saving="savingSpaces"
              @save="saveSpaces"
              :explorer="spaces"
              :plans="plans"
              :level-id="activePlan"
              :in-plan="inPlan"
              :disabled="operationBusy"
              :can-go-back="canGoBack"
              :theme="theme"
              :global-xray="xray"
              :measuring="measuring"
              :focus="focusTarget"
              :back="goBack"
              :change-plan="changePlan"
            />
            <div class="tool-group">
              <UiButton
                v-if="hasRoof"
                :disabled="operationBusy"
                :aria-pressed="roofHidden"
                @click="updateVisibility(manualIds, !roofHidden)"
              >
                {{ roofHidden ? 'Restaurar cobertura' : 'Ocultar cobertura' }}
              </UiButton>
              <UiButton
                :disabled="operationBusy || inPlan"
                :aria-pressed="xray"
                @click="toggleXray"
              >
                {{ xray ? 'Desativar raio X' : 'Raio X' }}
              </UiButton>
              <UiButton
                :disabled="operationBusy"
                :aria-pressed="measuring"
                @click="toggleMeasurement"
              >
                {{ measuring ? 'Cancelar medição' : 'Medir distância' }}
              </UiButton>
              <label v-if="measuring" class="cza-check-row">
                <input
                  type="checkbox"
                  :checked="snapping"
                  @change="setSnapping(($event.target as HTMLInputElement).checked)"
                />
                Encaixar em vértices
              </label>
              <p v-if="measuring" class="cza-help" role="status">
                {{
                  overlay.endpoints.length
                    ? 'Marque o segundo ponto.'
                    : 'Marque o primeiro ponto no modelo.'
                }}
              </p>
              <p v-if="overlay.distance" role="status">
                {{ meters.format(overlay.distance.value) }} m ·
                {{ overlay.distance.horizontal ? 'horizontal' : 'espacial' }}
                <span v-if="overlay.distance.snapped"> · 2 vértices</span>
              </p>
              <UiButton v-if="overlay.endpoints.length" @click="clearMeasurement"
                >Limpar medida</UiButton
              >
            </div>
            <section
              v-if="overlay.selection"
              class="tool-group selected-element"
              aria-live="polite"
            >
              <strong>{{ overlay.selection.kind }} #{{ overlay.selection.id }}</strong>
              <span v-if="overlay.selection.area"
                >{{ overlay.selection.area.approximate ? '≈ ' : ''
                }}{{ meters.format(overlay.selection.area.value) }} m²</span
              >
              <span v-if="overlay.selection.irregular">Forma irregular</span>
              <span v-for="value in overlay.selection.values" :key="value.axis">
                {{ value.name }} · {{ value.approximate ? '≈ ' : ''
                }}{{ meters.format(value.value) }} m
              </span>
              <UiButton
                v-if="selectedTarget && !inPlan"
                :disabled="operationBusy"
                @click="run(() => focusSelection())"
                >Focar seleção</UiButton
              >
              <UiButton
                v-if="selectedTarget?.wallNormal && !inPlan"
                :disabled="operationBusy"
                @click="run(() => focusSelection(true))"
                >Vista perpendicular</UiButton
              >
              <UiButton @click="clearSelection">Limpar seleção</UiButton>
            </section>
            <details>
              <summary class="cza-button cza-viewer-disclosure">
                Telhados e lajes · {{ manualIds.length }} ocultos manualmente
              </summary>
              <fieldset class="cza-viewer-elements" :disabled="operationBusy">
                <legend>Ocultar elementos</legend>
                <label
                  v-for="element in toggleableElements"
                  :key="element.id"
                  class="cza-check-row"
                >
                  <input
                    type="checkbox"
                    :checked="manualIds.includes(element.id)"
                    @change="toggleElement(element.id)"
                  />
                  <span
                    >{{ element.entity }} — {{ element.name
                    }}{{ roofHidden && element.isRoof ? ' · cobertura oculta' : '' }}</span
                  >
                </label>
                <p v-if="!toggleableElements.length" class="cza-help">
                  Nenhum telhado ou laje identificado.
                </p>
                <UiButton v-if="manualIds.length" @click="updateVisibility([], roofHidden)"
                  >Limpar seleção manual</UiButton
                >
              </fieldset>
            </details>
            <p class="cza-help">
              Use o cubo para girar e o menu de projeção para salvar vistas ou definir a vista
              inicial.
            </p>
          </template>
        </UiViewerControls>
      </template>
    </UiViewerLayout>
  </UiDialog>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, reactive } from 'vue'
import { useConfigurationIfc, downloadIfcImage } from '@/composables/useConfigurationIfc'
import SpacePanel from '@cza/ifc/spaces/SpacePanel.vue'
import IfcDimensionOverlay from '@cza/ifc/dimensions/IfcDimensionOverlay.vue'
import IfcAreaReview from './IfcAreaReview.vue'
import {
  downloadProjectFile,
  uploadProjectFile,
  fetchProtectedFileUrl,
  listSpaceArchives,
} from '@/api/axios.ts'
import { UiDialog, UiButton, UiFeedback, UiToast, UiViewerLayout, UiViewerControls } from '@cza/ui'

const props = defineProps<{
  mode: string
  ifcFile: string | null
  projectId: string | null
  hasFile: boolean
  displayName?: string
  currentArea?: number | null
}>()
const emit = defineEmits<{ close: []; 'area-calculated': [area: number]; 'ifc-saved': [] }>()
const viewerContainer = ref<HTMLDivElement | null>(null)
// The parent keys the modal by project and IFC. A local import retains its
// destination filename but cannot publish names until the IFC upload succeeds.
const project = props.projectId
const filename = (props.ifcFile ?? 'base').replace(/\.ifc$/i, '') + '.ifc'
const associated = ref(false)
const savingSpaces = ref(false)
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
  applyHiddenElements,
  calculateModelArea,
  theme,
  xray,
  setTheme,
  toggleXray,
  overlay,
  selectedTarget,
  focusSelection,
  measuring,
  snapping,
  toggleMeasurement,
  clearMeasurement,
  setSnapping,
  clearSelection,
} = useConfigurationIfc(
  viewerContainer,
  project && props.ifcFile
    ? {
        model: filename,
        read: (name) => downloadProjectFile(project, name),
        list: () => listSpaceArchives(project),
        write: (file) => uploadProjectFile(file, project),
      }
    : undefined,
)

const loadedIfc = shallowRef<ArrayBuffer | null>(null)
const ready = computed(() => state.value.status === 'ready' && !!loadedIfc.value)
const maximized = ref(false)
const windowAction = computed(() => (maximized.value ? 'Restaurar janela' : 'Maximizar janela'))
const operationBusy = ref(false)
const loadError = ref('')
const activePlan = ref('')
const lastPlan = ref('')
const inPlan = computed(() => !!activePlan.value)
const capturePlan = computed(
  () => plans.value.find((p) => p.id === lastPlan.value) ?? plans.value[0],
)
const manualIds = ref<number[]>([])
const roofHidden = ref(false)
const hasRoof = computed(() => toggleableElements.value.some((e) => e.isRoof))
const measured = ref<number | null>(null)
const visibleOnly = ref(false)
const areaChecked = ref(false)
const areaApplied = ref(false)
const meters = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
let closed = false
const toastState = reactive({
  show: false,
  message: '',
  mode: 'success' as 'success' | 'error',
  duration: 3300,
})
function notify(message: string, mode: 'success' | 'error' = 'success') {
  if (!closed) Object.assign(toastState, { message, mode, show: true })
}
async function run(
  action: () => Promise<void>,
  failure = 'Não foi possível alterar a visualização.',
) {
  if (operationBusy.value || closed) return
  operationBusy.value = true
  try {
    await action()
  } catch {
    notify(failure, 'error')
  } finally {
    operationBusy.value = false
  }
}

function applyArea() {
  if (closed || !ready.value || measured.value == null || props.currentArea === measured.value)
    return
  areaApplied.value = true
  emit('area-calculated', measured.value)
}

async function measure(visible: boolean) {
  areaApplied.value = false
  measured.value = null
  visibleOnly.value = visible
  try {
    const value = await calculateModelArea(visible)
    if (closed || !Number.isFinite(value) || value <= 0) return
    measured.value = value
    if (props.currentArea == null) applyArea()
  } catch {
    // Missing FLOOR geometry must not turn a valid IFC into a load failure.
    measured.value = null
  } finally {
    areaChecked.value = true
  }
}

async function acceptFile(bytes: ArrayBuffer, saved: boolean) {
  if (closed) return
  associated.value = saved
  loadedIfc.value = bytes
  activePlan.value = ''
  lastPlan.value = ''
  roofHidden.value = false
  manualIds.value = []
  loadError.value = ''
  areaChecked.value = false
  await measure(false)
}

function loadAssociated() {
  return run(async () => {
    loadError.value = ''
    let url: string | undefined
    try {
      if (props.hasFile && props.projectId && props.ifcFile) {
        url = await fetchProtectedFileUrl(props.projectId, filename)
      }
      if (closed) return
      const bytes = await setupEditor({ fileName: filename, fileSource: url })
      if (bytes) await acceptFile(bytes, true)
    } catch (error) {
      if (!closed && (error as { response?: { status?: number } }).response?.status !== 404)
        loadError.value = 'Não foi possível abrir o IFC do projeto.'
    } finally {
      if (url) URL.revokeObjectURL(url)
    }
  })
}
function loadIfcFile() {
  if (!canDiscardNames()) return
  return run(async () => {
    const bytes = await loadFromFile()
    if (bytes) await acceptFile(bytes, false)
  }, 'Não foi possível importar o arquivo IFC.')
}
function saveIfc() {
  return run(async () => {
    if (!loadedIfc.value || !props.projectId || !props.ifcFile) return
    await uploadProjectFile(
      new File([loadedIfc.value], filename, { type: 'application/octet-stream' }),
      props.projectId,
    )
    if (closed) return
    associated.value = true
    emit('ifc-saved')
    await persistSpaces(true)
  }, 'Falha ao salvar o IFC.')
}

async function persistSpaces(withIfc: boolean) {
  savingSpaces.value = true
  try {
    const count = await spaces.save()
    notify(
      `${withIfc ? 'IFC salvo. ' : ''}${count ? 'Ambientes salvos no projeto (' + count + ').' : 'Nenhum ambiente identificado no modelo.'}`,
    )
  } catch {
    notify(
      `${withIfc ? 'IFC salvo. ' : ''}Falha ao salvar ambientes. Tente novamente no painel Ambientes.`,
      'error',
    )
  } finally {
    savingSpaces.value = false
  }
}
function saveSpaces() {
  if (associated.value) return run(() => persistSpaces(false))
}

function canDiscardNames() {
  return (
    !spaces.metadata.value.dirty ||
    window.confirm('Descartar os nomes de ambientes ainda não salvos?')
  )
}

async function changePlan(id: string) {
  if (closed || id === activePlan.value) return
  if (id) {
    await selectPlan(id)
    lastPlan.value = id
  } else await resetPlanView()
  activePlan.value = id
}
function updateVisibility(ids: number[], hideRoof: boolean) {
  return run(async () => {
    await applyHiddenElements(ids, hideRoof)
    manualIds.value = ids
    roofHidden.value = hideRoof
    // Never offer to apply a visible-only result from a previous mask.
    if (visibleOnly.value) await measure(true)
  })
}
function toggleElement(id: number) {
  const ids = manualIds.value
  return updateVisibility(
    ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id],
    roofHidden.value,
  )
}

function downloadView() {
  return run(async () => {
    clearSelection()
    const file = await captureView(props.ifcFile || 'modelo', {
      colors: 'model',
      framing: 'current-view',
    })
    if (!closed) downloadIfcImage(file)
  }, 'Não foi possível baixar a vista.')
}
function savePlan() {
  return run(async () => {
    const plan = capturePlan.value
    if (!plan || !props.ifcFile || !props.projectId) return
    const restore3D = !inPlan.value
    clearSelection()
    let file: File
    try {
      if (restore3D) await selectPlan(plan.id)
      file = await captureView(props.ifcFile, { hiddenElementIds: [] })
    } finally {
      if (!closed && restore3D) await resetPlanView()
    }
    if (closed) return
    downloadIfcImage(file)
    await uploadProjectFile(file, props.projectId)
    notify('Planta salva no projeto.')
  }, 'Não foi possível gerar ou salvar a planta.')
}

function releaseResources() {
  if (closed) return
  closed = true
  void disposeEditor()
}
function handleClose() {
  if (savingSpaces.value || !canDiscardNames()) return
  releaseResources()
  emit('close')
}
onBeforeUnmount(releaseResources)
onMounted(loadAssociated)
</script>
<style scoped>
:global(.cza-dialog--viewer.maximized-viewer[open]) {
  box-sizing: border-box;
  width: 100%;
  height: 100dvh;
  max-width: none;
  max-height: none;
  margin: 0;
  border: 0;
}
.file-actions {
  display: flex;
  gap: 0.45rem;
  flex-wrap: wrap;
}
.file-actions > button {
  flex: auto;
  padding-inline: 0.5rem;
}
.theme-toggle {
  padding-inline: 0.5rem;
  justify-content: flex-start;
}
.switch-track {
  margin-inline-start: auto;
  padding: 3px;
  border-radius: 1rem;
  background: var(--cza-muted);
}
.switch-track::before {
  content: '';
  display: block;
  height: 1rem;
  width: 1rem;
  margin-right: 1.125rem;
  border-radius: 50%;
  background: var(--cza-surface);
}
.theme-toggle[aria-checked='true'] .switch-track {
  background: var(--cza-ink);
}
.theme-toggle[aria-checked='true'] .switch-track::before {
  transform: translateX(1.125rem);
}
@media (prefers-reduced-motion: no-preference) {
  .switch-track::before {
    transition: transform 150ms ease;
  }
}
.tool-group {
  display: grid;
  gap: 0.55rem;
  min-width: 0;
}
.selected-element {
  background: #f4f8f8;
  padding: 0.75rem;
  font-size: 0.875rem;
}
fieldset {
  margin-top: 0.75rem;
  overflow-wrap: anywhere;
}
.is-measuring :deep(canvas) {
  cursor: crosshair;
}
</style>
