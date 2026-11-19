<template>
  <UiProjectDropdown
    v-if="projects?.length"
    :projects="projects"
    :selected-id="currentProject?.id"
    :prominent="prominent"
    @select="selectProject"
  />
  <UiDialog v-if="showConfirmModal" title="Trocar de Projeto" @close="cancelProjectChange">
    <div class="cza-dialog-body">
      Você deseja trocar de projeto? Quaisquer modificações não salvas serão apagadas.
    </div>
    <div class="cza-dialog-actions">
      <UiButton @click="cancelProjectChange">Cancelar</UiButton>
      <UiButton variant="danger" @click="confirmProjectChange">Trocar de Projeto</UiButton>
    </div>
  </UiDialog>
  <UiToast
    :show="toastState.show"
    :message="toastState.message"
    :mode="toastState.mode"
    :duration="toastState.duration"
    @close="hideToast"
  />
</template>

<script setup lang="ts">
import { UiProjectDropdown, UiDialog, UiButton, UiToast } from '@cza/ui'
import { ref, reactive } from 'vue'
import { useProjectsStore } from '@/stores/projects'
import { storeToRefs } from 'pinia'
import type { ProjectResponse } from '@/types/types.ts'

const props = withDefaults(defineProps<{ confirmChange?: boolean; prominent?: boolean }>(), {
  confirmChange: true,
})

const projectStore = useProjectsStore()
const { currentProject, projects } = storeToRefs(projectStore)

const showConfirmModal = ref(false)
const pendingProject = ref<ProjectResponse | null>(null)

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

function handleProjectSelect(project: ProjectResponse) {
  // If selecting the same project, just close dropdown
  if (project.id === currentProject.value?.id) {
    return
  }

  pendingProject.value = project
  if (!props.confirmChange) {
    confirmProjectChange()
    return
  }
  showConfirmModal.value = true
}

function confirmProjectChange() {
  if (pendingProject.value) {
    try {
      projectStore.setCurrentProject(pendingProject.value)
      showToast('Projeto selecionado com sucesso.', 'success')
    } catch (err) {
      showToast('Falha ao selecionar projeto.', 'error')
    }
  }
  showConfirmModal.value = false
  pendingProject.value = null
}

function cancelProjectChange() {
  showConfirmModal.value = false
  pendingProject.value = null
}

function selectProject(id: string | number) {
  const project = projects.value?.find((item) => item.id === id)
  if (project) handleProjectSelect(project)
}
</script>
