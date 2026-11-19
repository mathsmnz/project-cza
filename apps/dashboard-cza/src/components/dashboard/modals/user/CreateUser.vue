<script setup lang="ts">
import { UiDialog, UiButton, UiField, UiFeedback } from '@cza/ui'

import { ref } from 'vue'
import type { UserCreationRequest, ProjectResponse } from '@/types/types.ts'

// --- Props & Emits ---
const props = defineProps<{
  availableProjects: ProjectResponse[]
}>()

const emit = defineEmits(['cancel', 'create-invitation'])

// --- Component State ---
const formData = ref<Partial<UserCreationRequest>>({
  email: '',
  role: 'USER',
  projectIds: [],
})
const generatedLink = ref<string | null>(null)
const hasLink = ref<boolean>(false)
const isLoading = ref<boolean>(false)
const submissionError = ref('')
const isCopied = ref<boolean>(false)

// --- Methods ---
const handleCreateInvitation = () => {
  if (isLoading.value || hasLink.value) return
  submissionError.value = ''
  isLoading.value = true
  // Emit the form data to the parent, which will handle the API call
  emit(
    'create-invitation',
    formData.value,
    (invitationLink: string) => {
      // This is a callback function that the parent will call upon success
      generatedLink.value = invitationLink
      isLoading.value = false
      hasLink.value = true
    },
    () => {
      // Error callback
      submissionError.value = 'Não foi possível criar o convite. Tente novamente.'
      isLoading.value = false
    },
  )
}

const copyLink = () => {
  if (!generatedLink.value) return
  navigator.clipboard.writeText(generatedLink.value).then(() => {
    isCopied.value = true
    setTimeout(() => {
      isCopied.value = false
    }, 2000) // Reset after 2 seconds
  })
}
</script>

<template>
  <UiDialog title="Convidar usuário" :busy="isLoading" @close="$emit('cancel')"
    ><form @submit.prevent="handleCreateInvitation">
      <div class="cza-dialog-body">
        <UiFeedback v-if="submissionError" mode="error" :title="submissionError" />
        <!-- Email and Role Inputs -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <UiField v-slot="field" label="Email" required
              ><input
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                v-model="formData.email"
                type="email"
                required
                :disabled="!!hasLink"
                placeholder="email@exemplo.com"
            /></UiField>
          </div>
          <div>
            <UiField v-slot="field" label="Role"
              ><select
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                v-model="formData.role"
                :disabled="!!hasLink"
              >
                <option>USER</option>
                <option>EDITOR</option>
                <option>ADMIN</option>
              </select></UiField
            >
          </div>
        </div>

        <!-- Project Multi-Select -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Associar Projetos (Opcional)
          </label>
          <div class="border border-gray-300 bg-gray-50 max-h-48 overflow-y-auto">
            <div
              v-if="props.availableProjects.length === 0"
              class="p-4 text-center text-gray-500 text-sm"
            >
              Nenhum projeto disponível
            </div>
            <label
              v-for="project in props.availableProjects"
              :key="project.id"
              class="flex items-center px-4 py-3 hover:bg-gray-100 cursor-pointer transition-colors border-b border-gray-200 last:border-b-0"
              :class="{
                'bg-gray-100': formData.projectIds?.includes(project.id),
                'opacity-50 cursor-not-allowed': hasLink,
              }"
            >
              <input
                type="checkbox"
                :value="project.id"
                v-model="formData.projectIds"
                :disabled="!!hasLink"
                class="h-4 w-4 text-black focus:ring-2 focus:ring-black border-gray-300 mr-3"
              />
              <span class="text-sm text-gray-700">{{ project.name }}</span>
            </label>
          </div>
          <p class="text-xs text-gray-500 mt-1">
            Selecione um ou mais projetos para associar ao usuário.
          </p>
        </div>

        <!-- Generated Link Section (Conditional) -->
        <div v-if="hasLink" class="space-y-2">
          <label class="block text-sm font-medium text-green-700"
            >Link de Registro Gerado com Sucesso!</label
          >
          <div class="flex items-center space-x-2">
            <input
              type="text"
              readonly
              :value="generatedLink"
              class="block w-full bg-gray-100 border-gray-300 border py-2 px-3 sm:text-sm"
            />
            <UiButton variant="primary" @click="copyLink" type="button">
              <span v-if="!isCopied">Copiar</span>
              <span v-else>Copiado!</span>
            </UiButton>
          </div>
          <p class="text-xs text-gray-500 mt-1">
            Envie este link para o novo usuário completar o cadastro.
          </p>
        </div>
      </div>

      <!-- Footer Actions -->
      <div class="cza-dialog-actions">
        <UiButton variant="secondary" type="button" :disabled="isLoading" @click="$emit('cancel')">
          Fechar
        </UiButton>
        <UiButton
          variant="primary"
          v-if="!hasLink"
          type="submit"
          :busy="isLoading"
          :disabled="isLoading"
        >
          <span>{{ isLoading ? 'Gerando...' : 'Enviar Convite' }}</span>
        </UiButton>
      </div>
    </form></UiDialog
  >
</template>
