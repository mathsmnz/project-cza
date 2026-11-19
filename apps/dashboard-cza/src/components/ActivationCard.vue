<script setup lang="ts">
import { UiButton, UiField, UiFeedback } from '@cza/ui'

import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { completeRegistration, getInvitationByToken } from '@/api/axios.ts'
import type { CompleteRegistrationRequest } from '@/types/types.ts' // Para pegar o token da URL
import { useToastStore } from '@/stores/toast.ts'
import { getSingleQueryValue } from '@/util/security'
import { extractApiError } from '@/util/apiError'

// Define a estrutura para os dados do formulário
interface RegistrationData {
  token: string | null
  email: string
  username: string
  name: string
  lastName: string
  password: string
  confirmPassword: string
}

const route = useRoute()
const router = useRouter()
const toastStore = useToastStore()

const props = defineProps<{ token?: string }>()

const formData = ref<RegistrationData>({
  token: props.token || null,
  email: '',
  username: '',
  name: '',
  lastName: '',
  password: '',
  confirmPassword: '',
})

const submitData = ref<CompleteRegistrationRequest>({
  name: '',
  lastName: '',
  username: '',
  password: '',
})

const isLoading = ref(false)
const error = ref<string | null>(null)
const passwordMismatch = ref(false)

const fetchInvitationDetails = async (token: string) => {
  isLoading.value = true
  error.value = null
  try {
    const invitation = await getInvitationByToken(token)
    formData.value.email = invitation.email
    formData.value.token = token
  } catch (err) {
    const parsed = extractApiError(err, 'Link de convite inválido ou expirado.')
    error.value = parsed.message
    toastStore.addToast(parsed.message, 'error')
  } finally {
    isLoading.value = false
  }
}

const handleRegistration = async (token: string) => {
  if (isLoading.value) return
  error.value = null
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
    submitData.value.password = formData.value.password
    submitData.value.lastName = formData.value.lastName
    submitData.value.username = formData.value.username
    submitData.value.name = formData.value.name

    await completeRegistration(token, submitData.value)

    toastStore.addToast(
      'Cadastro concluído com sucesso! Você será redirecionado para o login.',
      'success',
    )
    await router.push('/login')
  } catch (err) {
    const parsed = extractApiError(err, 'Não foi possível completar o cadastro. Tente novamente.')
    error.value = parsed.message
    toastStore.addToast(parsed.message, 'error')
  } finally {
    isLoading.value = false
  }
}

onMounted(async () => {
  const token = props.token || getSingleQueryValue(route.query.token)
  if (token) {
    if (route.query.token) {
      await router.replace({ query: { ...route.query, token: undefined } })
    }
    formData.value.token = token
    fetchInvitationDetails(token)
  } else {
    error.value = 'Link de convite inválido ou ausente.'
    isLoading.value = false
  }
})
</script>

<template>
  <div class="cza-auth-page">
    <div class="cza-auth-card">
      <!-- Cabeçalho -->
      <div class="p-6 border-b border-gray-200 text-center">
        <h1 class="text-2xl font-semibold text-gray-800">Complete seu Cadastro</h1>
        <p v-if="formData.email" class="mt-1 text-sm text-gray-600">
          Você foi convidado para se juntar à plataforma.
        </p>
        <p role="alert" v-else-if="!isLoading && error" class="mt-1 text-sm text-red-600">
          {{ error }}
        </p>
        <p v-else-if="isLoading" class="mt-1 text-sm text-gray-500">Verificando convite...</p>
      </div>

      <!-- Formulário (só mostra se não houver erro inicial e não estiver carregando) -->
      <form
        v-if="formData.email && formData.token"
        @submit.prevent="handleRegistration(formData.token)"
        class="p-6 space-y-5"
      >
        <!-- Email (Readonly) -->
        <div>
          <UiField v-slot="field" label="Email (Convidado)"
            ><input
              :id="field.id"
              class="cza-control"
              :aria-describedby="field.describedBy"
              type="email"
              :value="formData.email"
              readonly
          /></UiField>
        </div>

        <!-- Username -->
        <div>
          <UiField v-slot="field" label="Username" required
            ><input
              :id="field.id"
              class="cza-control"
              :aria-describedby="field.describedBy"
              type="text"
              autocomplete="username"
              v-model="formData.username"
              required
              placeholder="Escolha um nome de usuário"
          /></UiField>
        </div>

        <!-- Nome e Sobrenome -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <UiField v-slot="field" label="Nome" required
              ><input
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                type="text"
                autocomplete="given-name"
                v-model="formData.name"
                required
                placeholder="Seu primeiro nome"
            /></UiField>
          </div>
          <div>
            <UiField v-slot="field" label="Sobrenome" required
              ><input
                :id="field.id"
                class="cza-control"
                :aria-describedby="field.describedBy"
                type="text"
                autocomplete="family-name"
                v-model="formData.lastName"
                required
                placeholder="Seu sobrenome"
            /></UiField>
          </div>
        </div>

        <!-- Senha -->
        <div>
          <UiField v-slot="field" label="Senha" required
            ><input
              :id="field.id"
              class="cza-control"
              :aria-describedby="field.describedBy"
              type="password"
              autocomplete="new-password"
              v-model="formData.password"
              required
              minlength="8"
              placeholder="Mínimo 8 caracteres"
          /></UiField>
        </div>

        <!-- Confirmar Senha -->
        <div>
          <UiField v-slot="field" label="Confirmar Senha" required
            ><input
              :id="field.id"
              class="cza-control"
              :aria-describedby="field.describedBy"
              type="password"
              autocomplete="new-password"
              v-model="formData.confirmPassword"
              required
              :class="[
                'block w-full border-gray-300  border py-2 px-3 focus:outline-none focus:ring-2 focus:ring-black sm:text-sm',
                { 'border-red-500 focus:ring-red-500 focus:border-red-500': passwordMismatch },
              ]"
              placeholder="Repita a senha"
          /></UiField>
          <p v-if="passwordMismatch" class="mt-1 text-xs text-red-600">As senhas não coincidem.</p>
        </div>

        <!-- Mensagem de Erro Geral -->
        <UiFeedback v-if="error && !passwordMismatch" mode="error" :title="error" />

        <!-- Botão de Ação -->
        <div class="pt-2">
          <UiButton
            variant="primary"
            type="submit"
            :busy="isLoading"
            :disabled="isLoading"
            class="w-full"
          >
            <span>{{ isLoading ? 'Registrando...' : 'Completar Cadastro' }}</span>
          </UiButton>
        </div>
      </form>
      <!-- Rodapé (opcional) -->
      <div
        v-if="formData.email && formData.token"
        class="p-4 text-center text-xs text-gray-400 border-t border-gray-200"
      >
        Ao se registrar, você concorda com nossos Termos de Serviço.
      </div>
    </div>
  </div>
</template>
