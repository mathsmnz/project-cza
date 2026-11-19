<script setup lang="ts">
import { UiDialog, UiButton, UiField, UiFeedback } from '@cza/ui'

import type { PasswordRecoveryRequest, UserResponse } from '@/types/types.ts'
import { ref } from 'vue'

const { user, busy, error } = defineProps<{
  user: UserResponse | null
  busy?: boolean
  error?: string
}>()
const submissionError = ref('')
const emit = defineEmits(['cancel', 'save', 'create-recoveryRequest'])

const formData = ref<Partial<UserResponse>>({ ...user })
const isLoading = ref(false)
const hasLink = ref<boolean>(false)
const isCopied = ref<boolean>(false)
const generatedLink = ref<string | null>(null)

const handleSubmit = () => {
  if (busy || isLoading.value) return
  emit('save', formData.value)
}

const handleCreateRecoveryRequest = () => {
  if (busy || isLoading.value) return
  const email = formData.value.email
  if (!email) return
  submissionError.value = ''
  isLoading.value = true
  if (email) {
    const recoveryRequest = ref<PasswordRecoveryRequest>({ email: email })
    emit(
      'create-recoveryRequest',
      recoveryRequest.value,
      (response: string) => {
        generatedLink.value = response
        isLoading.value = false
        hasLink.value = true
      },
      () => {
        submissionError.value = 'Não foi possível solicitar a recuperação.'
        isLoading.value = false
      },
    )
  }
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
  <UiDialog title="Editar usuário" :busy="busy || isLoading" @close="$emit('cancel')"
    ><form @submit.prevent="handleSubmit">
      <div class="cza-dialog-body">
        <UiFeedback
          v-if="error || submissionError"
          mode="error"
          :title="error || submissionError"
        />
        <div class="flex items-center space-x-4">
          <div class="flex-1">
            <UiField v-slot="field" label="User ID"
              ><input
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                type="text"
                readonly
                :value="formData.id"
            /></UiField>
          </div>
          <div class="flex-1">
            <UiField v-slot="field" label="Role"
              ><select
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                v-model="formData.role"
              >
                <option value="ADMIN">ADMIN</option>
                <option value="USER">USER</option>
                <option value="EDITOR">EDITOR</option>
              </select></UiField
            >
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <UiField v-slot="field" label="Nome"
              ><input
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                v-model="formData.name"
                type="text"
            /></UiField>
          </div>
          <div>
            <UiField v-slot="field" label="Sobrenome"
              ><input
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                v-model="formData.lastName"
                type="text"
            /></UiField>
          </div>
          <div>
            <UiField v-slot="field" label="Username"
              ><input
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                v-model="formData.username"
                type="text"
            /></UiField>
          </div>
          <div>
            <UiField v-slot="field" label="Email"
              ><input
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                v-model="formData.email"
                type="email"
            /></UiField>
          </div>
        </div>

        <div>
          <div v-if="!hasLink">
            <label class="block text-sm font-medium text-gray-600 mb-1">Alterar Senha</label>
            <UiButton
              variant="secondary"
              type="button"
              @click="handleCreateRecoveryRequest"
              class="w-full"
            >
              <svg
                v-if="!isLoading"
                xmlns="http://www.w3.org/2000/svg"
                class="h-5 w-5 mr-2"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fill-rule="evenodd"
                  d="M8 7a5 5 0 1 1 3.61 4.804l-1.903 1.903A1 1 0 0 1 9 14H8v1a1 1 0 0 1-1 1H6v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-2a1 1 0 0 1 .293-.707L8.196 8.39A5.002 5.002 0 0 1 8 7Zm5-3a.75.75 0 0 0 0 1.5A1.5 1.5 0 0 1 14.5 7 .75.75 0 0 0 16 7a3 3 0 0 0-3-3Z"
                  clip-rule="evenodd"
                />
              </svg>
              <svg
                v-else
                class="animate-spin -ml-1 mr-3 h-5 w-5 text-gray-500"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  class="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  stroke-width="4"
                ></circle>
                <path
                  class="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              <span>{{ isLoading ? 'Gerando...' : 'Gerar Nova Senha de Acesso' }}</span>
            </UiButton>
          </div>
          <!-- Generated Link Section (Conditional) -->
          <div v-else class="space-y-2">
            <label class="block text-sm font-medium text-green-700"
              >Link de Recuperação Gerado com Sucesso!</label
            >
            <div class="flex items-center space-x-2">
              <input
                type="text"
                readonly
                :value="generatedLink"
                class="block w-full bg-gray-100 border-gray-300 shadow-sm py-2 px-3 sm:text-sm"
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
      </div>

      <!-- Footer -->
      <div class="cza-dialog-actions">
        <UiButton
          variant="secondary"
          type="button"
          :disabled="busy || isLoading"
          @click="$emit('cancel')"
        >
          Cancelar
        </UiButton>
        <UiButton variant="primary" :disabled="isLoading" type="submit" :busy="busy || isLoading">
          Salvar Alterações
        </UiButton>
      </div>
    </form></UiDialog
  >
</template>
