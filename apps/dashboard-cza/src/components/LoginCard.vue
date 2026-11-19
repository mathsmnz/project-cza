<script setup lang="ts">
import { UiLoginForm } from '@cza/ui'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { getSafeRedirectPath } from '@/util/security'
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const busy = ref(false)
const errorMessage = ref('')
async function login(credentials: { email: string; password: string }) {
  if (busy.value) return
  busy.value = true
  errorMessage.value = ''
  try {
    const success = await auth.login(credentials.email, credentials.password)
    if (success) await router.push(getSafeRedirectPath(route.query.redirect))
    else errorMessage.value = 'Confira seu e-mail e senha e tente novamente.'
  } catch {
    errorMessage.value = 'Não foi possível entrar. Tente novamente.'
  } finally {
    busy.value = false
  }
}
</script>
<template><UiLoginForm :busy="busy" :error="errorMessage" @submit="login" /></template>
