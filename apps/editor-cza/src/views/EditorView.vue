<template>
  <div class="flex h-full w-full min-w-0 bg-gray-50 overflow-hidden">
    <div class="flex-grow min-w-0 overflow-auto p-4 sm:p-6">
      <div class="max-w-7xl mx-auto">
        <div class="flex flex-col items-start mb-6 gap-4">
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="text-2xl font-bold text-gray-900 uppercase tracking-wide">
              Editor de Customizações
            </h1>
            <span
              v-if="currentProject"
              class="px-2.5 py-1 text-xs font-semibold border border-black"
              :class="isModified ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'"
            >
              {{ isModified ? 'Alterações locais não publicadas' : 'Publicado' }}
            </span>
          </div>
          <div class="cza-action-group" aria-label="Ações do projeto">
            <UiButton @click="loadFile">Carregar JSON</UiButton>
            <UiButton @click="saveFile">Download JSON</UiButton>
            <UiButton @click="setBaseFile">Definir IFC base</UiButton>
            <UiButton @click="handleUploadBaseImage">Upload Imagem Base</UiButton>
            <UiButton @click="openBaseModelEditor">Configurar Casa Base</UiButton>
            <UiButton @click="showTagsManager = true">Gerenciar Tags</UiButton>
            <UiButton variant="primary" :disabled="isPublishing" @click="uploadSelection">
              {{ isPublishing ? 'Publicando...' : 'Publicar Projeto' }}
            </UiButton>
          </div>
        </div>

        <div
          v-if="publishErrors.length > 0"
          role="alert"
          class="mb-6 border-2 border-red-700 bg-red-50 p-4 text-sm text-red-900"
        >
          <div class="flex items-center justify-between gap-2 mb-2">
            <strong class="font-semibold">Não foi possível publicar a configuração:</strong>
            <button
              type="button"
              class="text-xs underline font-medium"
              @click="publishErrors = []"
            >
              Fechar
            </button>
          </div>
          <ul class="list-disc pl-5 space-y-1">
            <li v-for="(errMsg, idx) in publishErrors" :key="idx">{{ errMsg }}</li>
          </ul>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <groups-card
            :groups="data"
            :selected-group="selectedGroup"
            @select-group="selectGroup"
            @edit-group="editGroup"
            @add-group="addGroup"
            @delete-group="deleteGroup"
          />

          <combo-card
            :selected-group="selectedGroup"
            @edit-combo="editCombo"
            @delete-combo="deleteCombo"
            @add-combo="addCombo"
          />

          <plants-card
            :selections="selections"
            :hasBaseFile="hasFile"
            @add-selection="addSelection"
            @edit-selection="editSelection"
            @delete-selection="deleteSelection"
            @edit-ifc="editIfc"
            @upload-image="handleUploadImage"
          />
        </div>
      </div>
    </div>

    <selection-editor
      v-if="editingSelection"
      :selection="editingSelection"
      :available-combos="data"
      :project-id="currentProject?.id ?? ''"
      :base-value="currentProject?.baseValue ?? 0"
      @save="saveSelection"
      @cancel="cancelEdit"
    />
    <group-editor
      v-if="editingGroup"
      :group="editingGroup"
      :project-id="currentProject?.id ?? ''"
      @save="saveGroup"
      @cancel="cancelEdit"
    />
    <BaseModelEditor
      v-if="showBaseModelEditor"
      :base-cost="currentProject?.baseCost ?? null"
      :base-value="currentProject?.baseValue ?? null"
      :base-area="baseModelArea"
      :busy="baseModelBusy"
      :error="baseModelError"
      :base-residents="currentProject?.baseResidents ?? null"
      :base-ifc-file-id="'base.ifc'"
      @save="saveBaseModel"
      @cancel="showBaseModelEditor = false"
    />
    <combo-editor
      v-if="editingCombo"
      :combo="editingCombo"
      @save="saveCombo"
      @cancel="cancelEdit"
    />
    <ToastNotification
      :show="toastState.show"
      :message="toastState.message"
      :mode="toastState.mode"
      :duration="toastState.duration"
      @close="hideToast"
    />
    <IfcEditor
      v-if="showViewer"
      :key="JSON.stringify([currentProject?.id, currentFile])"
      :mode="viewerMode"
      :project-id="currentProject?.id ?? null"
      :ifc-file="currentFile"
      :has-file="currentFile === 'base.ifc' ? baseFileAvailable !== false : viewerSelection?.hasIfc !== false"
      :current-area="currentFile === 'base.ifc' ? baseModelArea : viewerSelection?.area"
      :display-name="viewerDisplayName"
      @close="handleViewerClose"
      @area-calculated="handleAreaCalculated"
      @ifc-saved="handleIfcSaved"
    />
    <TagsManager
      v-if="showTagsManager"
      :project-id="currentProject?.id ?? ''"
      @close="showTagsManager = false"
      @toast="showToast"
    />
  </div>
