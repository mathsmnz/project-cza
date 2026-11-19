<script setup lang="ts">
import { ref } from "vue";
import UiButton from "./UiButton.vue";
import UiField from "./UiField.vue";
import UiFeedback from "./UiFeedback.vue";
const props = defineProps<{ busy?: boolean; error?: string }>();
const emit = defineEmits<{
  submit: [credentials: { email: string; password: string }];
}>();
const email = ref("");
const password = ref("");
function submit() {
  if (!props.busy)
    emit("submit", { email: email.value, password: password.value });
}
</script>
<template>
  <div class="cza-auth-page">
    <section class="cza-auth-card cza-login-card">
      <p class="cza-eyebrow">CZA+</p>
      <h1 class="cza-page-heading">Entrar</h1>
      <form class="cza-login-fields" @submit.prevent="submit">
        <UiFeedback v-if="error" mode="error" :title="error" />
        <UiField v-slot="field" label="E-mail" required
          ><input
            :id="field.id"
            v-model="email"
            type="email"
            autocomplete="username"
            required
            class="cza-control"
            :disabled="busy"
        /></UiField>
        <UiField v-slot="field" label="Senha" required
          ><input
            :id="field.id"
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
            class="cza-control"
            :disabled="busy"
        /></UiField>
        <UiButton type="submit" variant="primary" :busy="busy">{{
          busy ? "Entrando…" : "Entrar"
        }}</UiButton>
      </form>
      <p class="cza-help cza-login-help">
        Não possui conta? Fale com um administrador.
      </p>
    </section>
  </div>
</template>
