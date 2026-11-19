<script setup lang="ts">
import { UiTabs, UiFeedback } from '@cza/ui'
import { ref, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useAdminUserStore } from '@/stores/adminUser.ts' // Adjust path if needed
import type { UserResponse, PasswordRecoveryRequest } from '@/types/types.ts'

// Components
import UsersTable from '@/components/dashboard/users/UsersTable.vue'
import EditUser from '@/components/dashboard/modals/user/EditUser.vue'
import InvitesTable from '@/components/dashboard/users/InvitesTable.vue'
import PasswordRecoveryTable from '@/components/dashboard/users/PasswordRecoveryTable.vue'
import DeleteUser from '@/components/dashboard/modals/user/DeleteUser.vue'
import { useAuthStore } from '@/stores/auth.ts'
import { useToastStore } from '@/stores/toast.ts'

// ======================
// Store Setup
// ======================
const adminUserStore = useAdminUserStore()
const authStore = useAuthStore()
const toastStore = useToastStore()

const {
  usersPage: usersInfoPage,
  invitesPage: invitesInfoPage,
  recoveriesPage: recoveryInfoPage,
} = storeToRefs(adminUserStore)

const currentUser = authStore.user

// ======================
// Local UI State
// ======================
const showUserEditor = ref<boolean>(false)
const showUserDeletion = ref<boolean>(false)
const userToEdit = ref<UserResponse | null>(null)
const activeTab = ref('All Users')
const dialogBusy = ref(false)
const dialogError = ref('')
const tabs = [
  { value: 'All Users', label: 'Usuários' },
  { value: 'Invites', label: 'Convites' },
  { value: 'Recovery Requests', label: 'Recuperação de senha' },
]

const pageConfig = {
  page: 0,
  size: 10,
  sort: ',asc',
}

// ======================
// Methods
// ======================

const editCurrentUser = (user: UserResponse): void => {
  dialogError.value = ''
  userToEdit.value = user
  showUserEditor.value = true
}

const openUserDeletion = (userToDelete: UserResponse): void => {
  if (currentUser) {
    if (currentUser.username === userToDelete.username) {
      toastStore.addToast('You can’t delete your own account.', 'error')
      return
    }
    dialogError.value = ''
    userToEdit.value = userToDelete
    showUserDeletion.value = true
  }
}

const attemptUserDeletion = async (confirmationCode: string): Promise<void> => {
  if (dialogBusy.value || !userToEdit.value) {
    return
  }

  dialogBusy.value = true
  dialogError.value = ''
  try {
    const username = userToEdit.value.username

    await adminUserStore.removeUser(userToEdit.value.id, confirmationCode)

    closeModal()

    toastStore.addToast(`Usuário ${username} apagado com sucesso.`, 'success')
  } catch (error) {
    dialogError.value =
      error instanceof Error ? error.message : 'Não foi possível apagar o usuário.'
    if (error instanceof Error) {
      toastStore.addToast(error.message, 'error')
    } else {
      toastStore.addToast('Erro inesperado.', 'error')
    }
    console.error(error)
  } finally {
    dialogBusy.value = false
  }
}

const closeModal = (): void => {
  showUserEditor.value = false
  showUserDeletion.value = false
  userToEdit.value = null
}

const saveUser = async (updatedUser: UserResponse): Promise<void> => {
  if (dialogBusy.value) return
  dialogBusy.value = true
  dialogError.value = ''
  try {
    await adminUserStore.saveUser(updatedUser, pageConfig.page, pageConfig.size)
    showUserEditor.value = false
    userToEdit.value = null
    toastStore.addToast('Usuário salvo com sucesso.', 'success')
  } catch (error) {
    dialogError.value = 'Não foi possível salvar o usuário. Tente novamente.'
    console.error(error)
    toastStore.addToast('Falha ao salvar usuário.', 'error')
  } finally {
    dialogBusy.value = false
  }
}

