<template>
  <UiDialog title="Apagar usuário" :busy="busy" @close="$emit('cancel')"
    ><form @submit.prevent="handleDelete">
      <div class="cza-dialog-body">
        <UiFeedback v-if="error" mode="error" :title="error" />
        <!-- Warning Message -->
        <div class="flex items-start space-x-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-6 w-6 text-red-600 flex-shrink-0 mt-0.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          <div>
            <p class="text-gray-700 font-semibold mb-1">Esta ação é irreversível!</p>
            <p class="text-gray-600 text-sm">
              Você está prestes a apagar permanentemente o usuário
              <span class="font-semibold">{{ userName }}</span
              >. Todos os dados associados serão perdidos.
            </p>
          </div>
        </div>

        <!-- Confirmation Code Input -->
        <div>
          <UiField v-slot="field" label="Digite o código de confirmação" required
            ><input
              :id="field.id"
              class="cza-control"
              :aria-describedby="field.describedBy"
              v-model="codeInput"
              type="text"
              required
              :placeholder="`Digite: ${confirmationCode}`"
          /></UiField>
          <p class="text-xs text-gray-500 mt-1">
            Código: <span class="font-mono font-semibold">{{ confirmationCode }}</span>
          </p>
        </div>

        <!-- APAGAR Confirmation Input -->
        <div>
          <UiField v-slot="field" label='Digite "APAGAR" para confirmar' required
            ><input
              :id="field.id"
              class="cza-control"
              :aria-describedby="field.describedBy"
              v-model="confirmInput"
              type="text"
              required
              placeholder="APAGAR"
          /></UiField>
          <p class="text-xs text-gray-500 mt-1">Digite exatamente "APAGAR" em letras maiúsculas.</p>
        </div>

        <!-- Error Message -->
        <div v-if="errorMessage" class="p-3 bg-red-50 border border-red-200 text-red-700 text-sm">
          {{ errorMessage }}
        </div>
      </div>

      <!-- Footer Actions -->
      <div class="cza-dialog-actions">
        <UiButton variant="secondary" type="button" :disabled="busy" @click="$emit('cancel')">
          Cancelar
        </UiButton>
        <UiButton variant="danger" type="submit" :busy="busy" :disabled="!isValid">
          Apagar Usuário
        </UiButton>
      </div>
    </form></UiDialog
  >
</template>

<script setup lang="ts">
import { UiDialog, UiButton, UiField, UiFeedback } from '@cza/ui'

import { ref, computed } from 'vue'

const props = defineProps<{
  userName: string
  busy?: boolean
  error?: string
}>()

const emit = defineEmits<{
  confirm: [confirmCode: string]
  cancel: []
}>()

const codeInput = ref('')
const confirmInput = ref('')
const errorMessage = ref('')

const confirmationCode = ref('')

const isValid = computed(() => {
  const codeValid = codeInput.value !== ''
  const confirmValid = confirmInput.value === 'APAGAR'
  return codeValid && confirmValid
})

function handleDelete() {
  if (props.busy) return
  errorMessage.value = ''

  // Validate APAGAR text
  if (confirmInput.value !== 'APAGAR') {
    errorMessage.value = 'Você deve digitar "APAGAR" exatamente como mostrado.'
    return
  }

  // All validations passed
  emit('confirm', codeInput.value)
}
</script>
