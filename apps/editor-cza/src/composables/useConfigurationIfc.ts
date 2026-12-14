import { computed, onBeforeUnmount, type Ref } from 'vue'
import { architecturalEntityExclusions } from '@cza/ifc/core'
import { createCameraControls } from '@cza/ifc/camera'
import { createDimensionControls } from '@cza/ifc/dimensions'
import { createPresentationControls } from '@cza/ifc/presentation'
import { createPlanControls } from '@cza/ifc/plans'
import { createSpaceExplorer, type SpaceFiles } from '@cza/ifc/spaces/explorer'
import { createVisibilityControls } from '@cza/ifc/visibility'
import { createCapture } from '@cza/ifc/capture'
import { createAreaCalculator } from '@cza/ifc/area'
import { useIfcViewer, useIfcState } from '@cza/ifc/vue'

/** Configuration workflow adapter. IFC behavior belongs exclusively to @cza/ifc. */
export function useConfigurationIfc(container: Ref<HTMLDivElement | null>, files?: SpaceFiles) {
  const { viewer, state } = useIfcViewer(container, {
    excludedCategories: architecturalEntityExclusions,
  })
  const camera = createCameraControls(viewer, { architectViews: true })
  const levels = createPlanControls(viewer)
  const spaces = createSpaceExplorer(viewer, levels.setCutHeight)
  const dimensions = createDimensionControls(viewer)
  const presentation = createPresentationControls(viewer)
  async function publish(bytes: ArrayBuffer, name: string, ticket: number) {
    if (!(await viewer.load(bytes, name)) || closed || ticket !== generation) return null
    spaces.attach(bytes, name, files)
    return bytes
  }
  const visibility = createVisibilityControls(viewer)
  const images = createCapture(viewer)
  const area = createAreaCalculator(viewer)
  let request: AbortController | undefined
  let generation = 0
  let closed = false
  let cancelPicker: (() => void) | undefined

  async function setupEditor(options: { fileName: string; fileSource?: string }) {
    const ticket = ++generation
    request?.abort()
    request = new AbortController()
    const signal = request.signal
    if (!container.value) throw new Error('Contêiner IFC indisponível')
    await viewer.initialize(container.value)
    if (closed || ticket !== generation) return null
    if (!options.fileSource) return null
    const response = await fetch(options.fileSource, { signal })
    if (!response.ok) throw new Error(`Falha ao carregar IFC (${response.status})`)
    const bytes = await response.arrayBuffer()
    if (closed || ticket !== generation) return null
    return publish(bytes, options.fileName, ticket)
  }

  function loadFromFile(): Promise<ArrayBuffer | null> {
    cancelPicker?.()
    return new Promise((resolve, reject) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = '.ifc'
      const finish = () => {
        input.remove()
        cancelPicker = undefined
      }
      cancelPicker = () => {
        finish()
        resolve(null)
      }
      input.oncancel = () => {
        finish()
        resolve(null)
      }
      input.onchange = async () => {
        const file = input.files?.[0]
        finish()
        if (!file || closed) {
          resolve(null)
          return
        }
        const ticket = ++generation
        request?.abort()
        try {
          const bytes = await file.arrayBuffer()
          if (closed || ticket !== generation) {
            resolve(null)
            return
          }
          resolve(await publish(bytes, file.name, ticket))
        } catch (error) {
          reject(error)
        }
      }
      input.click()
    })
  }

  function disposeEditor() {
    closed = true
    ++generation
    request?.abort()
    cancelPicker?.()
    return viewer.dispose()
  }
  onBeforeUnmount(() => {
    void disposeEditor()
  })

  return {
    state,
    isEditorReady: computed(() => !['initializing', 'loading'].includes(state.value.status)),
    plans: useIfcState(levels.plans),
    spaces,
    theme: useIfcState(presentation.theme),
    xray: useIfcState(presentation.xray),
    setTheme: presentation.setTheme,
    toggleXray: presentation.toggleXray,
    overlay: useIfcState(dimensions.overlay),
    selectedTarget: useIfcState(dimensions.selectedTarget),
    measuring: useIfcState(dimensions.measuring),
    snapping: useIfcState(dimensions.snapping),
    toggleMeasurement: dimensions.toggleMeasurement,
    clearMeasurement: dimensions.clearMeasurement,
    setSnapping: dimensions.setSnapping,
    clearSelection: dimensions.clearSelection,
    async focusSelection(perpendicular = false) {
      const selection = dimensions.selectedTarget.value
      if (!selection) return
      const target = { target: selection.target, bounds: selection.bounds, label: selection.kind }
      if (perpendicular && selection.wallNormal)
        await camera.alignPerpendicular(selection.wallNormal, target)
      else await camera.focusTarget(target)
    },
    toggleableElements: useIfcState(visibility.elements),
    setupEditor,
    loadFromFile,
    disposeEditor,
    ...camera,
    gizmoSnap: useIfcState(camera.gizmoSnap),
    projection: useIfcState(camera.projection),
    autoOrtho: useIfcState(camera.autoOrtho),
    canGoBack: useIfcState(camera.canGoBack),
    isRolled: useIfcState(camera.isRolled),
    hasCustomHome: useIfcState(camera.hasCustomHome),
    savedViews: useIfcState(camera.savedViews),
    async selectPlan(id: string) {
      dimensions.reset()
      await levels.selectPlan(id)
      presentation.setPlan(true)
    },
    async resetPlanView() {
      dimensions.reset()
      await levels.resetPlanView()
      presentation.setPlan(false)
    },
    async applyHiddenElements(ids: number[], hideRoof: boolean) {
      dimensions.reset()
      await visibility.applyHiddenElements(ids, hideRoof)
    },
    captureView: images.capture,
    calculateModelArea: async (visibleOnly = false) => (await area.calculate(visibleOnly)).value,
  }
}

export function downloadIfcImage(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  // Allow the browser to consume the object URL before releasing it.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
