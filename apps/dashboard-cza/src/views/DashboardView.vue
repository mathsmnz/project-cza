<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import DashboardSidebar from '@/components/dashboard/DashboardSidebar.vue'
import DashboardHeader from '@/components/dashboard/DashboardHeader.vue'
import type { CreateProjectRequest, UserCreationRequest } from '@/types/types.ts'
import CreateUser from '@/components/dashboard/modals/user/CreateUser.vue'
import { createProject, inviteUser } from '@/api/axios.ts'
import { useAdminUserStore } from '@/stores/adminUser.ts'
import { useToastStore } from '@/stores/toast.ts'
import { UiNavigationDrawer, UiToast as ToastNotification } from '@cza/ui'
import { useProjectStore } from '@/stores/adminProjects.ts'
import { storeToRefs } from 'pinia'
import CreateProject from '@/components/dashboard/modals/user/CreateProject.vue'

// Get access to the current route object
const route = useRoute()

const adminUserStore = useAdminUserStore()
const toastStore = useToastStore()
const adminProjectStore = useProjectStore()

const currentTitle = computed(() => {
  const title = route.meta.title || 'Dashboard'
  return String(title).toLowerCase()
})

const pageTitle = computed(
  () =>
    ({
      overview: 'Visão geral',
      projects: 'Projetos',
      users: 'Usuários',
      analytics: 'Análises',
      arm: 'ARM',
    })[currentTitle.value] || 'Dashboard',
)
const isSidebarOpen = ref(false)

const toggleSidebar = () => {
  isSidebarOpen.value = !isSidebarOpen.value
}

const { projectsPage: projectsPage } = storeToRefs(adminProjectStore)
const { usersPage: usersPage } = storeToRefs(adminUserStore)

const userToCreate = ref<UserCreationRequest>({
  email: '',
  role: 'USER',
  projectIds: [],
})

const showUserCreator = ref<boolean>(false)
const showProjectCreator = ref<boolean>(false)

const openUserCreation = () => {
  showUserCreator.value = true
}

const openProjectCreation = async () => {
  showProjectCreator.value = true
  if (usersPage.value.empty) {
    await adminUserStore.loadUsers()
  }
}

const closeProjectCreation = () => {
  showProjectCreator.value = false
}

const closeUserCreation = async () => {
  showUserCreator.value = false
  await adminUserStore.loadInvites()
}

const createUserRequest = async (
  userCreationRequest: UserCreationRequest,
  onSuccess: (invitationLink: string) => void,
  onError: () => void,
) => {
  try {
    const invitationResponse = await inviteUser(userCreationRequest)
    toastStore.addToast('Convite criado com sucesso!', 'success')
    onSuccess(invitationResponse.registrationLink)
  } catch (err) {
    toastStore.addToast('Falha ao criar convite de usuário.', 'error')
    onError()
  }
}

const createProjectRequest = async (
  projectCreationRequest: CreateProjectRequest,
  onSuccess: (creationStatus: boolean) => void,
  onError: () => void,
) => {
  try {
    const projectResponse = await createProject(projectCreationRequest)
    await adminProjectStore.loadProjects()
    toastStore.addToast('Projeto criado com sucesso!', 'success')
    onSuccess(true)
  } catch (error) {
    toastStore.addToast('Falha ao criar projeto.', 'error')
    onError()
  }
}

onMounted(async () => {
  await adminProjectStore.loadProjects()
})
</script>

<template>
  <div class="flex h-full w-screen bg-gray-50 overflow-hidden relative">
    <div class="hidden md:flex shrink-0">
      <DashboardSidebar class="h-full" />
    </div>
    <UiNavigationDrawer v-if="isSidebarOpen" @close="isSidebarOpen = false">
      <DashboardSidebar class="w-full border-r-0" @close="isSidebarOpen = false" />
    </UiNavigationDrawer>

    <!-- Main Content Area -->
    <div class="min-w-0 flex-1 flex flex-col overflow-hidden">
      <!-- Header -->
      <DashboardHeader
        :title="currentTitle"
        :sidebar-open="isSidebarOpen"
        @create-user="openUserCreation"
        @create-project="openProjectCreation"
        @toggle-sidebar="toggleSidebar"
      />

      <main class="flex-1 overflow-auto p-4 md:p-8">
        <div class="max-w-7xl mx-auto flex flex-col space-y-6">
          <header class="flex items-center justify-between border-b border-gray-300 pb-4">
            <h1 class="text-3xl font-semibold text-gray-950 tracking-tight">
              {{ pageTitle }}
            </h1>
          </header>

          <section class="flex-1">
            <router-view />
          </section>
        </div>
      </main>
    </div>

    <!-- Modals -->
    <create-user
      v-if="showUserCreator"
      :available-projects="projectsPage.content"
      @cancel="closeUserCreation"
      @create-invitation="createUserRequest"
    />
    <create-project
      v-if="showProjectCreator"
      :available-users="usersPage.content"
      @cancel="closeProjectCreation"
      @create-project="createProjectRequest"
    />

    <ToastNotification
      :show="toastStore.isVisible"
      :message="toastStore.activeToast?.message || ''"
      :mode="toastStore.activeToast?.mode || 'success'"
      :duration="toastStore.activeToast?.duration || 3000"
      @close="toastStore.onToastClosed"
    />
  </div>
</template>

<style scoped>
/* Ensure the layout takes full height */
.flex {
  min-height: 0;
}
</style>
