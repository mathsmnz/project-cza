<script setup lang="ts">
import { UiButton } from '@cza/ui'
defineProps<{ title: string; sidebarOpen?: boolean }>()
const emit = defineEmits(['createProject', 'createUser', 'toggleSidebar'])
</script>
<template>
  <header class="cza-public-header w-full px-4 sm:px-6 py-4">
    <div class="flex items-center justify-between max-w-7xl mx-auto gap-4">
      <div class="flex items-center gap-3">
        <UiButton
          variant="quiet"
          class="md:hidden"
          aria-label="Abrir navegação"
          aria-haspopup="dialog"
          :aria-expanded="sidebarOpen ?? false"
          @click="emit('toggleSidebar')"
          >☰</UiButton
        >
        <p class="text-xs font-semibold tracking-wide text-gray-500">CZA+ / Administração</p>
      </div>
      <UiButton v-if="title === 'projects'" variant="primary" @click="emit('createProject')"
        >Novo projeto</UiButton
      >
      <UiButton v-else-if="title === 'users'" variant="primary" @click="emit('createUser')"
        >Convidar usuário</UiButton
      >
    </div>
  </header>
</template>