</template>

<script lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import GroupEditor from '@/components/editor/modals/GroupEditor.vue'
import ComboEditor from '@/components/editor/modals/ComboEditor.vue'
import SelectionEditor from '@/components/editor/modals/SelectionEditor.vue'
import BaseModelEditor from '@/components/editor/modals/BaseModelEditor.vue'
import TagsManager from '@/components/editor/modals/TagsManager.vue'
import { UiButton, UiToast as ToastNotification } from '@cza/ui'
import IfcEditor from '@/components/editor/modals/IfcEditor.vue'
import GroupsCard from '@/components/editor/GroupsCard.vue'
import ComboCard from '@/components/editor/ComboCard.vue'
import type { Combo, CustomizationSchema, Group, Selection } from '@/types/types.ts'
import { generateUniqueId } from '@/util/util.ts'
import { useProjectsStore } from '@/stores/projects.ts'
import { storeToRefs } from 'pinia'
import {
  downloadProjectFile,
  setProjectSelections,
  updateProjectBaseModel,
  fetchProjectSelections,
  uploadProjectFile,
} from '@/api/axios.ts'
import PlantsCard from '@/components/editor/PlantsCard.vue'

export default {
  components: {
    UiButton,
    PlantsCard,
    ComboCard,
    GroupsCard,
    GroupEditor,
    ComboEditor,
    SelectionEditor,
    BaseModelEditor,
    TagsManager,
    ToastNotification,
    IfcEditor,
  },
  setup() {
    const data = ref<Group[]>([])
    const selectedGroup = ref<Group | null>(null)
    const editingGroup = ref<Group | null>(null)
    const editingCombo = ref<Combo | null>(null)
    const selections = ref<Selection[]>([])
    const editingSelection = ref<Selection | null>(null)
    const editingSelectionOriginalId = ref<string | null>(null)
    const selectedIndex = ref<number | null>(null)
    const toastState = reactive({
      show: false,
      message: '',
      mode: 'success' as 'success' | 'error' | 'alert', // 'success', 'error', 'alert'
      duration: 3000, // Default duration
    })

    const baseFileAvailable = ref<boolean | null>(null)
    const hasFile = computed(() => baseFileAvailable.value === true)

    const projectStore = useProjectsStore()
    const { currentProject, currentProjectCustomization, isModified } = storeToRefs(projectStore)
    const publishErrors = ref<string[]>([])
    const isPublishing = ref(false)

    const currentFile = ref<string | null>(null)
    const showViewer = ref(false)
    const viewerSelection = computed(() => selections.value.find(s => s.id === currentFile.value))
    const baseModelArea = ref<number | null>(null)
    watch(
      [() => currentProject.value?.id, () => currentProject.value?.baseArea],
      ([id, area], previous) => {
        if (previous && id !== previous[0]) showViewer.value = false
        baseModelArea.value = area ?? null
      },
      { immediate: true },
    )
    const viewerDisplayName = ref<string>('')

    const viewerMode = ref<string>('base-card')
    const showTagsManager = ref(false)

    const handleViewerClose = async () => {
      showViewer.value = false
      if (currentProject.value) {
        try {
          const customizations = await fetchProjectSelections(currentProject.value.id)
          if (customizations && customizations.selections) {
            for (const localSel of selections.value) {
              const remoteSel = customizations.selections.find((s) => s.id === localSel.id)
              if (remoteSel) {
                localSel.hasImage = remoteSel.hasImage
                localSel.hasIfc = remoteSel.hasIfc
              }
            }
          }
        } catch (error) {
          console.error('Failed to fetch customizations for updating file states', error)
        }
      }
    }

    // Only a confirmed missing file should open an empty viewer. If the
    // preliminary lookup failed, the modal can retry the actual download.
    watch(() => currentProject.value?.id, async (id, _, onCleanup) => {
      baseFileAvailable.value = null
      if (!id) return
      let current = true
      onCleanup(() => { current = false })
      try {
        const file = await downloadProjectFile(id, 'base.ifc')
        if (current && baseFileAvailable.value == null) baseFileAvailable.value = !!file
      } catch (error) {
        if (current && baseFileAvailable.value == null &&
            (error as { response?: { status?: number } }).response?.status === 404)
          baseFileAvailable.value = false
      }
    }, { immediate: true })

    const handleIfcSaved = () => {
      if (currentFile.value === 'base.ifc') baseFileAvailable.value = true
      else if (viewerSelection.value) viewerSelection.value.hasIfc = true
    }

    const setBaseFile = async () => {
      currentFile.value = 'base.ifc'
      viewerDisplayName.value = 'Casa Base'
      showViewer.value = true
    }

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

    const loadFile = () => {
      const fileInput = document.createElement('input')
      fileInput.type = 'file'
      fileInput.accept = 'application/json'
      fileInput.onchange = (e) => {
        const file = (e.target as HTMLInputElement).files?.[0]
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
          try {
            const rawData = JSON.parse(reader.result as string)

            if (!rawData.data || !Array.isArray(rawData.data)) {
              showToast('Falha ao carregar o arquivo JSON. Verifique o formato.', 'error')
              throw new Error("Invalid JSON structure: 'data' is missing or not an array.")
            }

            data.value = rawData.data.map((group: Group) => ({
              id: group.id || Math.random().toString(36).substr(2, 9), // Generate fallback ID
              label: group.label || 'Sem Nome',
              tags: Array.isArray(group.tags) ? group.tags : [],
              combos:
                group.combos?.map((combo: Combo) => ({
                  id: combo.id || Math.random().toString(36).substr(2, 9), // Unique fallback ID
                  label: combo.label || 'Sem Nome',
                  associated: combo.associated || '',
                  compat: Array.isArray(combo.compat) ? combo.compat : [],
                })) || [],
            }))

            selections.value = rawData.selections || []
            projectStore.markModified(true)
            publishErrors.value = []
            console.log('Loaded and transformed JSON data:', selections.value)
          } catch (err) {
            console.error('Error loading JSON:', err)
            showToast('Falha ao carregar o arquivo JSON. Verifique o formato.', 'error')
          }
        }
        reader.readAsText(file)
      }
      fileInput.click()
    }

    const saveFile = () => {
      const blob = new Blob(
        [JSON.stringify({ data: data.value, selections: selections.value }, null, 2)],
        { type: 'application/json' },
      )
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'options.json'
      link.click()
      showToast('Ação completada com sucesso!', 'success')
    }

    const editIfc = (id: string) => {
      console.log(id)
      showViewer.value = true
      currentFile.value = id
      const sel = selections.value.find((s) => s.id === id)
      viewerDisplayName.value = sel?.label ?? id
    }

    const renameFile = (id: string) => {
      console.log(id)
      const fileInput = document.createElement('input')
      fileInput.type = 'file'
      fileInput.accept = '.ifc, image/*'
      fileInput.onchange = (e) => {
        const file = (e.target as HTMLInputElement).files?.[0]

        if (file) {
          const fileType = file.name.split('.')[1]

          currentFile.value = file.name

          console.log(fileType)
          const newFile = new File([file], `${id}.${fileType}`, {
            type: `.${fileType}`,
          })

          // Create a download link for the renamed file
          const downloadLink = document.createElement('a')
          downloadLink.href = URL.createObjectURL(newFile)
          downloadLink.download = newFile.name // Specify the new filename
          downloadLink.click() // Trigger the download
        }
      }

      fileInput.click()
    }

    const handleUploadImage = (id: string) => {
      const fileInput = document.createElement('input')
      fileInput.type = 'file'
      fileInput.accept = 'image/png, image/jpeg'
      fileInput.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0]
        if (!file) return

        try {
          if (!currentProject.value?.id) {
            showToast('Projeto não encontrado', 'error')
            return
          }

          showToast('Enviando imagem...', 'success')

          const newFile = new File([file], `${id}.png`, { type: 'image/png' })
          await uploadProjectFile(newFile, currentProject.value.id)

          const index = selections.value.findIndex((s) => s.id === id)
          if (index !== -1 && selections.value[index]) {
            selections.value[index].hasImage = true
          }

          showToast('Imagem enviada com sucesso!', 'success')
        } catch (error) {
          showToast('Erro ao enviar imagem', 'error')
        }
      }
      fileInput.click()
    }

    const handleUploadBaseImage = () => {
      const fileInput = document.createElement('input')
      fileInput.type = 'file'
      fileInput.accept = 'image/png, image/jpeg'
      fileInput.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0]
        if (!file) return

        try {
          if (!currentProject.value?.id) {
            showToast('Projeto não encontrado', 'error')
            return
          }

          showToast('Enviando imagem base...', 'success')

          const newFile = new File([file], 'base.png', { type: 'image/png' })
          await uploadProjectFile(newFile, currentProject.value.id)

          showToast('Imagem base enviada com sucesso!', 'success')
        } catch (error) {
          showToast('Erro ao enviar imagem base', 'error')
        }
      }
      fileInput.click()
    }

    const handleAreaCalculated = (area: number) => {
      if (!Number.isFinite(area) || area <= 0) return
      if (currentFile.value === 'base.ifc') {
        baseModelArea.value = area
      } else if (viewerSelection.value) {
        viewerSelection.value.area = area
        projectStore.markModified(true)
      }
    }

    const selectGroup = (group: Group | null) => {
      selectedGroup.value = group
      console.log('Selected group:', selectedGroup.value)
    }

    const makeUniqueId = (prefix: string) =>
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `${prefix}-${crypto.randomUUID().slice(0, 8)}`
        : `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

    const addGroup = () => {
      const newGroup: Group = {
        id: makeUniqueId('grp'),
        label: 'Novo grupo',
        combos: [],
        tags: [],
      }
      data.value.push(newGroup)
      projectStore.markModified(true)
      showToast('Grupo adicionado!', 'success')
    }

    const deleteGroup = () => {
      if (selectedGroup.value) {
        const deletedGroupId = selectedGroup.value.id
        const removedAssociated = new Set(
          selectedGroup.value.combos.map((c) => c.associated).filter(Boolean),
        )
        data.value = data.value.filter((group) => group.id !== deletedGroupId)
        selections.value = selections.value.map((sel) => ({
          ...sel,
          relatedGroups: sel.relatedGroups.filter((gid) => gid !== deletedGroupId),
          relatedCombos: sel.relatedCombos.filter((cid) => !removedAssociated.has(cid)),
        }))
        selectedGroup.value = null
        projectStore.markModified(true)
        showToast('Grupo removido!', 'success')
      }
    }

    const addCombo = () => {
      if (selectedGroup.value) {
        const newCombo: Combo = {
          id: makeUniqueId('opt'),
          label: 'Nova opção',
          associated: '',
          compat: [],
        }

        selectedGroup.value.combos.push(newCombo)
        projectStore.markModified(true)
        showToast('Opção adicionada!', 'success')
      }
    }

    const deleteCombo = (index: number) => {
      if (selectedGroup.value) {
        const [deletedCombo] = selectedGroup.value.combos.splice(index, 1)
        if (deletedCombo?.associated) {
          selections.value = selections.value.map((sel) => ({
            ...sel,
            relatedCombos: sel.relatedCombos.filter((cid) => cid !== deletedCombo.associated),
          }))
        }
        projectStore.markModified(true)
        showToast('Opção removida!', 'success')
      }
    }

    const editCombo = (index: number) => {
      if (selectedGroup.value && selectedGroup.value.combos && selectedGroup.value.combos[index]) {
        console.log('Editing combo:', selectedGroup.value.combos[index])
        // Ensure you create a deep copy if 'compat' array can be mutated in the editor
        editingCombo.value = JSON.parse(JSON.stringify(selectedGroup.value.combos[index]))
        selectedIndex.value = index
      } else {
        console.error('Combo not found!')
      }
    }

    const saveCombo = (updatedCombo: Combo) => {
      console.log('Attempting to save combo:', updatedCombo)

      if (!selectedGroup.value || selectedIndex.value == null) {
        console.error(
          'Save failed: Invalid state. No selected group or combo index.',
          'Selected Group:',
          selectedGroup.value,
          'Selected Index:',
          selectedIndex.value,
        )
        editingCombo.value = null
        selectedIndex.value = null
        showToast('Erro ao salvar a opção.', 'error')
        return
      }

      console.log(
        'Saving combo at index:',
        selectedIndex.value,
        'in group:',
        selectedGroup.value.label,
      )

      selectedGroup.value.combos[selectedIndex.value] = { ...updatedCombo }

      editingCombo.value = null
      selectedIndex.value = null
      showToast('Opção salva com sucesso!', 'success')
    }

    const cancelEdit = () => {
      console.log('Edit canceled')
      editingGroup.value = null
      editingCombo.value = null
      editingSelection.value = null
    }

    // Function to edit group
    const editGroup = (group: Group) => {
      editingGroup.value = { ...group }
    }

    const saveSelection = async (updatedSelection: Selection) => {
      // Use the original ID (before any regeneration on open) to locate the entry.
      const lookupId = editingSelectionOriginalId.value ?? updatedSelection.id
      const index = selections.value.findIndex((sel) => sel.id === lookupId)

      if (index !== -1) {
        if (updatedSelection.relatedCombos.length > 0) {
          console.log('Generating ID for combos:', updatedSelection.relatedCombos)

          // Sort before hashing so the ID is deterministic regardless of check order,
          // matching the same canonical format used in sistema-cza (OptionsView).
          const sortedCombos = [...updatedSelection.relatedCombos].sort()
          const uniqueId = await generateUniqueId(sortedCombos)
          console.log('Generated unique ID:', uniqueId)

          // Update the selection ID
          updatedSelection.id = uniqueId
        }

        selections.value[index] = { ...updatedSelection }
        console.log('Updated selection:', updatedSelection)
        showToast('(' + updatedSelection.label + ')' + ' - Planta salva com sucesso!', 'success')
      } else {
        console.error('Could not find selection to update:', updatedSelection)
        showToast('Erro ao salvar a planta.', 'error')
      }

      editingSelection.value = null
      editingSelectionOriginalId.value = null
    }

    const showBaseModelEditor = ref(false)
    const baseModelBusy = ref(false)
    const baseModelError = ref('')

    const openBaseModelEditor = () => {
      baseModelError.value = ''
      showBaseModelEditor.value = true
    }

    const saveBaseModel = async (payload: {
      baseCost: number
      baseValue: number
      baseArea: number
      baseResidents: number
      baseIfcFileId: string
    }) => {
      if (baseModelBusy.value) return
      if (!currentProject.value) {
        baseModelError.value = 'Selecione um projeto para salvar a Casa Base.'
        return
      }
      baseModelBusy.value = true
      baseModelError.value = ''
      try {
        const updatedProject = await updateProjectBaseModel(currentProject.value.id, payload)
        currentProject.value.baseCost = updatedProject.baseCost
        currentProject.value.baseValue = updatedProject.baseValue
        currentProject.value.baseArea = updatedProject.baseArea
        baseModelArea.value = updatedProject.baseArea ?? null
        currentProject.value.baseResidents = updatedProject.baseResidents
        currentProject.value.baseIfcFileId = updatedProject.baseIfcFileId
        showToast('Casa base configurada com sucesso.', 'success')
        showBaseModelEditor.value = false
      } catch (err) {
        baseModelError.value = 'Erro ao atualizar a Casa Base. Tente novamente.'
      } finally {
        baseModelBusy.value = false
      }
    }

    const saveGroup = (updatedGroup: Group) => {
      const index = data.value.findIndex((group) => group.id === updatedGroup.id)
      if (index !== -1) {
        data.value[index] = { ...updatedGroup }
        console.log('Saved group:', updatedGroup)
        showToast('Grupo salvo com sucesso!', 'success')
      } else {
        showToast('Erro ao salvar o grupo.', 'error')
      }
      editingGroup.value = null
    }

    const addSelection = () => {
      const newSelection: Selection = {
        id: selections.value.length.toString(), // This will be replaced on first save
        label: 'Nova Planta ' + (selections.value.length + 1),
        description: '',
        relatedCombos: [],
        relatedGroups: [],
      }

      // Add the selection object to the selections array
      selections.value.push(newSelection)
      console.log('Added selection:', newSelection)
      showToast('Nova planta adicionada!', 'success')
    }

    const editSelection = async (selection: Selection) => {
      console.log('Editing:', selection)
      const copy: Selection = JSON.parse(JSON.stringify(selection))

      // Remember the original ID so saveSelection can find this entry in the
      // selections array even after the ID is regenerated below.
      editingSelectionOriginalId.value = selection.id

      // Regenerate the ID from the current sorted combos before opening the modal.
      // This corrects any selection whose ID was saved with a non-canonical combo order,
      // ensuring it matches the hash that sistema-cza would compute for the same combos.
      if (copy.relatedCombos && copy.relatedCombos.length > 0) {
        const sortedCombos = [...copy.relatedCombos].sort()
        copy.id = await generateUniqueId(sortedCombos)
      }

      editingSelection.value = copy
    }

    const deleteSelection = (index: number) => {
      const deletedSelection = selections.value.splice(index, 1)
      console.log('deleted:', deletedSelection)
      showToast('Planta removida!', 'success')
    }

    const uploadBaseFile = async (): Promise<void> => {}

    const validateBeforePublish = (): string[] => {
      const errs: string[] = []
      if (!data.value.length) {
        errs.push('Adicione pelo menos um grupo de customização.')
      }
      if (!selections.value.length) {
        errs.push('Adicione pelo menos uma seleção/combinação.')
      }
      const seenAssoc = new Set<string>()
      data.value.forEach((g, gi) => {
        if (!g.label?.trim()) errs.push(`Grupo #${gi + 1}: nome obrigatório.`)
        if (!g.combos?.length) errs.push(`Grupo "${g.label || gi + 1}": adicione ao menos uma opção.`)
        g.combos?.forEach((c, ci) => {
          if (!c.label?.trim()) errs.push(`Grupo "${g.label}": opção #${ci + 1} sem nome.`)
          if (!c.associated?.trim()) {
            errs.push(`Opção "${c.label || ci + 1}": chave associada obrigatória.`)
          } else if (seenAssoc.has(c.associated)) {
            errs.push(`Chave associada duplicada: "${c.associated}".`)
          } else {
            seenAssoc.add(c.associated)
          }
        })
      })
      const seenCombos = new Set<string>()
      selections.value.forEach((s, si) => {
        if (!s.label?.trim()) errs.push(`Seleção #${si + 1}: nome obrigatório.`)
        if (!s.relatedCombos?.length) {
          errs.push(`Seleção "${s.label || si + 1}": vincule ao menos uma opção.`)
        } else {
          const sig = [...s.relatedCombos].sort().join(',')
          if (seenCombos.has(sig)) {
            errs.push(`Combinação duplicada na seleção "${s.label || si + 1}".`)
          }
          seenCombos.add(sig)
        }
        if (s.cost == null || s.cost < 0) errs.push(`Seleção "${s.label || si + 1}": custo inválido.`)
        if (s.area == null || s.area <= 0) errs.push(`Seleção "${s.label || si + 1}": área deve ser maior que zero.`)
      })
      return errs
    }

    const uploadSelection = async (): Promise<void> => {
      publishErrors.value = []
      if (!currentProject.value) {
        publishErrors.value = ['Selecione um projeto antes de publicar.']
        showToast('Selecione um projeto antes de publicar.', 'error')
        return
      }

      const localErrors = validateBeforePublish()
      if (localErrors.length > 0) {
        publishErrors.value = localErrors
        showToast('Corrija os erros de validação antes de publicar.', 'error')
        return
      }

      const customizationSchema: CustomizationSchema = {
        id: currentProjectCustomization.value?.id ?? null,
        label: currentProject.value.description ?? '',
        groups: data.value ?? [],
        selections: selections.value ?? [],
        projectId: currentProject.value.id,
      }

      isPublishing.value = true
      try {
        const updated = await setProjectSelections(currentProject.value.id, customizationSchema)
        projectStore.setCustomization(updated)
        showToast('Projeto publicado com sucesso!', 'success')
      } catch (err: unknown) {
        const respData = (err as { response?: { data?: { message?: string; fieldErrors?: Array<{ field: string; message: string }> } } })?.response?.data
        if (respData?.fieldErrors?.length) {
          publishErrors.value = respData.fieldErrors.map((fe) => `${fe.field}: ${fe.message}`)
        } else if (respData?.message) {
          publishErrors.value = [respData.message]
        } else {
          publishErrors.value = ['Falha ao publicar projeto. Verifique os dados e tente novamente.']
        }
        showToast('Falha ao publicar projeto.', 'error')
      } finally {
        isPublishing.value = false
      }
    }

    watch(
      currentProjectCustomization,
      () => {
        if (currentProjectCustomization.value) {
          data.value = currentProjectCustomization.value.groups
          selections.value = currentProjectCustomization.value.selections
        } else {
          data.value = []
          selections.value = []
        }
      },
      { immediate: true }, // logs immediately when component is mounted
    )

    return {
      data,
      selectedGroup,
      editingSelection,
      selections,
      editingGroup,
      editingCombo,
      loadFile,
      uploadSelection,
      handleUploadImage,
      handleUploadBaseImage,
      saveFile,
      selectGroup: selectGroup,
      addGroup,
      deleteGroup,
      addCombo,
      editIfc,
      deleteCombo,
      editCombo,
      saveCombo,
      cancelEdit,
      editGroup,
      saveGroup,
      addSelection,
      editSelection,
      currentProject,
      isModified,
      publishErrors,
      isPublishing,
      saveSelection,
      currentFile,
      viewerSelection,
      showViewer,
      handleViewerClose,
      hasFile,
      baseFileAvailable,
      handleIfcSaved,
      deleteSelection,
      renameFile,
      toastState,
      hideToast,
      setBaseFile,
      viewerMode,
      viewerDisplayName,
      handleAreaCalculated,
      showTagsManager,
      showToast,
      showBaseModelEditor,
      baseModelArea,
      baseModelBusy,
      baseModelError,
      openBaseModelEditor,
      saveBaseModel,
    }
  },
}
</script>

<style scoped></style>