// Invitations
const refreshInvites = async (token: string) => {
  try {
    await adminUserStore.refreshUserInvitation(token)
    toastStore.addToast('Convite atualizado com sucesso.', 'success')
  } catch (error) {
    console.error(error)
    toastStore.addToast('Falha ao atualizar convite.', 'error')
  }
}
const revokeInvite = async (token: string) => {
  try {
    await adminUserStore.revokeUserInvitation(token)
    toastStore.addToast('Convite revogado com sucesso.', 'success')
  } catch (error) {
    console.error(error)
    toastStore.addToast('Falha ao revogar convite.', 'error')
  }
}
const deleteInvite = async (token: string) => {
  try {
    await adminUserStore.removeInvitation(token)
    toastStore.addToast('Convite removido com sucesso.', 'success')
  } catch (error) {
    console.error(error)
    toastStore.addToast('Falha ao remover convite.', 'error')
  }
}

// Recovery
const refreshRecovery = async (token: string) => {
  try {
    await adminUserStore.refreshRecoveries(token)
    toastStore.addToast('Solicitação atualizada com sucesso.', 'success')
  } catch (error) {
    console.error(error)
    toastStore.addToast('Falha ao atualizar solicitação.', 'error')
  }
}
const revokeRecovery = async (token: string) => {
  try {
    await adminUserStore.revokeRecovery(token)
    toastStore.addToast('Solicitação revogada com sucesso.', 'success')
  } catch (error) {
    console.error(error)
    toastStore.addToast('Falha ao revogar solicitação.', 'error')
  }
}
const deleteRecovery = async (token: string) => {
  try {
    await adminUserStore.deleteRecovery(token)
    toastStore.addToast('Solicitação removida com sucesso.', 'success')
  } catch (error) {
    console.error(error)
    toastStore.addToast('Falha ao remover solicitação.', 'error')
  }
}

const createRecoveryRequest = async (
  request: PasswordRecoveryRequest,
  onSuccess: (recoveryToken: string) => void,
  onError: () => void,
): Promise<void> => {
  try {
    const token = await adminUserStore.requestRecovery(request)
    toastStore.addToast('Recuperação solicitada com sucesso.', 'success')
    onSuccess(token)
  } catch (error) {
    console.error(error)
    toastStore.addToast('Falha ao solicitar recuperação.', 'error')
    onError()
  }
}

// ======================
// Lifecycle
// ======================
onMounted(async () => {
  // Load all data on mount
  await adminUserStore.loadAll(pageConfig.page, pageConfig.size, pageConfig.sort)
})
</script>

<template>
  <UiTabs
    v-model="activeTab"
    :items="tabs"
    label="Gerenciamento de usuários"
    panel-id="users-tab-panel"
  />
  <UiFeedback v-if="adminUserStore.loading" mode="loading" title="Carregando usuários…" />
  <section
    v-else
    id="users-tab-panel"
    role="tabpanel"
    :aria-label="tabs.find((tab) => tab.value === activeTab)?.label"
  >
    <users-table
      v-if="activeTab == 'All Users'"
      :users="usersInfoPage.content"
      @edit="editCurrentUser"
      @delete="openUserDeletion"
    />

    <invites-table
      v-if="activeTab == 'Invites'"
      :invites="invitesInfoPage.content"
      @refresh="refreshInvites"
      @revoke="revokeInvite"
      @delete="deleteInvite"
    />

    <password-recovery-table
      v-if="activeTab == 'Recovery Requests'"
      :requests="recoveryInfoPage.content"
      @refresh="refreshRecovery"
      @revoke="revokeRecovery"
      @delete="deleteRecovery"
    />
  </section>

  <edit-user
    v-if="showUserEditor"
    :busy="dialogBusy"
    :error="dialogError"
    :user="userToEdit"
    @cancel="closeModal"
    @save="saveUser"
    @createRecoveryRequest="createRecoveryRequest"
  />

  <delete-user
    v-if="showUserDeletion"
    :busy="dialogBusy"
    :error="dialogError"
    :userName="userToEdit ? userToEdit.username : 'INVALID NAME'"
    @cancel="closeModal"
    @confirm="attemptUserDeletion"
  />
</template>

<style scoped></style>
