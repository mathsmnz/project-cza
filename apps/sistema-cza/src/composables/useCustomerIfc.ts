import { computed, onBeforeUnmount, ref, type Ref } from 'vue'
import { reinforcedEntityExclusions } from '@cza/ifc/core'
import { createCameraControls } from '@cza/ifc/camera'
import { createPlanControls } from '@cza/ifc/plans'
import { createSpaceExplorer } from '@cza/ifc/spaces/explorer'
import { createCapture } from '@cza/ifc/capture'
import { createDimensionControls } from '@cza/ifc/dimensions'
import { createPresentationControls } from '@cza/ifc/presentation'
import { useIfcState, useIfcViewer } from '@cza/ifc/vue'
import { downloadProjectFile, fetchProtectedFileUrl } from '@/api/axios'

/** Customer file workflow; all IFC rendering and navigation live in @cza/ifc. */
export function useCustomerIfc(container: Ref<HTMLDivElement | null>) {
  const { viewer, state } = useIfcViewer(container, {
    excludedCategories: reinforcedEntityExclusions,
    bounds: 'all',
  })
  const camera = createCameraControls(viewer)
  const gizmoSnap = useIfcState(camera.gizmoSnap)
  const projection = useIfcState(camera.projection)
  const autoOrtho = useIfcState(camera.autoOrtho)
  const canGoBack = useIfcState(camera.canGoBack)
  const isRolled = useIfcState(camera.isRolled)
  const levels = createPlanControls(viewer)
  const spaces = createSpaceExplorer(viewer, levels.setCutHeight)
  const sharedPlans = useIfcState(levels.plans)
  const images = createCapture(viewer)
  const dimensions = createDimensionControls(viewer)
  const presentation = createPresentationControls(viewer)
  const theme = useIfcState(presentation.theme)
  const hasRoof = useIfcState(presentation.hasRoof)
  const roofHidden = useIfcState(presentation.roofHidden)
  const xray = useIfcState(presentation.xray)
  const orientation = useIfcState(presentation.orientation)
  const overlay = useIfcState(dimensions.overlay)
  const selectedTarget = useIfcState(dimensions.selectedTarget)
  const measuring = useIfcState(dimensions.measuring)
  const snapping = useIfcState(dimensions.snapping)
  const busy = ref(false)
  const error = ref('')
  const originalAsset = ref<{ url: string; name: string } | null>(null)
  const captureName = ref('modelo')
  const displayedProjectSelection = ref<{ projectId: string; selectionId: string } | null>(null)
  let generation = 0
  let inPlan = false
  let closed = false
  let request: AbortController | undefined
  let cancelPicker: (() => void) | undefined

  function releaseAsset() {
    if (originalAsset.value) URL.revokeObjectURL(originalAsset.value.url)
    originalAsset.value = null
  }

  async function loadProject(projectId: string | undefined, selectionId: string) {
    const ticket = ++generation
    request?.abort()
    cancelPicker?.()
    request = new AbortController()
    const signal = request.signal
    releaseAsset()
    displayedProjectSelection.value = null
    error.value = ''
    busy.value = true
    captureName.value = selectionId || 'modelo'
    let candidateUrl: string | undefined
    try {
      if (!container.value) return
      await viewer.initialize(container.value)
      if (closed || ticket !== generation) return
      if (!projectId || !selectionId) {
        error.value = 'Selecione um projeto e uma configuração para carregar o modelo.'
        return
      }
      candidateUrl = await fetchProtectedFileUrl(projectId, `${selectionId}.ifc`)
      if (closed || ticket !== generation) return
      const response = await fetch(candidateUrl, { signal })
      if (!response.ok) throw new Error(`IFC request failed (${response.status})`)
      const bytes = await response.arrayBuffer()
      if (closed || ticket !== generation) return
      const published = await viewer.load(bytes, `${selectionId}.ifc`)
      if (!published || closed || ticket !== generation) return
      inPlan = false
      spaces.attach(bytes, `${selectionId}.ifc`, {
        model: `${selectionId}.ifc`,
        read: (filename) => downloadProjectFile(projectId, filename),
      })
      originalAsset.value = { url: candidateUrl, name: `${selectionId}.ifc` }
      displayedProjectSelection.value = { projectId, selectionId }
      candidateUrl = undefined // ownership transferred to originalAsset
    } catch {
      if (!closed && ticket === generation)
        error.value = 'Não foi possível carregar o modelo IFC. Tente novamente.'
    } finally {
      if (candidateUrl) URL.revokeObjectURL(candidateUrl)
      if (!closed && ticket === generation) busy.value = false
    }
  }

  async function loadFromFile() {
    if (busy.value || closed) return
    busy.value = true
    error.value = ''
    try {
      const file = await new Promise<File | null>((resolve) => {
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = '.ifc'
        const finish = (file: File | null) => {
          input.remove()
          cancelPicker = undefined
          resolve(file)
        }
        cancelPicker = () => finish(null)
        input.oncancel = () => finish(null)
        input.onchange = () => finish(input.files?.[0] ?? null)
        input.click()
      })
      if (!file || closed) return
      const bytes = await file.arrayBuffer()
      if (closed) return
      displayedProjectSelection.value = null
      if (await viewer.load(bytes, file.name)) {
        inPlan = false
        spaces.attach(bytes, file.name)
      }
      // Deliberately retain the server asset for “Exportar Modelo”.
    } catch {
      if (!closed) error.value = 'Não foi possível importar o arquivo IFC.'
    } finally {
      if (!closed) busy.value = false
    }
  }

  function downloadFile() {
    if (!originalAsset.value || closed) return
    const link = document.createElement('a')
    link.href = originalAsset.value.url
    link.download = originalAsset.value.name
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  async function captureView() {
    if (busy.value || closed || state.value.status !== 'ready') return
    busy.value = true
    error.value = ''
    try {
      dimensions.clearSelection()
      const file = await images.capture(captureName.value, {
        colors: 'model',
        framing: inPlan && spaces.state.value.regions.length ? 'tight-bounds' : 'origin-scaled',
        // Legacy customer capture: 2x renderer size at 2x device pixel ratio.
        resolution: { mode: 'viewport', scale: 4 * (window.devicePixelRatio || 1) },
      })
      if (closed) return
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch {
      if (!closed) error.value = 'Não foi possível gerar a imagem.'
    } finally {
      if (!closed) busy.value = false
    }
  }

  async function navigate(action: () => Promise<void>) {
    if (busy.value || closed || state.value.status !== 'ready') return
    try {
      await action()
    } catch {
      if (!closed) error.value = 'Não foi possível alterar a visualização.'
    }
  }

  onBeforeUnmount(() => {
    closed = true
    ++generation
    request?.abort()
    cancelPicker?.()
    releaseAsset()
    // useIfcViewer owns scene disposal.
  })

  return {
    // Use the consuming app's Ref type across supported Vue patch versions.
    plans: computed(() => sharedPlans.value),
    spaces,
    busy,
    error,
    isEditorReady: computed(
      () => !busy.value && !['initializing', 'loading'].includes(state.value.status),
    ),
    canCapture: computed(() => state.value.status === 'ready' && !busy.value),
    canDownload: computed(() => originalAsset.value !== null),
    displayedProjectSelection,
    theme: computed(() => theme.value),
    hasRoof: computed(() => hasRoof.value),
    roofHidden: computed(() => roofHidden.value),
    xray: computed(() => xray.value),
    orientation: computed(() => orientation.value),
    overlay: computed(() => overlay.value),
    selectedTarget: computed(() => selectedTarget.value),
    measuring: computed(() => measuring.value),
    snapping: computed(() => snapping.value),
    gizmoSnap: computed(() => gizmoSnap.value),
    projection: computed(() => projection.value),
    autoOrtho: computed(() => autoOrtho.value),
    canGoBack: computed(() => canGoBack.value),
    isRolled: computed(() => isRolled.value),
    setTheme: presentation.setTheme,
    toggleXray: presentation.toggleXray,
    setGizmoSnap: camera.setGizmoSnap,
    setAutoOrtho: camera.setAutoOrtho,
    setProjection: (mode: 'Perspective' | 'Orthographic') => navigate(() => camera.setProjection(mode)),
    setIsometric: (corner: 'se' | 'sw' | 'ne' | 'nw') => navigate(() => camera.setIsometric(corner)),
    focusTarget: (spec: Parameters<typeof camera.focusTarget>[0]) => navigate(() => camera.focusTarget(spec)),
    focusSelection: () => navigate(async () => {
      const sel = selectedTarget.value
      if (!sel) return
      await camera.focusTarget({ target: sel.target, bounds: sel.bounds, label: sel.kind })
    }),
    alignPerpendicularToSelection: () => navigate(async () => {
      const sel = selectedTarget.value
      if (!sel?.wallNormal) return
      await camera.alignPerpendicular(sel.wallNormal, { target: sel.target, bounds: sel.bounds, label: sel.kind })
    }),
    goBack: () => navigate(camera.goBack),
    goHome: () => navigate(camera.goHome),
    resetUp: () => navigate(camera.resetUp),
    fitToScreen: () => navigate(camera.fitToScreen),
    toggleRoof: () => navigate(async () => { dimensions.reset(); await presentation.toggleRoof() }),
    toggleMeasurement: dimensions.toggleMeasurement,
    setSnapping: dimensions.setSnapping,
    clearMeasurement: dimensions.clearMeasurement,
    clearSelection: dimensions.clearSelection,
    loadProject,
    loadFromFile,
    downloadFile,
    captureView,
    selectPlan: (id: string) => navigate(async () => {
      dimensions.reset()
      await levels.selectPlan(id)
      inPlan = true
      presentation.setPlan(true)
    }),
    resetPlanView: () => navigate(async () => {
      dimensions.reset()
      await levels.resetPlanView()
      inPlan = false
      presentation.setPlan(false)
    }),
  }
}
