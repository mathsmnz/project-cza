<script setup lang="ts">
import { UiButton, UiField, UiFeedback } from '@cza/ui'

import { useRoute, useRouter } from 'vue-router'
import { onMounted, ref } from 'vue'
import { fetchRecoveryToken, resetPassword } from '@/api/axios.ts'
import type { PasswordResetRequest, TokenValidationResponse } from '@/types/types.ts'
import { useToastStore } from '@/stores/toast.ts'
import { getSingleQueryValue } from '@/util/security'
import { extractApiError } from '@/util/apiError'

const props = defineProps<{ token?: string }>()

const route = useRoute()
const router = useRouter()
const toastStore = useToastStore()

// Form state
const isLoading = ref(false)
const error = ref<string | null>(null)
const successMessage = ref<string | null>(null)
const passwordMismatch = ref(false)

const formData = ref({
  token: props.token || '',
  email: '',
  password: '',
  confirmPassword: '',
})

const handleResetPassword = async (token: string) => {
  if (isLoading.value) return
  error.value = null
  successMessage.value = null
  passwordMismatch.value = false

  if (formData.value.password !== formData.value.confirmPassword) {
    passwordMismatch.value = true
    error.value = 'As senhas não coincidem.'
    return
  }

  const encoder = new TextEncoder()
  if (encoder.encode(formData.value.password).length > 72) {
    error.value = 'A senha excede o limite máximo de 72 bytes.'
    return
  }

  isLoading.value = true
  try {
    const request: PasswordResetRequest = {
      token,
      password: formData.value.password,
    }

    await resetPassword(request)
    successMessage.value = 'Senha redefinida com sucesso! Redirecionando...'
    toastStore.addToast('Senha redefinida com sucesso!', 'success')

    // Delay navigation a bit for UX
    setTimeout(() => router.push('/login'), 2000)
  } catch (err: any) {
    const parsed = extractApiError(err, 'Falha ao redefinir senha. O link pode estar expirado ou inválido.')
    error.value = parsed.message
    toastStore.addToast(parsed.message, 'error')
  } finally {
    isLoading.value = false
  }
}

onMounted(async () => {
  isLoading.value = true
  try {
    const token = props.token || getSingleQueryValue(route.query.token)
    if (!token) {
      error.value = 'Token ausente no link de recuperação.'
      toastStore.addToast('Token ausente no link de recuperação.', 'error')
      return
    }

    if (route.query.token) {
      await router.replace({ query: { ...route.query, token: undefined } })
    }

    const response: TokenValidationResponse = await fetchRecoveryToken(token)

    if (!response.valid || !response.recovery) {
      error.value = 'Este link de recuperação é inválido ou expirou.'
      toastStore.addToast('Este link de recuperação é inválido ou expirou.', 'error')
      return
    }

    formData.value.token = token
    formData.value.email = response.recovery.email
  } catch (err) {
    const parsed = extractApiError(err, 'Erro ao validar o token. Tente novamente mais tarde.')
    error.value = parsed.message
    toastStore.addToast(parsed.message, 'error')
  } finally {
    isLoading.value = false
  }
})
</script>

<template>
  <div class="cza-auth-page">
    <div class="cza-auth-card">
      <div class="p-6 border-b border-gray-200 text-center">
        <h1 class="text-2xl font-semibold text-gray-800">Redefinir Senha</h1>
        <p v-if="formData.email" class="mt-1 text-sm text-gray-600">
          Olá, <span class="font-semibold">{{ formData.email }}</span> — escolha sua nova senha
          abaixo.
        </p>
        <p v-else-if="isLoading" class="mt-1 text-sm text-gray-500">
          Verificando link de recuperação...
        </p>
        <p role="alert" v-else-if="error" class="mt-1 text-sm text-red-600">{{ error }}</p>
      </div>

      <!-- Success message -->
      <div v-if="successMessage" class="p-6 bg-green-50 text-green-700 text-center">
        {{ successMessage }}
      </div>

      <!-- Form -->
      <form
        v-if="!successMessage && formData.email && !isLoading"
        autocomplete="on"
        method="post"
        class="p-6 space-y-5"
        @submit.prevent="handleResetPassword(formData.token)"
      >
        <!-- Hidden email to help Chrome autofill -->
        <input
          type="text"
          name="username"
          autocomplete="username"
          :value="formData.email"
          class="hidden"
          tabindex="-1"
          aria-hidden="true"
        />

        <!-- Email (readonly) -->
        <div>
          <UiField v-slot="field" label="Email"
            ><input
              :id="field.id"
              class="cza-control"
              :aria-describedby="field.describedBy"
              type="email"
              :value="formData.email"
              readonly
          /></UiField>
        </div>

        <!-- Nova senha -->
        <div>
          <UiField v-slot="field" label="Nova senha" required
            ><input
              :id="field.id"
              class="cza-control"
              :aria-describedby="field.describedBy"
              type="password"
              name="new-password"
              autocomplete="new-password"
              v-model="formData.password"
              required
              minlength="8"
              placeholder="Mínimo 8 caracteres"
          /></UiField>
          <p class="mt-1 text-xs text-gray-500">A senha deve conter no mínimo 8 caracteres.</p>
        </div>

        <!-- Confirmar senha -->
        <div>
          <UiField v-slot="field" label="Confirmar nova senha" required
            ><input
              :id="field.id"
              class="cza-control"
              :aria-describedby="field.describedBy"
              type="password"
              name="confirm-password"
              autocomplete="new-password"
              v-model="formData.confirmPassword"
              required
              :class="[
                'block w-full border py-2 px-3 focus:outline-none focus:ring-2 focus:ring-black sm:text-sm',
                passwordMismatch
                  ? 'border-red-500 focus:ring-red-500 focus:border-red-500'
                  : 'border-gray-300',
              ]"
              placeholder="Repita a nova senha"
          /></UiField>
          <p v-if="passwordMismatch" class="text-xs text-red-500 mt-1">As senhas não coincidem.</p>
        </div>

        <!-- Submit button -->
        <div class="pt-2">
          <UiButton
            variant="primary"
            type="submit"
            :busy="isLoading"
            :disabled="isLoading"
            class="w-full"
          >
            <span>{{ isLoading ? 'Salvando...' : 'Redefinir senha' }}</span>
          </UiButton>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
/* Optional: refine background & transitions */
input {
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}
</style>
