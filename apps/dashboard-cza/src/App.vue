<script setup lang="ts">
import { DEMO_MODE } from '@cza/api/demo-mode'
import NavBar from './components/NavBar.vue'
</script>

<template>
  <div class="flex flex-col h-dvh w-full font-montserrat">
    <header>
      <div v-if="DEMO_MODE" role="status" class="bg-amber-100 text-amber-950 text-center text-sm px-3 py-1">Modo demonstração — alterações são apagadas ao recarregar.</div>
      <NavBar />
    </header>

    <main class="overflow-auto flex-1 min-h-0">
      <RouterView />
    </main>
  </div>
</template>

<style scoped></style>
