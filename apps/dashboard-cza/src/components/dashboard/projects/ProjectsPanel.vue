<script setup lang="ts">
import { UiField, UiFeedback, UiPagination } from '@cza/ui'
import { computed, onMounted, ref } from 'vue'
import ProjectsTable from './ProjectsTable.vue'
import type { ProjectResponse } from '@/types/types.ts'
import EditProject from '@/components/dashboard/modals/project/EditProject.vue'
import { useAdminUserStore } from '@/stores/adminUser.ts'
import { storeToRefs } from 'pinia'
import { useProjectStore } from '@/stores/adminProjects.ts'
import DeleteProject from '@/components/dashboard/modals/project/DeleteProject.vue'
import { useToastStore } from '@/stores/toast.ts' // Import the new table component

const page = {
  page: 0,
  size: 10,
  sort: 'name,asc',
}

const userStore = useAdminUserStore()
const projectStore = useProjectStore()
const toastStore = useToastStore()
const { usersPage: usersPage } = storeToRefs(userStore)
const { projectsPage: projectsPage } = storeToRefs(projectStore)

const showProjectEditor = ref<boolean>(false)
const deletionBusy = ref(false)
const deletionError = ref('')
const showProjectDeletion = ref<boolean>(false)
const projectToEdit = ref<ProjectResponse | null>(null)

const openProjectEditor = async (project: ProjectResponse) => {
  try {
    await userStore.loadUsers()
    projectToEdit.value = project
    showProjectEditor.value = true
  } catch (error) {
    console.error(error)
    toastStore.addToast('Falha ao carregar usuários.', 'error')
  }
}

const openProjectDeletion = async (project: ProjectResponse) => {
  projectToEdit.value = project
  deletionError.value = ''
  showProjectDeletion.value = true
}

const closeModal = () => {
  showProjectEditor.value = false
  showProjectDeletion.value = false
}

const saveProject = async (
  project: ProjectResponse,
  onSuccess: () => void,
  onError: () => void,
) => {
  try {
    await projectStore.saveProject(project)
    showProjectEditor.value = false
    projectToEdit.value = null
    toastStore.addToast('Projeto salvo com sucesso.', 'success')
    onSuccess()
  } catch (error) {
    console.error(error)
    toastStore.addToast('Falha ao salvar projeto.', 'error')
    onError()
  }
}

const attemptProjectDeletion = async (confirmationCode: string) => {
  if (deletionBusy.value) return
  deletionBusy.value = true
  deletionError.value = ''
  try {
    if (projectToEdit.value) {
      const projectName = projectToEdit.value.name
      await projectStore.removeProject(projectToEdit.value.id, confirmationCode)

      closeModal()

      toastStore.addToast(`Projeto ${projectName} apagado com sucesso.`, 'success')
    }
  } catch (error) {
    deletionError.value =
      error instanceof Error ? error.message : 'Não foi possível apagar o projeto.'
    if (error instanceof Error) {
      toastStore.addToast(error.message, 'error')
    } else {
      toastStore.addToast('Erro inesperado.', 'error')
    }
    console.error(error)
  } finally {
    deletionBusy.value = false
  }
}

onMounted(async () => {
  await projectStore.loadProjects(page.page, page.size, page.sort)
})

const search = ref('')
const visibleProjects = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  return projectsPage.value.content.filter((project) =>
    `${project.name} ${project.description} ${project.id}`.toLocaleLowerCase().includes(query),
  )
})

const changePage = async (number: number) => {
  search.value = ''
  await projectStore.loadProjects(number, page.size, page.sort)
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 class="text-lg font-semibold text-black">
          Todos os projetos
          <span class="ml-2 border border-gray-300 px-2 py-1 text-xs tabular-nums">{{
            projectsPage.totalElements
          }}</span>
        </h2>
        <p class="mt-2 text-sm text-gray-600">Gerencie informações e acesso aos projetos CZA+.</p>
      </div>
      <div class="w-full sm:max-w-xs">
        <UiField v-slot="field" label="Buscar nesta página">
          <input
            :id="field.id"
            v-model="search"
            type="search"
            placeholder="Nome, descrição ou ID"
            class="cza-control"
            :aria-describedby="field.describedBy"
          />
        </UiField>
      </div>
    </div>

    <UiFeedback v-if="projectStore.loading" mode="loading" title="Carregando projetos…" />
    <ProjectsTable
      v-else
      :projects="visibleProjects"
      :filtered="Boolean(search.trim())"
      @edit="openProjectEditor"
      @delete="openProjectDeletion"
    />

    <UiPagination
      :page="projectsPage.number"
      :total-pages="projectsPage.totalPages"
      :count="visibleProjects.length"
      :busy="projectStore.loading"
      @change="changePage"
    />

    <edit-project
      v-if="showProjectEditor"
      :current-project="projectToEdit"
      :available-users="usersPage.content"
      @edit-project="saveProject"
      @cancel="closeModal"
    />

    <delete-project
      v-if="showProjectDeletion"
      :busy="deletionBusy"
      :error="deletionError"
      :project-name="projectToEdit ? projectToEdit.name : 'INVALID NAME'"
      @confirm="attemptProjectDeletion"
      @cancel="closeModal"
    />
  </div>
</template>
