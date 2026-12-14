<script setup lang="ts">
import { DEMO_MODE } from '@cza/api/demo-mode'
import { UiAccountIdentity, UiPublicHeader } from '@cza/ui'
import ProjectSelector from '@/components/editor/ProjectSelector.vue'
import { useAuthStore } from '@/stores/auth'
import { storeToRefs } from 'pinia'
const { isAuthenticated, user } = storeToRefs(useAuthStore())
</script>
<template>
  <UiPublicHeader legacy>
    <template #brand><RouterLink to="/" class="cza-brand">CZA+</RouterLink></template>
    <template #links><RouterLink to="/about" class="cza-header-link">Sobre</RouterLink></template>
    <template #account
      ><template v-if="isAuthenticated"
        ><ProjectSelector /><RouterLink to="/editor" class="cza-header-link">Editor</RouterLink
        ><UiAccountIdentity
          :name="[user?.name, user?.lastname].filter(Boolean).join(' ')"
          :image="
            !DEMO_MODE && user?.username
              ? `https://api.dicebear.com/9.x/dylan/svg?seed=${encodeURIComponent(user.username)}`
              : undefined
          "
          class="cza-header-identity" /></template
      ><RouterLink v-else to="/login" class="cza-header-link">Login</RouterLink></template
    >
  </UiPublicHeader>
</template>
