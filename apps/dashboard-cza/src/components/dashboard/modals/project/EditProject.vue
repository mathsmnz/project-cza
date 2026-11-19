<script setup lang="ts">
import { UiDialog, UiButton, UiField, UiFeedback } from '@cza/ui'
import { ref } from 'vue'

import type { UserResponse, ProjectResponse } from '@/types/types.ts'

// --- Props & Emits ---
const props = defineProps<{
  currentProject: ProjectResponse | null
  availableUsers: UserResponse[]
}>()

const emit = defineEmits(['cancel', 'edit-project'])

// --- Component State ---
const formData = ref<Partial<ProjectResponse>>({
  ...props.currentProject,
  userIds: [...(props.currentProject?.userIds ?? [])],
})

const isLoading = ref<boolean>(false)
const submissionError = ref('')

// --- Methods ---
const handleEditProject = () => {
  if (isLoading.value) return
  submissionError.value = ''
  isLoading.value = true

  emit(
    'edit-project',
    formData.value,
    () => {
      // Success callback
      isLoading.value = false
      emit('cancel') // Close modal on success
    },
    () => {
      // Error callback
      submissionError.value = 'Não foi possível salvar o projeto. Tente novamente.'
      isLoading.value = false
    },
  )
}
</script>

<template>
  <UiDialog title="Editar projeto" :busy="isLoading" @close="$emit('cancel')">
    <form @submit.prevent="handleEditProject">
      <div class="cza-dialog-body">
        <UiFeedback v-if="submissionError" mode="error" :title="submissionError" />
        <div>
          <UiField v-slot="field" label="Nome do Projeto" required
            ><input
              :id="field.id"
              v-model="formData.name"
              type="text"
              required
              placeholder="Ex: Condomínio Serra Clara"
              class="cza-control"
              :aria-describedby="field.describedBy"
          /></UiField>
        </div>

        <div>
          <UiField v-slot="field" label="Descrição">
            <textarea
              :id="field.id"
              v-model="formData.description"
              rows="3"
              placeholder="Uma breve descrição sobre deste projeto..."
              class="cza-control"
              :aria-describedby="field.describedBy"
            ></textarea>
          </UiField>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2"> Modificar Membros </label>
          <div class="border border-gray-300 bg-gray-50 max-h-48 overflow-y-auto">
            <div
              v-if="props.availableUsers.length === 0"
              class="p-4 text-center text-gray-500 text-sm"
            >
              Nenhum usuário disponível para adicionar.
            </div>

            <label
              v-for="user in props.availableUsers"
              :key="user.id"
              class="flex items-center justify-between px-4 py-3 hover:bg-gray-100 cursor-pointer transition-colors border-b border-gray-200 last:border-b-0"
              :class="{ 'bg-gray-100': formData.userIds?.includes(user.id) }"
            >
              <div class="flex items-center">
                <input
                  type="checkbox"
                  :value="user.id"
                  v-model="formData.userIds"
                  class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-3"
                />
                <div class="flex flex-col">
                  <span class="text-sm font-medium text-gray-700">{{ user.name }}</span>
                </div>
              </div>

              <span
                class="text-xs font-semibold px-2 py-0.5 rounded border"
                :class="{
                  'bg-gray-900 text-white border-gray-900': user.role === 'ADMIN',
                  'bg-white text-gray-900 border-gray-400': user.role === 'EDITOR',
                  'bg-gray-100 text-gray-600 border-gray-200': user.role === 'USER',
                }"
              >
                {{ user.role }}
              </span>
            </label>
          </div>
          <p class="text-xs text-gray-500 mt-1">
            Selecione os usuários que terão acesso a este projeto.
          </p>
        </div>
      </div>

      <div class="cza-dialog-actions">
        <UiButton type="button" :disabled="isLoading" @click="$emit('cancel')"> Cancelar </UiButton>
        <UiButton type="submit" :busy="isLoading" variant="primary">
          <span>{{ isLoading ? 'Salvando...' : 'Salvar Projeto' }}</span>
        </UiButton>
      </div>
    </form>
  </UiDialog>
</template>
