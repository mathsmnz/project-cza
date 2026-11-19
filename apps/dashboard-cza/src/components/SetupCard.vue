<script setup lang="ts">
import { UiButton, UiField, UiFeedback } from '@cza/ui'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getSetupStatus, executeSetup } from '@/api/axios'
import { useToastStore } from '@/stores/toast'
import { setSystemInitialized } from '@/router'
import { extractApiError } from '@/util/apiError'

const router = useRouter()
const toastStore = useToastStore()

const isCheckingStatus = ref(true)
const statusError = ref<string | null>(null)
const isInitialized = ref(false)
const secretRequired = ref(false)

const submitting = ref(false)
const errorMessage = ref<string | null>(null)
const passwordMismatch = ref(false)

const form = ref({
  setupSecret: '',
  name: '',
  lastName: '',
  username: '',
  email: '',
  password: '',
  confirmPassword: '',
})

onMounted(async () => {
  isCheckingStatus.value = true
  statusError.value = null
  try {
    const status = await getSetupStatus()
    isInitialized.value = status.initialized
    secretRequired.value = status.secretRequired

    if (status.initialized) {
      setSystemInitialized(true)
      toastStore.addToast('O sistema já foi inicializado. Redirecionando para login...', 'alert')
      setTimeout(() => router.replace('/login'), 1500)
    }
  } catch (err) {
    const parsed = extractApiError(err, 'Não foi possível verificar o status de inicialização.')
    statusError.value = parsed.message
  } finally {
    isCheckingStatus.value = false
  }
})

async function handleSetup() {
  if (submitting.value) return
  errorMessage.value = null
  passwordMismatch.value = false

  // Client-side validations
  if (form.value.password !== form.value.confirmPassword) {
    passwordMismatch.value = true
    errorMessage.value = 'As senhas não coincidem.'
    return
  }

  const encoder = new TextEncoder()
  if (encoder.encode(form.value.password).length > 72) {
    errorMessage.value = 'A senha excede o limite máximo de 72 bytes.'
    return
  }

  if (secretRequired.value && !form.value.setupSecret.trim()) {
    errorMessage.value = 'A chave secreta de configuração é obrigatória.'
    return
  }

  submitting.value = true
  try {
    await executeSetup(
      {
        name: form.value.name.trim(),
        lastName: form.value.lastName.trim() || undefined,
        username: form.value.username.trim(),
        email: form.value.email.trim(),
        password: form.value.password,
      },
      secretRequired.value ? form.value.setupSecret.trim() : undefined,
    )

    setSystemInitialized(true)
    toastStore.addToast('Administrador configurado com sucesso! Redirecionando...', 'success')
    await router.push('/login')
  } catch (err: any) {
    const parsed = extractApiError(err, 'Falha ao executar configuração inicial.')

    if (parsed.code === 'SETUP_ALREADY_INITIALIZED' || (err.response && err.response.status === 409)) {
      setSystemInitialized(true)
      toastStore.addToast('O sistema já foi inicializado por outro operador.', 'alert')
      await router.push('/login')
      return
    }

    if (err.response && err.response.status === 403) {
      errorMessage.value = 'Chave secreta de configuração inválida.'
      return
    }

    errorMessage.value = parsed.message
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="cza-auth-page">
    <section class="cza-auth-card p-6 sm:p-8">
      <p class="text-xs font-semibold tracking-wide text-gray-500 mb-2">CZA+ PRIMEIRA EXECUÇÃO</p>
      <h1 class="text-2xl font-semibold tracking-tight mb-2">Configuração Inicial do Sistema</h1>
      <p class="text-sm text-gray-600 mb-6">
        Crie a conta de administrador inicial para concluir a instalação da plataforma.
      </p>

      <!-- Status Check Feedback -->
      <div v-if="isCheckingStatus" class="py-6 text-center text-sm text-gray-500">
        Verificando estado do sistema...
      </div>

      <div v-else-if="statusError" class="space-y-4">
        <UiFeedback mode="error" :title="statusError" />
        <UiButton variant="primary" class="w-full" @click="router.go(0)">Tentar Novamente</UiButton>
      </div>

      <div v-else-if="isInitialized" class="space-y-4">
        <UiFeedback mode="info" title="O sistema já foi inicializado. Redirecionando para o login..." />
      </div>

      <!-- Setup Form -->
      <form v-else class="space-y-5" @submit.prevent="handleSetup">
        <UiFeedback v-if="errorMessage" mode="error" :title="errorMessage" />

        <!-- Setup Secret Field (shown only if required) -->
        <UiField
          v-if="secretRequired"
          v-slot="field"
          label="Chave Secreta de Configuração"
          required
        >
          <input
            :id="field.id"
            v-model="form.setupSecret"
            type="password"
            autocomplete="off"
            required
            class="cza-control"
            placeholder="Informe a chave secreta de deployment"
          />
        </UiField>

        <!-- Name & Last Name -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <UiField v-slot="field" label="Nome" required>
            <input
              :id="field.id"
              v-model="form.name"
              type="text"
              autocomplete="given-name"
              required
              class="cza-control"
              placeholder="Nome"
            />
          </UiField>
          <UiField v-slot="field" label="Sobrenome">
            <input
              :id="field.id"
              v-model="form.lastName"
              type="text"
              autocomplete="family-name"
              class="cza-control"
              placeholder="Sobrenome"
            />
          </UiField>
        </div>

        <!-- Username -->
        <UiField v-slot="field" label="Nome de Usuário" required>
          <input
            :id="field.id"
            v-model="form.username"
            type="text"
            autocomplete="username"
            required
            minlength="3"
            class="cza-control"
            placeholder="admin"
          />
        </UiField>

        <!-- Email -->
        <UiField v-slot="field" label="E-mail de Administrador" required>
          <input
            :id="field.id"
            v-model="form.email"
            type="email"
            autocomplete="email"
            required
            class="cza-control"
            placeholder="admin@exemplo.com"
          />
        </UiField>

        <!-- Password -->
        <UiField v-slot="field" label="Senha" required>
          <input
            :id="field.id"
            v-model="form.password"
            type="password"
            autocomplete="new-password"
            required
            minlength="8"
            class="cza-control"
            placeholder="Mínimo 8 caracteres (máximo 72 bytes)"
          />
        </UiField>

        <!-- Confirm Password -->
        <UiField v-slot="field" label="Confirmar Senha" required>
          <input
            :id="field.id"
            v-model="form.confirmPassword"
            type="password"
            autocomplete="new-password"
            required
            class="cza-control"
            :class="{ 'border-red-500': passwordMismatch }"
            placeholder="Repita a senha"
          />
          <p v-if="passwordMismatch" class="mt-1 text-xs text-red-600">As senhas não coincidem.</p>
        </UiField>

        <UiButton
          type="submit"
          variant="primary"
          class="w-full"
          :busy="submitting"
          :disabled="submitting"
        >
          {{ submitting ? 'Configurando...' : 'Concluir Instalação' }}
        </UiButton>
      </form>
    </section>
  </div>
</template>

<style scoped></style>
