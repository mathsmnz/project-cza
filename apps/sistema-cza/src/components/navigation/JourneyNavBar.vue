<script setup lang="ts">
import { DEMO_MODE } from '@cza/api/demo-mode'
import { UiAccountIdentity, UiPublicHeader } from '@cza/ui'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import ProjectSelector from '@/components/ProjectSelector.vue'
const route = useRoute()
const { user, isAuthenticated } = storeToRefs(useAuthStore())
</script>
<template>
  <UiPublicHeader legacy>
    <template #brand><RouterLink to="/" class="cza-brand">CZA+</RouterLink></template>
    <template #links>
      <RouterLink to="/about" class="cza-header-link">Sobre</RouterLink>
      <RouterLink v-if="isAuthenticated" to="/kbrs-filter" class="cza-header-link"
        >Filtragem KBRS</RouterLink
      >
    </template>
    <template #account>
      <template v-if="isAuthenticated">
        <ProjectSelector :confirm-change="route.name !== 'preflight'" />
        <UiAccountIdentity
          class="cza-header-identity"
          :name="[user?.name, user?.lastname].filter(Boolean).join(' ')"
          :image="
            !DEMO_MODE && user?.username
              ? `https://api.dicebear.com/9.x/dylan/svg?seed=${encodeURIComponent(user.username)}`
              : undefined
          "
        />
      </template>
      <RouterLink v-else to="/login" class="cza-header-link">Login</RouterLink>
    </template>
  </UiPublicHeader>
</template>
